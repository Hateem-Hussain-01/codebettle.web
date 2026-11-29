// Auth slider shape + animation (Eman, 29 Nov 2026): the sliding panel
// on the login/signup card must copy the reference video exactly — a
// big smooth 150px curve on the panel's INNER edge, flipping sides
// with the slide, 0.6s ease-in-out. Everything else stays exactly as
// it is: the gold gradient, the forms, the texts, the colours.
//
// These are source pins (the panel is a framer-motion div, so its
// shape lives in the animate props, not in a stylesheet): the 150px
// radii, the flip by mode, the 0.6s ease-in-out transition, and the
// untouched parts (gold gradient, half-width panel, both forms,
// "Welcome Back!" / "Create Your Account!" headings, Back to Home
// one-screen fit).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('auth slider: the panel carries the video’s 150px curve on its inner edge, flipping sides with the slide', () => {
  const src = read('components/auth/AuthShell.tsx');
  // Panel right (login mode) -> curve on the left edge.
  assert.ok(src.includes("borderTopLeftRadius: mode === 'login' ? 150 : 0"), 'login mode must curve the top-left corner 150px');
  assert.ok(src.includes("borderBottomLeftRadius: mode === 'login' ? 150 : 0"), 'login mode must curve the bottom-left corner 150px');
  // Panel left (register mode) -> curve on the right edge.
  assert.ok(src.includes("borderTopRightRadius: mode === 'login' ? 0 : 150"), 'register mode must curve the top-right corner 150px');
  assert.ok(src.includes("borderBottomRightRadius: mode === 'login' ? 0 : 150"), 'register mode must curve the bottom-right corner 150px');
  // The radii animate with the slide (same animate block as x).
  assert.ok(src.includes("x: mode === 'login' ? '100%' : '0%'"), 'the panel must still slide across the card');
});

test('auth slider: the slide runs 0.6s ease-in-out, like the video', () => {
  const src = read('components/auth/AuthShell.tsx');
  assert.ok(src.includes("transition={{ duration: 0.6, ease: 'easeInOut' }}"), 'the panel transition must be 0.6s ease-in-out');
});

test('auth slider: everything else on the card is untouched', () => {
  const src = read('components/auth/AuthShell.tsx');
  assert.ok(src.includes('linear-gradient(135deg,#FDE68A_0%,#F5C518_45%,#C9A000_100%)'), 'the panel must keep the gold gradient');
  assert.ok(src.includes('hidden w-1/2'), 'the panel must stay half the card width');
  assert.ok(src.includes('Welcome Back!'), 'the login-mode panel heading must stay');
  assert.ok(src.includes('Create Your Account!'), 'the register-mode panel heading must stay');
  assert.ok(src.includes('overflow-hidden'), 'the panel must clip its decorations to the curved shape');
});
