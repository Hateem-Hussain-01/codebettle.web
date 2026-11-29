'use client';

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Award, FolderKanban, GraduationCap } from 'lucide-react';
import AuthSocialNav from './AuthSocialNav';

export type AuthMode = 'login' | 'register';

interface AuthShellProps {
  /** Which form the route opened with: /auth/login -> 'login', /auth/register -> 'register'. */
  initialMode: AuthMode;
  loginForm: ReactNode;
  registerForm: ReactNode;
}

/**
 * Shared auth shell: CSS grid-texture page background, the two-panel
 * sliding card (desktop) / single form + compact switch banner (mobile),
 * and the social navbar below the card.
 *
 * Sliding-panel behaviour (the reference video's slider, exact copy,
 * in CodeBettle's dark/gold theme instead of the video's blue): the
 * card is split in two — the Sign In form on the left, the Create
 * Account form on the right — and a gold overlay panel covers the
 * inactive half. The panel's INNER edge carries the video's big
 * smooth curve (150px radius on both inner corners); when the panel
 * slides across, the radius flips sides with it, so the curve is
 * always on the edge facing the form. The slide runs 0.6s ease-in-out
 * (the video's timing), with the x position and the corner radii
 * animating together. The URL is updated with `router.replace` only
 * after the slide finishes, so a refresh keeps the right mode without
 * cutting the animation short; the current query string (e.g.
 * ?redirect=...) is carried over.
 *
 * NO BLEED (29 Nov 2026): the video's forms have no content in the
 * curve zone, ours do (Back to Home link, gold button) — so the
 * covered half fades to opacity-0 on desktop (150ms), and the curve
 * reveals only empty card, never a clipped fragment. The half the
 * panel covers is the one that is invisible; the incoming half fades
 * in as the panel slides off it. NO BLINK: the panel's two copy
 * blocks are both rendered, stacked, cross-fading by opacity — the
 * panel never goes empty mid-slide (the old mode="wait" swap left a
 * visible gap).
 *
 * On small screens there is no room for two panels: only the active
 * form shows, with a compact banner above the card to switch modes.
 * The texture stays in the page background only — never inside the
 * cards — and the cards keep their opaque dark-card style so text
 * contrast is unchanged.
 */
/** Benefit points shown on the gold overlay panel, in both modes.
 * True to CodeBettle — no invented numbers or stats. */
const PANEL_BENEFITS = [
  { icon: FolderKanban, text: 'Hands-on projects in every course' },
  { icon: GraduationCap, text: 'Learn from expert instructors' },
  { icon: Award, text: 'Certificates on completion' },
] as const;

function PanelBenefits() {
  return (
    <ul className="mt-6 space-y-2.5 text-left">
      {PANEL_BENEFITS.map(({ icon: Icon, text }) => (
        <li key={text} className="flex items-center gap-2.5 text-sm font-semibold text-ink/85">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink/10">
            <Icon className="h-4 w-4" />
          </span>
          {text}
        </li>
      ))}
    </ul>
  );
}

/** One side of the gold panel's copy. Both sides are always rendered,
 * stacked on top of each other, cross-fading by opacity — the panel
 * never goes empty mid-slide (the old AnimatePresence mode="wait" swap
 * left a visible gap, which read as a blink). The inactive copy cannot
 * be clicked or tabbed to. Text is unchanged from the pre-slider
 * shell. */
function PanelCopy({ mode, active, onSwitch }: { mode: AuthMode; active: boolean; onSwitch: (next: AuthMode) => void }) {
  const copy =
    mode === 'login'
      ? {
          heading: 'Welcome Back!',
          text: 'Sign in to access your account and continue where you left off.',
          button: 'SIGN UP',
          next: 'register' as AuthMode,
        }
      : {
          heading: 'Create Your Account!',
          text: 'Join us today and explore all the features we have to offer.',
          button: 'SIGN IN',
          next: 'login' as AuthMode,
        };
  return (
    <div
      aria-hidden={!active || undefined}
      className={`absolute inset-0 flex flex-col items-center justify-center px-8 text-center transition-opacity duration-300 ${
        active ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <h2 className="text-3xl font-black">{copy.heading}</h2>
      <p className="mt-3 text-sm font-medium text-ink/75">{copy.text}</p>
      <PanelBenefits />
      <button
        type="button"
        tabIndex={active ? undefined : -1}
        onClick={() => onSwitch(copy.next)}
        className="mt-6 cursor-pointer rounded-full border-2 border-ink/80 px-8 py-2.5 text-sm font-bold tracking-widest text-ink transition-colors hover:bg-ink hover:text-primary"
      >
        {copy.button}
      </button>
    </div>
  );
}

export default function AuthShell({ initialMode, loginForm, registerForm }: AuthShellProps) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const replaceTimer = useRef<number | null>(null);

  const switchMode = (next: AuthMode) => {
    if (next === mode) return;
    setMode(next);
    if (replaceTimer.current) window.clearTimeout(replaceTimer.current);
    // Let the 0.6s slide finish before the route change remounts the page.
    replaceTimer.current = window.setTimeout(() => {
      const query = window.location.search;
      router.replace(next === 'login' ? `/auth/login${query}` : `/auth/register${query}`);
    }, 650);
  };

  useEffect(
    () => () => {
      if (replaceTimer.current) window.clearTimeout(replaceTimer.current);
    },
    []
  );

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-background px-4 py-2 sm:py-3">
      {/* Page background: code-based grid texture (visible but subtle) + dark veil + gold glow.
          The texture never enters the cards. Lines raised from 4.5% to 12%
          and the layer from 40% to 70% opacity — the old values were so
          faint the grid read as plain dark at normal size.
          Module 6: the grid lines use the foreground token (via color-mix)
          instead of hardcoded white, so the texture stays visible in
          light mode too — white lines on a white page would vanish. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            'linear-gradient(to right, color-mix(in srgb, var(--color-foreground) 12%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--color-foreground) 12%, transparent) 1px, transparent 1px)',
          backgroundSize: '60px 60px',
        }}
      />
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/40 to-background/80" />
      <div aria-hidden="true" className="absolute top-1/4 left-1/2 h-[400px] w-[600px] -translate-x-1/2 rounded-full bg-primary/5 blur-[100px]" />

      {/* Mobile switch banner: the sliding overlay is desktop-only. */}
      <div className="relative z-10 mb-2 flex w-full max-w-4xl items-center justify-between gap-3 rounded-xl border border-dark-border bg-dark-card px-4 py-2 md:hidden">
        <p className="text-sm text-muted">
          {mode === 'login' ? 'New to CodeBettle?' : 'Already have an account?'}
        </p>
        <button
          type="button"
          onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
          className="shrink-0 cursor-pointer rounded-full border border-primary/60 px-4 py-1.5 text-sm font-semibold text-primary-text transition-colors hover:bg-primary hover:text-ink"
        >
          {mode === 'login' ? 'Sign Up' : 'Sign In'}
        </button>
      </div>

      {/* Sliding-panel card */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-4xl"
      >
        <div className="relative overflow-hidden rounded-2xl border border-dark-border bg-dark-card shadow-2xl">
          <div className="grid md:grid-cols-2">
            {/* Sign In form — left half. Hidden on mobile when register is active.
                On desktop the covered half fades to opacity-0 (no bleed):
                the panel's curve then reveals only empty card, never a
                clipped fragment of the form behind it. */}
            <div
              aria-hidden={mode === 'register' || undefined}
              inert={mode === 'register' || undefined}
              className={`flex flex-col justify-center p-4 sm:p-5 transition-opacity duration-150 ${mode === 'register' ? 'hidden md:flex' : ''} ${mode === 'login' ? 'opacity-100' : 'opacity-0'}`}
            >
              <Suspense fallback={<div className="text-center text-muted">Loading...</div>}>
                {loginForm}
              </Suspense>
            </div>
            {/* Create Account form — right half. Hidden on mobile when login is active.
                Same no-bleed fade as the left half (see above).
                Wrapped in Suspense like the Sign In form: RegisterForm
                reads ?redirect= via useSearchParams() (register-first
                apply, Eman, 16 Nov 2026), and useSearchParams() must
                sit inside a Suspense boundary or the static prerender
                fails the build. */}
            <div
              aria-hidden={mode === 'login' || undefined}
              inert={mode === 'login' || undefined}
              className={`flex flex-col justify-center p-4 sm:p-5 transition-opacity duration-150 ${mode === 'login' ? 'hidden md:flex' : ''} ${mode === 'register' ? 'opacity-100' : 'opacity-0'}`}
            >
              <Suspense fallback={<div className="text-center text-muted">Loading...</div>}>
                {registerForm}
              </Suspense>
            </div>
          </div>

          {/* Gold overlay panel — desktop only, slides across the card.
              The panel is a hardcoded gold gradient in BOTH themes, so
              everything on it uses --color-ink (stays near-black) and
              bright --color-primary on hover — never the theme-flipping
              --color-dark / --color-primary-text tokens. overflow-hidden
              clips the decorative circles to the panel's curved shape. */}
          <motion.div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 hidden w-1/2 flex-col items-center justify-center overflow-hidden bg-[linear-gradient(135deg,#FDE68A_0%,#F5C518_45%,#C9A000_100%)] px-8 text-center text-ink md:flex"
            initial={false}
            animate={{
              x: mode === 'login' ? '100%' : '0%',
              // Video shape: big 150px curve on the inner edge, flipping
              // sides with the slide (panel right -> curve on the left,
              // panel left -> curve on the right).
              borderTopLeftRadius: mode === 'login' ? 150 : 0,
              borderBottomLeftRadius: mode === 'login' ? 150 : 0,
              borderTopRightRadius: mode === 'login' ? 0 : 150,
              borderBottomRightRadius: mode === 'login' ? 0 : 150,
            }}
            transition={{ duration: 0.6, ease: 'easeInOut' }}
          >
            {/* Decorative soft circles for depth */}
            <div aria-hidden="true" className="absolute -top-10 -right-10 h-40 w-40 rounded-full bg-white/15 blur-2xl" />
            <div aria-hidden="true" className="absolute -bottom-12 -left-8 h-44 w-44 rounded-full bg-ink/10 blur-2xl" />
            {/* Both copy blocks, cross-fading — the panel never goes
                empty mid-slide, so the slide reads as one smooth
                motion instead of a blink. */}
            <PanelCopy mode="login" active={mode === 'login'} onSwitch={switchMode} />
            <PanelCopy mode="register" active={mode === 'register'} onSwitch={switchMode} />
          </motion.div>
        </div>
      </motion.div>

      {/* Social navbar — below the card, outside it. */}
      <div className="relative z-10 mt-3">
        <AuthSocialNav />
      </div>
    </div>
  );
}
