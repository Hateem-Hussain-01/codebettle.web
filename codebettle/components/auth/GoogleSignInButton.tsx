'use client';

/**
 * "Continue with Google" button for the sign-in and create-account
 * forms. Rendered only when the server says Google sign-in is
 * configured (GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET present - the
 * secret itself never reaches the client). The button is a plain
 * link to the start route, which redirects to Google; the optional
 * referral code typed on the register form and the post-login
 * redirect ride along as query params and are carried through the
 * flow in the signed state cookie.
 */
export default function GoogleSignInButton({
  referralCode,
  redirect,
}: {
  referralCode?: string;
  redirect?: string | null;
}) {
  const params = new URLSearchParams();
  if (referralCode?.trim()) params.set('referral', referralCode.trim().toUpperCase());
  if (redirect) params.set('redirect', redirect);
  const query = params.toString();
  const href = query ? `/api/auth/google?${query}` : '/api/auth/google';

  return (
    <div>
      <div className="my-1.5 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-dark-border" />
        <span className="text-xs font-medium text-muted">or</span>
        <span className="h-px flex-1 bg-dark-border" />
      </div>
      <a
        href={href}
        className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-primary/40 bg-background px-4 py-1.5 text-sm font-semibold text-foreground transition-colors hover:border-primary hover:bg-primary/10"
      >
        <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
          <path
            fill="#FFC107"
            d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
          />
          <path
            fill="#FF3D00"
            d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
          />
          <path
            fill="#4CAF50"
            d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
          />
          <path
            fill="#1976D2"
            d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
          />
        </svg>
        Continue with Google
      </a>
    </div>
  );
}
