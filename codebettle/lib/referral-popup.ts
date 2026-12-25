/**
 * Post-signup referral popup (Hateem, 25 Dec 2026).
 *
 * Tracking is by referral CODE only - there is no link tracking.
 * When a new account is created WITHOUT a referral code (email
 * register or Continue with Google), the signup response sets this
 * cookie. The student portal layout sees it and shows a small popup
 * once, on the first landing after signup: "Did an ambassador refer
 * you? If you have a referral code, write it here." The popup
 * auto-dismisses after 5 seconds and has a cross (X) button to
 * close it earlier. Applying a valid code, dismissing, or the
 * 5-second timeout all clear the cookie, so it never nags on later
 * logins. If a code was already applied during signup, the cookie
 * is never set.
 *
 * This module is import-safe on the client (no node:crypto, unlike
 * lib/referral.ts): the popup component reads the constants, the
 * server routes set/clear the cookie.
 */

/** Cookie that arms the one-time post-signup referral popup. */
export const REFERRAL_POPUP_COOKIE = 'cb_ref_popup';

/** How long the popup stays before auto-dismissing (Hateem: 5 seconds). */
export const REFERRAL_POPUP_AUTO_DISMISS_MS = 5000;

/**
 * Cookie lifetime: long enough to survive the verify-email detour
 * (signup, inbox, verify, first sign-in), short enough that it can
 * never turn into a recurring nag. The popup itself is one-shot:
 * any interaction clears the cookie.
 */
export const REFERRAL_POPUP_COOKIE_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/** Cookie options for arming the popup on a signup response. */
export function referralPopupCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: REFERRAL_POPUP_COOKIE_MAX_AGE_SECONDS,
  };
}
