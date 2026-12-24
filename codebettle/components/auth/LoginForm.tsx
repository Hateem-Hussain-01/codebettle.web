'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import GoogleSignInButton from '@/components/auth/GoogleSignInButton';
import { getSafeRedirect } from '@/lib/security';
import toast from 'react-hot-toast';

/**
 * Sign In form - the left half of the sliding auth card.
 *
 * Smart login (Eman, 5 Dec 2026): ONE sign-in page, no Student |
 * Instructor tabs, no portal dropdown. The form posts to /api/auth
 * with action 'login' and NO requestedRole - the server lands the
 * user on their own portal by the account's capabilities (admin >
 * teacher > team > student; an ambassador reaches the Ambassador
 * Dashboard from the in-portal switcher). There is no wrong tab to
 * pick, so there is no role-mismatch case on this page at all.
 * Ambassadors sign in here too - the separate ambassador sign-in
 * link is gone; the ambassador login page still exists as an entry
 * point and redirects to the ambassador dashboard after sign-in via
 * ?redirect=. The Become an Instructor link is kept (shown to
 * everyone now).
 *
 * `adminOnly` (secret admin sign-in page only): the form sends
 * requestedRole 'admin' and the server only lets accounts with admin
 * capability through. A static "Admin" label marks the page - it is
 * not a tab and cannot be switched. The admin portal is never
 * offered on the public page.
 */
export default function LoginForm({
  adminOnly = false,
  googleEnabled = false,
}: {
  adminOnly?: boolean;
  /**
   * Google sign-in (25 Dec 2026): true only when the server has
   * GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET configured. The secret
   * never reaches the client; this boolean is all the form sees.
   * Never shown on the secret admin sign-in (adminOnly).
   */
  googleEnabled?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // The server's role-mismatch instruction (403). Only the secret
  // admin sign-in can produce one now (a non-admin on the Admin
  // portal); shown inline, not as a toast, so it stays visible.
  const [roleMismatch, setRoleMismatch] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setRoleMismatch(null);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          adminOnly
            ? { action: 'login', email, password, requestedRole: 'admin' }
            : { action: 'login', email, password },
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        // 403 = role mismatch on the secret admin sign-in: the
        // instruction goes inline under the form (no toast, so it is
        // not shown twice). Every other error keeps the toast.
        if (res.status === 403) { setRoleMismatch(data.error); return; }
        toast.error(data.error);
        return;
      }
      toast.success(`Welcome back, ${data.user.name}!`);
      // dashboardUrl comes from the login API: for admins it is the
      // secret admin dashboard (PR #33). Fall back to the role path
      // for older responses that do not carry it.
      const fallback = typeof data.dashboardUrl === 'string' ? data.dashboardUrl : `/${data.user.role}/dashboard`;
      const redirect = getSafeRedirect(searchParams.get('redirect'), fallback);
      router.push(redirect);
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="relative mb-3 text-center">
        <Link
          href="/"
          aria-label="Back to home"
          className="absolute left-0 top-1 inline-flex items-center gap-1 text-sm font-semibold text-muted transition-colors hover:text-primary-text"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Back to Home</span>
          <span className="sm:hidden">Home</span>
        </Link>
        <Link href="/" className="gradient-text text-xl sm:text-2xl font-black">CodeBettle</Link>
        <h1 className="mt-1 text-lg sm:text-xl font-bold text-foreground">Welcome Back</h1>
        <p className="mt-0.5 text-sm text-muted">Sign in to continue your learning journey</p>
      </div>

      {adminOnly && (
        <div className="mb-3 rounded-lg border border-dark-border bg-background p-1">
          <p className="w-full rounded-md bg-primary px-3 py-2 text-center text-sm font-semibold text-ink">
            Admin
          </p>
        </div>
      )}

      {searchParams.get('error')?.startsWith('google') && (
        <div role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" />
          <span>
            {searchParams.get('error') === 'google_unverified'
              ? 'Your Google email address is not verified, so we cannot sign you in with Google. Please sign in with your email and password instead.'
              : searchParams.get('error') === 'google_cancelled'
                ? 'Google sign-in was cancelled. You can try again, or sign in with your email and password.'
                : searchParams.get('error') === 'google_rate_limited'
                  ? 'Too many Google sign-in attempts. Please wait a few minutes and try again.'
                  : 'Google sign-in could not be completed. Please try again, or sign in with your email and password.'}
          </span>
        </div>
      )}

      {roleMismatch && (
        <div role="alert" className="mb-3 flex items-start gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" />
          <span>{roleMismatch}</span>
        </div>
      )}

      <form onSubmit={handleLogin} className="space-y-1.5">
        <Input
          compact
          label="Email Address"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          icon={<Mail className="h-4 w-4" />}
          required
        />
        <div className="relative">
          <Input
            compact
            label="Password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Your password"
            autoComplete="current-password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            icon={<Lock className="h-4 w-4" />}
            required
          />
          <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-7 cursor-pointer text-muted hover:text-foreground">
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <p className="text-right text-sm">
          <Link href="/auth/reset" className="text-primary-text hover:underline font-medium">Forgot password?</Link>
        </p>
        <Button type="submit" fullWidth size="lg" loading={loading}>Sign In</Button>
      </form>

      {googleEnabled && !adminOnly && (
        <GoogleSignInButton redirect={searchParams.get('redirect')} />
      )}

      <p className="mt-3 text-center text-sm text-muted">
        Want to teach?{' '}
        <Link href="/become-instructor" className="font-medium text-primary-text hover:underline">Become an Instructor</Link>
      </p>

      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
        <ShieldCheck className="h-3.5 w-3.5 text-primary-text" />
        Protected by secure sign-in
      </p>

      <p className="mt-3 text-center text-sm text-muted">
        Don&apos;t have an account?{' '}
        <Link
          href={
            searchParams.get('redirect')
              ? `/auth/register?redirect=${encodeURIComponent(searchParams.get('redirect')!)}`
              : '/auth/register'
          }
          className="font-medium text-primary-text hover:underline"
        >
          Sign up
        </Link>
      </p>
    </div>
  );
}
