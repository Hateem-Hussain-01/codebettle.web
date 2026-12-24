import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  GOOGLE_OAUTH_COOKIE,
  GOOGLE_OAUTH_COOKIE_MAX_AGE_S,
  buildGoogleAuthUrl,
  createPkcePair,
  encodeGoogleOAuthState,
  getGoogleAuthConfig,
  googleRedirectUri,
  publicOrigin,
} from '@/lib/google-auth';
import { checkRateLimitAsync, getClientIp, googleAuthRateLimitKey } from '@/lib/rate-limit';
import { getSafeRedirect } from '@/lib/security';

/**
 * GET /api/auth/google - start the Google sign-in flow.
 *
 * Mints the CSRF state + PKCE verifier, stores them (plus the
 * optional referral code typed on the register form and the
 * post-login redirect) in a signed httpOnly cookie, then redirects
 * to Google. When Google sign-in is not configured (env vars
 * missing) the user lands back on the sign-in page with a notice -
 * the button is hidden in that case, so this is only a backstop.
 */
export async function GET(request: NextRequest) {
  const config = getGoogleAuthConfig();
  const loginUrl = new URL('/auth/login', publicOrigin(request.url, request.headers));
  if (!config) {
    loginUrl.searchParams.set('error', 'google_unavailable');
    return NextResponse.redirect(loginUrl);
  }

  const limit = await checkRateLimitAsync(
    googleAuthRateLimitKey(getClientIp(request), 'start'),
    20,
    15 * 60 * 1000,
  );
  if (!limit.allowed) {
    loginUrl.searchParams.set('error', 'google_rate_limited');
    return NextResponse.redirect(loginUrl);
  }

  const state = randomBytes(32).toString('base64url');
  const { verifier, challenge } = createPkcePair();
  const referralCode = request.nextUrl.searchParams.get('referral')?.trim() || undefined;
  const redirectParam = request.nextUrl.searchParams.get('redirect');
  const redirect = redirectParam ? getSafeRedirect(redirectParam, '') || undefined : undefined;

  const response = NextResponse.redirect(
    buildGoogleAuthUrl({
      clientId: config.clientId,
      redirectUri: googleRedirectUri(request.url, request.headers),
      state,
      codeChallenge: challenge,
    }),
  );
  response.cookies.set(
    GOOGLE_OAUTH_COOKIE,
    encodeGoogleOAuthState(
      { state, verifier, referralCode, redirect, issuedAt: Date.now() },
      config.clientSecret,
    ),
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: GOOGLE_OAUTH_COOKIE_MAX_AGE_S,
      path: '/api/auth',
    },
  );
  return response;
}
