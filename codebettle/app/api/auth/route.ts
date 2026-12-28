import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  SESSION_COOKIE,
  changePassword,
  createSession,
  destroySession,
  getSession,
  login,
  registerUser,
  sessionCookieOptions,
} from '@/lib/auth';
import {
  changePasswordRateLimitKey,
  checkRateLimitAsync,
  getClientIp,
  loginRateLimitKey,
  registerRateLimitKey,
  resendVerificationRateLimitKey,
} from '@/lib/rate-limit';
import { hasAdminCapability, hasTeacherCapability, matchesLoginPortal, type LoginPortal } from '@/lib/rbac';
import { landingDashboardUrl } from '@/lib/admin-url';
import { recordLoginEvent } from '@/lib/db/login-events';
import { hasTeamAccess } from '@/lib/db/team';
import { getUserByEmail } from '@/lib/db/users';
import { revokeOtherSessionsForUser } from '@/lib/db/sessions';
import { resolveReferralForSignup } from '@/lib/db/ambassadors';
import { resolveTeamReferralForSignup } from '@/lib/db/team-credits';
import { normalizeReferralCode } from '@/lib/referral';
import { normalizeEmail } from '@/lib/security';
import {
  getEmailVerificationStatus,
  requestEmailVerification,
} from '@/lib/services/email-verification-service';
import { isEmailVerificationRequired } from '@/lib/services/settings-service';
import { VIEW_AS_COOKIE } from '@/lib/view-as';
import { REFERRAL_POPUP_COOKIE, referralPopupCookieOptions } from '@/lib/referral-popup';
import { loginLandingUrl } from '@/lib/portals';

/** Login-event recording is best-effort: it must never block a sign-in. */
async function safeRecordLoginEvent(input: Parameters<typeof recordLoginEvent>[0]): Promise<void> {
  try {
    await recordLoginEvent(input);
  } catch (e) {
    console.error('Failed to record login event', e);
  }
}

/**
 * POST /api/auth - login / register / logout / change-password /
 * resend-verification / revoke-other-sessions.
 *
 * Security rules enforced here (not only in the UI):
 * - All inputs validated server-side with Zod; role can never be chosen
 *   by the caller (registration always creates a student).
 * - Login errors are generic: the same message for unknown email, wrong
 *   password, or suspended account.
 * - Login is rate-limited (5 attempts / 15 min per IP + email, via
 *   the shared async limiter - Upstash Redis when configured, the
 *   in-memory fallback otherwise; see lib/rate-limit.ts).
 * - Registration and change-password are rate-limited too (HIGH-A2):
 *   5 attempts / 15 min per IP (register) / per user (change-password),
 *   through the same async limiter.
 * - Duplicate registration returns the same generic 201 success as a
 *   fresh signup (MEDIUM-A1) - no "already exists" distinction.
 * - When email-verification enforcement is enabled
 *   (security.requireEmailVerification, default OFF), login refuses
 *   unverified accounts with a "verify your email" response and a
 *   resend-verification path (MEDIUM-A2).
 * - Sessions are opaque tokens validated server-side (see lib/auth.ts).
 */

const loginSchema = z.object({
  action: z.literal('login'),
  email: z.string().min(1),
  password: z.string().min(1),
  // Smart login (Eman, 5 Dec 2026): the public sign-in page sends NO
  // role - the account's own capabilities decide the landing (see
  // landingDashboardUrl below). Only the secret admin sign-in page
  // sends a role ('admin'), and the guard below still applies to an
  // explicitly requested portal. Optional so older callers keep
  // working.
  requestedRole: z.enum(['student', 'instructor', 'admin']).optional(),
});

/**
 * Role-mismatch messages, keyed by the portal the caller explicitly
 * requested. Only a crafted request (or the secret admin sign-in
 * page) ever requests a portal now - the public form sends none, so
 * a normal user never sees these. The wording names no tabs: there
 * is one sign-in page, and the account's own role decides the portal.
 */
const ROLE_MISMATCH_MESSAGES: Record<LoginPortal, string> = {
  student:
    'This account is registered as an Instructor. Please sign in on the main sign-in page.',
  instructor:
    'This account is registered as a Student. Please sign in on the main sign-in page.',
  admin:
    'This sign-in is for admins only. Please use the main sign-in page instead.',
};

const registerSchema = z.object({
  action: z.literal('register'),
  name: z.string().min(1),
  email: z.string().min(1),
  phone: z.string().optional(),
  password: z.string().min(1),
  confirmPassword: z.string().optional(),
  // Referral code (Eman, 20 Nov 2026 - redesigned): the optional
  // code the student TYPED on the register form. Server-validated
  // below; never trusted as an id.
  referralCode: z.string().optional(),
});

const logoutSchema = z.object({ action: z.literal('logout') });

const resendVerificationSchema = z.object({
  action: z.literal('resend-verification'),
  email: z.string().min(1),
});

const revokeOtherSessionsSchema = z.object({ action: z.literal('revoke-other-sessions') });

const changePasswordSchema = z.object({
  action: z.literal('change-password'),
  currentPassword: z.string().min(1),
  newPassword: z.string().min(1),
});

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const action = (body as { action?: unknown })?.action;

  if (action === 'login') {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }
    const { email, password, requestedRole } = parsed.data;
    // Trusted IP (HIGH-A3 / U-2): x-real-ip first, else the LAST
    // X-Forwarded-For hop - the first entry is client-forged. The
    // same value is recorded on the login event and the session.
    const ip = getClientIp(request);
    const limit = await checkRateLimitAsync(
      loginRateLimitKey(ip, email),
      5,
      15 * 60 * 1000
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many login attempts. Please try again later.' },
        { status: 429 }
      );
    }

    const user = await login(email, password);
    if (!user) {
      // MEDIUM-A2: when verification enforcement is on, an existing
      // but unverified account gets a distinct "verify your email"
      // response (with the resend path) instead of the generic 401.
      // Unknown emails still get the generic 401 - no oracle.
      if (await isEmailVerificationRequired()) {
        const status = await getEmailVerificationStatus(email);
        if (status === 'unverified') {
          await safeRecordLoginEvent({
            email,
            success: false,
            ip,
            userAgent: request.headers.get('user-agent') ?? undefined,
          });
          return NextResponse.json(
            {
              error:
                'Please verify your email address before signing in. Check your inbox for the verification link, or request a new one.',
              emailNotVerified: true,
            },
            { status: 403 },
          );
        }
      }
      // Generic on purpose - never reveal whether the email exists.
      await safeRecordLoginEvent({
        email,
        success: false,
        ip,
        userAgent: request.headers.get('user-agent') ?? undefined,
      });
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }
    // Role-mismatch guard - ONLY when a portal was explicitly
    // requested (today: only the secret admin sign-in page sends
    // 'admin'), and ONLY after the password is verified, so a wrong
    // password still returns the generic error above and the message
    // cannot be used to enumerate accounts. On mismatch NO session
    // is created. A smart login (no requestedRole) never mismatches:
    // there is no tab to be wrong about - the landing below follows
    // the account's own capabilities.
    if (requestedRole !== undefined && !matchesLoginPortal(user, requestedRole)) {
      await safeRecordLoginEvent({
        email,
        userId: user.id,
        success: false,
        ip,
        userAgent: request.headers.get('user-agent') ?? undefined,
      });
      return NextResponse.json(
        { error: ROLE_MISMATCH_MESSAGES[requestedRole] },
        { status: 403 }
      );
    }
    await safeRecordLoginEvent({
      email,
      userId: user.id,
      success: true,
      ip,
      userAgent: request.headers.get('user-agent') ?? undefined,
    });
    const token = await createSession(user.id, {
      ip,
      userAgent: request.headers.get('user-agent') ?? undefined,
    });
    // dashboardUrl is computed server-side so the client never has to
    // build an admin URL: for admins it is the secret admin dashboard
    // (PR #33), which the browser cannot derive from the env var.
    // Team Portal (Eman, 16 Nov 2026): the landing follows the role
    // priority admin > teacher > team > student - a pure team member
    // lands on /team/dashboard. The team check is fail-safe (false
    // until the team tables exist) and skipped for admins/teachers,
    // who land on their own portal anyway.
    let teamAccess = false;
    if (!hasAdminCapability(user) && !hasTeacherCapability(user)) {
      try {
        teamAccess = await hasTeamAccess(user);
      } catch {
        teamAccess = false;
      }
    }
    const priorityUrl = landingDashboardUrl({
      role: user.role,
      isAdmin: user.isAdmin,
      isTeacher: user.isTeacher,
      hasTeamAccess: teamAccess,
    });
    // Multi-role (Hateem, 28 Dec 2026): every login with 2+ portals
    // asks "Which portal would you like to open?". The secret admin sign-in tab
    // keeps landing straight in the admin panel.
    const dashboardUrl = requestedRole === 'admin'
      ? priorityUrl
      : await loginLandingUrl(user, priorityUrl);
    const response = NextResponse.json({ user, success: true, dashboardUrl });
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    // A fresh sign-in ends any stale view-as state (Phase 2, Module 21.4).
    response.cookies.delete(VIEW_AS_COOKIE);
    return response;
  }

  if (action === 'register') {
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Name, email and password are required' }, { status: 400 });
    }
    const { name, email, phone, password, confirmPassword, referralCode } = parsed.data;
    if (confirmPassword !== undefined && confirmPassword !== password) {
      return NextResponse.json({ error: 'Passwords do not match' }, { status: 400 });
    }
    // HIGH-A2: registration is rate-limited like login (5 / 15 min
    // per IP) - without this, anyone could create unlimited accounts.
    const registerLimit = await checkRateLimitAsync(registerRateLimitKey(getClientIp(request)), 5, 15 * 60 * 1000);
    if (!registerLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many registration attempts. Please try again later.' },
        { status: 429 },
      );
    }
    // Ambassador referral (Eman, 20 Nov 2026 - redesigned): the
    // student TYPES an ambassador's (or a team member's) code in the
    // "Referral code" box on the register form. The code is only a
    // lookup key - resolved server-side here (exists / active / not
    // self-referral), never trusted as an id. An invalid code is a
    // 400 with a clear message (the student can fix a typo or leave
    // the box blank) - silently dropping it would cost the ambassador
    // their 100 credits and the student their Rs 200 discount
    // without either of them knowing.
    const rawReferralCode = referralCode?.trim() ? normalizeReferralCode(referralCode) : '';
    const referredByAmbassadorId = rawReferralCode
      ? await resolveReferralForSignup(rawReferralCode, email)
      : null;
    // Team referral (PR B, Eman 16 Nov 2026): the SAME code box may
    // hold a TEAM member's code instead of an ambassador's - resolved
    // server-side the same way. Exactly one of the two can match:
    // minting checks both namespaces, so a code belongs to one
    // referrer only.
    const referredByTeamAccessId =
      rawReferralCode && !referredByAmbassadorId
        ? await resolveTeamReferralForSignup(rawReferralCode, email)
        : null;
    if (rawReferralCode && !referredByAmbassadorId && !referredByTeamAccessId) {
      return NextResponse.json(
        { error: 'This referral code is not valid. Check the code and try again, or leave it blank.' },
        { status: 400 },
      );
    }
    const result = await registerUser({
      name,
      email,
      phone,
      password,
      referredByAmbassadorId: referredByAmbassadorId ?? undefined,
      referredByTeamAccessId: referredByTeamAccessId ?? undefined,
    });
    if ('duplicate' in result) {
      // MEDIUM-A1: the same generic 201 success as a fresh signup -
      // no second account is created and nothing reveals that the
      // email is already registered. No session is minted: the caller
      // has not proven they own the existing account.
      return NextResponse.json(
        {
          success: true,
          verificationEmailSent: false,
          message:
            'If this email address is new, your account has been created. Please check your inbox to verify your email.',
        },
        { status: 201 },
      );
    }
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    // Signup verification email (best-effort, never blocks signup):
    // create the token and send the email via Resend. When the key is
    // not configured the send is skipped and the flag is false; the
    // register page reads the flag to show the verification message.
    const verificationEmailSent = (
      await requestEmailVerification(
        result.user.id,
        result.user.email,
        result.user.name,
        request.nextUrl.origin,
      )
    ).sent;
    // Post-signup referral popup (Hateem, 25 Dec 2026): a new
    // account that joined WITHOUT a referral code gets the one-time
    // popup on its first student-portal landing. The cookie arms it;
    // a code applied above means no cookie and no popup, ever.
    const armReferralPopup = (response: NextResponse): NextResponse => {
      if (!referredByAmbassadorId && !referredByTeamAccessId) {
        response.cookies.set(REFERRAL_POPUP_COOKIE, '1', referralPopupCookieOptions());
      }
      return response;
    };
    const created = await login(email, password);
    if (!created) {
      // MEDIUM-A2: with enforcement on, a fresh (unverified) account
      // cannot auto-log-in - the user must verify first. Without
      // enforcement this stays the old "please sign in" fallback.
      if (await isEmailVerificationRequired()) {
        return armReferralPopup(
          NextResponse.json(
            {
              success: true,
              verificationEmailSent,
              message: 'Account created. Please verify your email address, then sign in.',
            },
            { status: 201 },
          ),
        );
      }
      return armReferralPopup(
        NextResponse.json(
          { error: 'Account created. Please sign in.', verificationEmailSent },
          { status: 201 },
        ),
      );
    }
    const token = await createSession(created.id, {
      ip: getClientIp(request),
      userAgent: request.headers.get('user-agent') ?? undefined,
    });
    // Team Portal (Eman, 16 Nov 2026): a new account whose email was
    // pre-granted team access lands on the team portal (same priority
    // as login). Fail-safe: false until the team tables exist.
    let registerTeamAccess = false;
    try {
      registerTeamAccess = await hasTeamAccess(created);
    } catch {
      registerTeamAccess = false;
    }
    const response = NextResponse.json(
      {
        user: created,
        success: true,
        verificationEmailSent,
        dashboardUrl: landingDashboardUrl({
          role: created.role,
          isAdmin: created.isAdmin,
          isTeacher: created.isTeacher,
          hasTeamAccess: registerTeamAccess,
        }),
      },
      { status: 201 },
    );
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
    // A fresh sign-in ends any stale view-as state (Phase 2, Module 21.4).
    response.cookies.delete(VIEW_AS_COOKIE);
    return armReferralPopup(response);
  }

  if (action === 'logout') {
    const parsed = logoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
    // Phase 2, Module 21.4: while viewing a teacher's portal, logout
    // would revoke the ADMIN's own session (the cookie holds the
    // admin's token) - refuse it and send the admin back via the
    // banner's Return to Admin Panel instead.
    const viewingSession = await getSession();
    if (viewingSession?.viewAs) {
      return NextResponse.json(
        { error: 'You are viewing a teacher portal as an admin. Return to the Admin Panel first, then sign out.' },
        { status: 403 },
      );
    }
    await destroySession();
    const response = NextResponse.json({ success: true });
    response.cookies.delete(SESSION_COOKIE);
    response.cookies.delete(VIEW_AS_COOKIE);
    return response;
  }

  if (action === 'change-password') {
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Current and new passwords are required' }, { status: 400 });
    }
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    }
    // Phase 2, Module 21.4: while viewing, the session is the
    // teacher's - changing the teacher's password from the viewing
    // session must be refused (the admin must return to their own
    // session first).
    if (session.viewAs) {
      return NextResponse.json(
        { error: 'You are viewing a teacher portal as an admin. Return to the Admin Panel first, then change passwords from your own session.' },
        { status: 403 },
      );
    }
    const { currentPassword, newPassword } = parsed.data;
    // HIGH-A2: change-password is rate-limited (5 / 15 min per user)
    // - an authenticated session must not allow unlimited guessing
    // of the current password.
    const changeLimit = await checkRateLimitAsync(changePasswordRateLimitKey(session.id), 5, 15 * 60 * 1000);
    if (!changeLimit.allowed) {
      return NextResponse.json(
        { error: 'Too many password change attempts. Please try again later.' },
        { status: 429 },
      );
    }
    const result = await changePassword(session.id, currentPassword, newPassword);
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    const response = NextResponse.json({ success: true });
    response.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions());
    return response;
  }

  if (action === 'resend-verification') {
    const parsed = resendVerificationSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }
    const { email } = parsed.data;
    // Rate-limited like login/reset (5 / 15 min per IP + email).
    const limit = await checkRateLimitAsync(
      resendVerificationRateLimitKey(getClientIp(request), email),
      5,
      15 * 60 * 1000,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { error: 'Too many verification requests. Please try again later.' },
        { status: 429 },
      );
    }
    // Generic on purpose - never reveal whether the email has an
    // account or is already verified (no enumeration oracle). Only an
    // existing, still-unverified account gets a new link.
    const user = await getUserByEmail(normalizeEmail(email));
    if (user && (await getEmailVerificationStatus(email)) === 'unverified') {
      await requestEmailVerification(user.id, user.email, user.name, request.nextUrl.origin);
    }
    return NextResponse.json({
      success: true,
      message: 'If an account exists for this email, a verification link has been sent.',
    });
  }

  if (action === 'revoke-other-sessions') {
    const parsed = revokeOtherSessionsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
    }
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
    }
    // While viewing, the session is the teacher's - revoking the
    // teacher's other sessions from the viewing session is refused.
    if (session.viewAs) {
      return NextResponse.json(
        { error: 'You are viewing a teacher portal as an admin. Return to the Admin Panel first.' },
        { status: 403 },
      );
    }
    // MEDIUM-A3: revoke every session except the one making this
    // call (identified by the session cookie). The current session
    // stays valid; every other device/browser is logged out.
    const currentToken = request.cookies.get(SESSION_COOKIE)?.value ?? null;
    const revoked = await revokeOtherSessionsForUser(session.id, currentToken);
    return NextResponse.json({ success: true, revoked });
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
