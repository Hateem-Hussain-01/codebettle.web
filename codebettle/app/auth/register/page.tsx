import AuthShell from '@/components/auth/AuthShell';
import LoginForm from '@/components/auth/LoginForm';
import RegisterForm from '@/components/auth/RegisterForm';
import { isGoogleAuthConfigured } from '@/lib/google-auth';

// The Google button shows only when the server env is configured,
// so this page must render per request, not at build time.
export const dynamic = 'force-dynamic';

/**
 * Create Account route. Renders the shared sliding-panel auth shell in
 * 'register' mode; the panel button switches to Sign In in place
 * (and the shell updates the URL to /auth/login after the slide).
 * Server component so the Google button can be gated on the env
 * vars being present (presence only - the secret stays server-side).
 */
export default function RegisterPage() {
  const googleEnabled = isGoogleAuthConfigured();
  return (
    <AuthShell
      initialMode="register"
      loginForm={<LoginForm googleEnabled={googleEnabled} />}
      registerForm={<RegisterForm googleEnabled={googleEnabled} />}
    />
  );
}
