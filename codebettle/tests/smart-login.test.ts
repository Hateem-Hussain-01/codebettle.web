/**
 * Smart login (Eman, 5 Dec 2026): ONE sign-in page, no Student |
 * Instructor tabs, no portal dropdown, no separate ambassador
 * sign-in. The form posts with no requestedRole and the server lands
 * the user on their own portal; the in-portal switcher (Module 17,
 * extended here with the Ambassador Dashboard) moves them between
 * the portals they hold. The secret admin sign-in still sends
 * requestedRole 'admin' and stays admin-only.
 *
 * Source-inspection pins (the form is a client component and the
 * layouts are server components - neither renders in node), plus the
 * route-level guard rule.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('smart login: LoginForm has no role tabs and sends no requestedRole', () => {
  const form = read('components/auth/LoginForm.tsx');
  // No tab UI at all - neither the Student | Instructor tabs nor a
  // tablist of any kind. The secret admin page keeps a static "Admin"
  // label, which is a plain <p>, not a tab.
  assert.doesNotMatch(form, /role="tablist"/);
  assert.doesNotMatch(form, /role="tab"/);
  assert.doesNotMatch(form, /switchTab/);
  assert.doesNotMatch(form, />Student</);
  assert.doesNotMatch(form, />Instructor</);
  // The public submit sends no role: the only requestedRole in the
  // file is the admin page's literal 'admin'.
  assert.doesNotMatch(form, /requestedRole: role/);
  assert.match(form, /requestedRole: 'admin'/);
  // No separate ambassador sign-in any more - ambassadors use this
  // same form and switch from inside.
  assert.doesNotMatch(form, /Login as Ambassador/);
  assert.doesNotMatch(form, /showAmbassadorLink/);
  assert.doesNotMatch(form, /\/ambassador\/login/);
  // "Become an Instructor" is shown to everyone now, not only on an
  // instructor tab.
  assert.match(form, /Become an Instructor/);
  assert.doesNotMatch(form, /role === 'instructor' &&/);
});

test('smart login: the auth route only guards an explicitly requested portal', () => {
  const route = read('app/api/auth/route.ts');
  assert.match(route, /if \(requestedRole !== undefined && !matchesLoginPortal\(user, requestedRole\)\)/);
  // The old default-tab fallback is gone - omitting the role must not
  // silently become a Student-tab sign-in.
  assert.doesNotMatch(route, /requestedRole \?\? 'student'/);
  // The mismatch messages name no tabs any more.
  assert.doesNotMatch(route, /switch to the .* tab to sign in/i);
});

test('smart login: the ambassador login page renders the same form, with its redirect kept', () => {
  const page = read('app/ambassador/login/page.tsx');
  assert.match(page, /<LoginForm googleEnabled=\{googleEnabled\} \/>/);
  assert.doesNotMatch(page, /showAmbassadorLink/);
  // Ambassadors still land on their dashboard from this entry point.
  assert.match(page, /redirect\('\/student\/ambassador'\)/);
});

test('smart login: student + instructor layouts feed the switcher (team + ambassador flags)', () => {
  const student = read('app/student/layout.tsx');
  assert.match(student, /hasTeamAccess=\{hasTeam\}/);
  assert.match(student, /isAmbassador=\{showAmbassadorNav\}/);
  const instructor = read('app/instructor/layout.tsx');
  assert.match(instructor, /isAmbassador=\{showAmbassadorNav\}/);
  // The student layout computes team access fail-safe, like the
  // instructor layout already did.
  assert.match(student, /hasTeamAccess\(session\)/);
});

test('smart login: PortalLayout passes the ambassador flag into the switcher', () => {
  const layout = read('components/layout/PortalLayout.tsx');
  assert.match(layout, /isAmbassador\?: boolean/);
  assert.match(layout, /getPortalSwitch\(user, pathname, adminBasePath, hasTeamAccess, isAmbassador\)/);
  // Admin is never offered in the switcher: the helper has no admin
  // target for the ambassador flag, and the layout adds none.
  assert.doesNotMatch(layout, /Switch to Admin Panel/);
});
