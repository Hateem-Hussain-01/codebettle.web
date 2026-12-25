// Register page fits without scrolling (Eman, 5 Dec 2026).
//
// /auth/register overflowed on 1366x768 laptops: the card + social
// nav needed ~739px against a 768px viewport, so one error line or
// a real laptop viewport (~700px after browser chrome) pushed it
// over - on phones (390x844) a single referral error already cut
// the social nav off by 18px. The fix compresses vertical space
// instead of changing anything visible: the optional referral field
// hides behind a toggle (collapsed by default), shell/form spacing
// tightens, and no text, colour, or slider behaviour changes. These
// are source pins (the fit lives in class strings, like the slider
// pins).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('register fit: the referral field hides behind a toggle, collapsed by default', () => {
  const src = read('components/auth/RegisterForm.tsx');
  assert.ok(src.includes('Have a referral code?'), 'the toggle must offer the referral field');
  assert.ok(src.includes('aria-expanded={showReferral}'), 'the toggle must expose its state');
  assert.ok(src.includes('useState(false)'), 'the referral section must start collapsed');
  assert.ok(src.includes('(showReferral || errors.referralCode)'), 'a referral error must force the section open, never hidden');
  assert.ok(src.includes('type="button"'), 'the toggle must not submit the form');
  // A referral error replaces the hint (the error text itself explains
  // the format) instead of stacking under it - otherwise the error
  // state re-opens the whole section and the page overflows again.
  assert.ok(src.includes('!errors.referralCode'), 'the hint must hide while a referral error is shown');
});

test('register fit: the referral wording and validation are unchanged', () => {
  const src = read('components/auth/RegisterForm.tsx');
  assert.ok(src.includes('Referral code (optional)'), 'the field label must stay');
  assert.ok(src.includes('Have a code from a CodeBettle ambassador? Enter it here - you get Rs 200 off your first course, and they earn credits for bringing you in.'), 'the hint text must stay word-for-word');
  assert.ok(src.includes('/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/'), 'the code-shape check must stay');
  assert.ok(src.includes('Create Account'), 'the submit button must stay');
});

test('auth fit: the shell and both forms use the tightened spacing', () => {
  const shell = read('components/auth/AuthShell.tsx');
  assert.ok(!shell.includes('sm:py-3'), 'the page must not add vertical padding at sm+');
  assert.ok(!shell.includes('sm:p-5'), 'the form halves must not add padding at sm+');
  assert.ok(shell.includes('relative z-10 mt-2'), 'the social nav must sit closer under the card');
  for (const file of ['components/auth/LoginForm.tsx', 'components/auth/RegisterForm.tsx']) {
    const src = read(file);
    assert.ok(src.includes('relative mb-2 text-center'), `${file} header must use the tighter bottom margin`);
    assert.ok(src.includes('space-y-1.5'), `${file} form must use the tighter field gaps`);
  }
  // Compact inputs are auth-only: the shorter field keeps the
  // error state fitting too (the reserve lever from the plan).
  const input = read('components/ui/Input.tsx');
  assert.ok(input.includes("compact ? 'py-1.5'"), 'compact inputs must use the shorter field padding');
});

// Continue with Google fit (Hateem, 25 Dec 2026): the Google divider
// and button added ~74px to both forms and the pages scrolled again
// on real laptop viewports (~660px after browser chrome; content was
// 676px). Spacing tightened around the header, submit button, footer
// links, shell padding and social nav so the card fits one screen
// with the Google button kept.
test('auth fit: Google button spacing stays compact', () => {
  const google = read('components/auth/GoogleSignInButton.tsx');
  assert.ok(google.includes('my-1.5 flex items-center gap-3'), 'the or divider must use the tighter margin');
  assert.ok(google.includes('px-4 py-1.5 text-sm'), 'the Google button must use the shorter padding');
  assert.ok(google.includes('Continue with Google'), 'the Google button must stay');
  const shell = read('components/auth/AuthShell.tsx');
  assert.ok(shell.includes('px-4 py-1'), 'the page must use the tighter vertical padding');
  assert.ok(shell.includes('justify-center px-4 py-3'), 'the form halves must use the tighter vertical padding');
  for (const file of ['components/auth/LoginForm.tsx', 'components/auth/RegisterForm.tsx']) {
    const src = read(file);
    assert.ok(src.includes('size="md" loading={loading}'), `${file} submit must use the shorter button`);
    assert.ok(!src.includes('mt-3 text-center'), `${file} footer links must use the tighter top margin`);
  }
  const input = read('components/ui/Input.tsx');
  assert.ok(input.includes("compact ? 'gap-0.5'"), 'compact inputs must use the tighter label gap');
});
