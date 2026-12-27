import { NextRequest, NextResponse } from 'next/server';
import {
  GOOGLE_OAUTH_COOKIE,
  GOOGLE_TOKEN_ENDPOINT,
  decodeGoogleOAuthState,
  getGoogleAuthConfig,
  googleRedirectUri,
  publicOrigin,
  statesMatch,
  verifyGoogleIdToken,
} from '@/lib/google-auth';
import { SESSION_COOKIE, createSession, sessionCookieOptions } from '@/lib/auth';
import { signInWithGoogleProfile } from '@/lib/services/google-auth-service';
import { checkRateLimitAsync, getClientIp, googleAuthRateLimitKey } from '@/lib/rate-limit';
import { getSafeRedirect } from '@/lib/security';
import { hasAdminCapability, hasTeacherCapability } from '@/lib/rbac';
import { landingDashboardUrl } from '@/lib/admin-url';
import { hasTeamAccess } from '@/lib/db/team';
import { getAmbassadorByUserId } from '@/lib/db/ambassadors';
import { recordLoginEvent } from '@/lib/db/login-events';
import { VIEW_AS_COOKIE } from '@/lib/view-as';
import { REFERRAL_POPUP_COOKIE, referralPopupCookieOptions } from '@/lib/referral-popup';
import { loginLandingUrl } from '@/lib/portals';

/**
 * GET /api/auth/callback/google - Google redirects back here with
 * ?code + ?state after the user picks an account.
 *
 * The state must match the signed httpOnly cookie set by the start
 * route (CSRF), the code is exchanged server-side with the PKCE
 * verifier (the client secret never leaves the server), and the
 * id_token signature + claims are verified before the account
 * service links or creates the account. On success the EXISTING
 * opaque session is created - same cookie, same flags, same
 * smart-login landing by DB role as password login
 * (admin > teacher > team > ambassador > student). Any failure
 * lands back on the sign-in page with a generic notice; tokens are
 * never logged or sent to the client.
 */
export async function GET(request: NextRequest) {
  const origin = publicOrigin(request.url, request.headers);
  const loginUrl = new URL('/auth/login', origin);
  const fail = (error: string) => {
    loginUrl.searchParams.set('error', error);
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete({ name: GOOGLE_OAUTH_COOKIE, path: '/api/auth' });
    return response;
  };

  const config = getGoogleAuthConfig();
  if (!config) return fail('google_unavailable');

  const limit = await checkRateLimitAsync(
    googleAuthRateLimitKey(getClientIp(request), 'callback'),
    20,
    15 * 60 * 1000,
  );
  if (!limit.allowed) return fail('google_rate_limited');

  // The user cancelled at Google, or Google refused the request.
  if (request.nextUrl.searchParams.get('error')) return fail('google_cancelled');

  const code = request.nextUrl.searchParams.get('code');
  const presentedState = request.nextUrl.searchParams.get('state');
  const stored = decodeGoogleOAuthState(
    request.cookies.get(GOOGLE_OAUTH_COOKIE)?.value,
    config.clientSecret,
  );
  if (!code || !stored || !statesMatch(stored.state, presentedState)) {
    return fail('google_failed');
  }

  // Exchange the code for tokens, server-side only.
  let idToken: string | null = null;
  try {
    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: googleRedirectUri(request.url, request.headers),
        grant_type: 'authorization_code',
        code_verifier: stored.verifier,
      }),
    });
    if (!tokenRes.ok) return fail('google_failed');
    const tokens = (await tokenRes.json()) as { id_token?: unknown };
    idToken = typeof tokens.id_token === 'string' ? tokens.id_token : null;
  } catch {
    return fail('google_failed');
  }
  if (!idToken) return fail('google_failed');

  const profile = await verifyGoogleIdToken(idToken, config.clientId);
  if (!profile) return fail('google_failed');
  if (!profile.emailVerified) return fail('google_unverified');

  const result = await signInWithGoogleProfile(profile, {
    referralCode: stored.referralCode,
  });
  if ('error' in result) return fail('google_failed');
  const user = result.user;

  const ip = getClientIp(request);
  try {
    await recordLoginEvent({
      email: user.email,
      userId: user.id,
      success: true,
      ip,
      userAgent: request.headers.get('user-agent') ?? undefined,
    });
  } catch (e) {
    console.error('Failed to record login event', e);
  }

  const token = await createSession(user.id, {
    ip,
    userAgent: request.headers.get('user-agent') ?? undefined,
  });

  // Smart-login landing by DB role, same priority as password
  // login, with the ambassador dashboard before the student one.
  // Team/ambassador checks are fail-safe and skipped for
  // admins/teachers, who land on their own portal anyway.
  let dashboardUrl = landingDashboardUrl({
    role: user.role,
    isAdmin: user.isAdmin,
    isTeacher: user.isTeacher,
    hasTeamAccess: false,
  });
  if (!hasAdminCapability(user) && !hasTeacherCapability(user)) {
    let teamAccess = false;
    try {
      teamAccess = await hasTeamAccess(user);
    } catch {
      teamAccess = false;
    }
    if (teamAccess) {
      dashboardUrl = '/team/dashboard';
    } else {
      try {
        const ambassador = await getAmbassadorByUserId(user.id);
        if (ambassador && ambassador.status === 'active') {
          dashboardUrl = '/student/ambassador';
        }
      } catch {
        // Fail-safe: the student dashboard from landingDashboardUrl.
      }
    }
  }
  dashboardUrl = await loginLandingUrl(user, dashboardUrl);
  const target = getSafeRedirect(stored.redirect, dashboardUrl);

  const response = NextResponse.redirect(new URL(target, origin));
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  // Post-signup referral popup (Hateem, 25 Dec 2026): a brand-new
  // Google account that joined without a referral code gets the
  // one-time popup on its first student-portal landing. Existing
  // accounts and code-carrying signups never see it.
  if (result.created && !result.referralApplied) {
    response.cookies.set(REFERRAL_POPUP_COOKIE, '1', referralPopupCookieOptions());
  }
  response.cookies.delete({ name: GOOGLE_OAUTH_COOKIE, path: '/api/auth' });
  // A fresh sign-in ends any stale view-as state (same as login).
  response.cookies.delete(VIEW_AS_COOKIE);
  return response;
}
