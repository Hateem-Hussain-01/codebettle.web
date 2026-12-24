// Security audit 25 Dec 2026 - regression tests for C2 + H1-H4.
//
// C2: view-as admin-target escalation. Minting refuses admin
//     targets (teacher/ambassador/team), the session overlay strips
//     admin capability, and every admin guard rejects a viewAs
//     session even when it looks like an admin.
// H1: a restricted admin must not suspend / soft-delete / edit an
//     admin account; full admins still can; students unaffected.
// H2: layout area guards fail closed without x-pathname, and the
//     proxy page matcher no longer exempts prefetch requests.
// H3: certificate lookup never returns the download token; a
//     revoked certificate does not download via the public token.
// H4: referral credits earn on PAID, or FREE + COMPLETED - never on
//     bare enrollment (ambassador side here; team side is covered in
//     tests/team-credits.test.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { __resetDbClient, __setDbClient } from '../lib/db/client';
import { createFakeDb, type FakeDb } from './fake-db';
import {
  __resetTestSession,
  __setTestSession,
  requireAdmin,
  requireAdminArea,
  requireFullAdmin,
  requireRoles,
  requireSuperAdmin,
} from '../lib/api-helpers';
import {
  startAmbassadorViewAs,
  startTeamViewAs,
  startViewAs,
} from '../lib/services/recruitment-service';
import {
  deleteManagedUser,
  setUserStatus,
  updateManagedUser,
} from '../lib/services/admin-service';
import { createAmbassador, attributeSignupToAmbassador } from '../lib/db/ambassadors';
import { grantTeamAccess } from '../lib/db/team';
import {
  getAmbassadorCreditBalance,
  maybeAwardAmbassadorCreditsForEnrollment,
} from '../lib/db/ambassador-credits';
import { POST as lookupPost } from '../app/api/certificates/lookup/route';
import { GET as downloadGet } from '../app/api/certificates/[id]/download/route';
import { config as proxyConfig } from '../proxy';
import type { Actor } from '../lib/services/errors';
import type { SessionUser } from '../lib/services/auth-service';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const D = (s: string) => new Date(s);

const RESTRICTED_ACTOR: Actor = { id: 'admin-restricted', role: 'admin', isAdmin: true };
const FULL_ACTOR: Actor = { id: 'admin-full', role: 'admin', isAdmin: true };

let fake: FakeDb;

function seedUsers() {
  fake.seed('User', [
    { id: 'admin-full', name: 'Full Admin', email: 'full@example.com', passwordHash: 'x', role: 'admin', isAdmin: true, isTeacher: true, adminPermissions: null, status: 'active', joinedAt: D('2026-01-01') },
    { id: 'admin-restricted', name: 'Restricted Admin', email: 'restricted@example.com', passwordHash: 'x', role: 'admin', isAdmin: true, isTeacher: false, adminPermissions: { students: true, instructors: true }, status: 'active', joinedAt: D('2026-01-01') },
    { id: 'founder', name: 'Founder', email: 'founder@example.com', passwordHash: 'x', role: 'admin', isAdmin: true, isTeacher: true, adminPermissions: null, status: 'active', joinedAt: D('2026-01-01') },
    { id: 'teacher-1', name: 'Tea Cher', email: 'teacher@example.com', passwordHash: 'x', role: 'instructor', isAdmin: false, isTeacher: true, status: 'active', joinedAt: D('2026-01-01') },
    { id: 'student-1', name: 'Stu Dent', email: 'student@example.com', passwordHash: 'x', role: 'student', isAdmin: false, isTeacher: false, status: 'active', joinedAt: D('2026-01-01') },
  ]);
}

test.beforeEach(() => {
  fake = createFakeDb();
  __setDbClient(fake.asClient());
  seedUsers();
});

test.afterEach(() => {
  __resetDbClient();
  __resetTestSession();
});

// ---------------------------------------------------------------- C2 minting

test('C2: minting view-as for an admin target is refused (teacher, ambassador, team)', async () => {
  // Founder is admin + teacher: the exact escalation target.
  const teacher = await startViewAs(RESTRICTED_ACTOR, 'founder');
  assert.ok('error' in teacher, 'teacher view-as of an admin must be refused');

  fake.seed('Ambassador', [
    { id: 'amb-founder', userId: 'founder', email: 'founder@example.com', referralCode: 'ABCDEF', status: 'active', createdAt: D('2026-01-01'), updatedAt: D('2026-01-01') },
  ]);
  const ambassador = await startAmbassadorViewAs(RESTRICTED_ACTOR, 'founder');
  assert.ok('error' in ambassador, 'ambassador view-as of an admin must be refused');

  await grantTeamAccess({ email: 'founder@example.com', grantedBy: 'admin-full' });
  const team = await startTeamViewAs(RESTRICTED_ACTOR, 'founder');
  assert.ok('error' in team, 'team view-as of an admin must be refused');
});

test('C2: normal view-as of a non-admin teacher still mints', async () => {
  const result = await startViewAs(RESTRICTED_ACTOR, 'teacher-1');
  assert.ok(!('error' in result), 'teacher view-as must keep working');
  if (!('error' in result)) assert.equal(typeof result.token, 'string');
});

// ---------------------------------------------------------------- C2 guards

const VIEWAS_ADMIN_SESSION: SessionUser = {
  id: 'founder',
  name: 'Founder',
  email: 'founder@example.com',
  role: 'admin',
  isAdmin: true,
  viewAs: { adminId: 'admin-restricted', adminName: 'Restricted Admin', kind: 'teacher' },
};

test('C2: every admin guard rejects a viewAs session that looks like an admin', async () => {
  __setTestSession(VIEWAS_ADMIN_SESSION);
  for (const guard of [
    () => requireAdmin(),
    () => requireAdminArea('students'),
    () => requireFullAdmin(),
    () => requireSuperAdmin(),
    () => requireRoles(['admin']),
  ]) {
    const result = await guard();
    assert.ok('error' in result, 'guard must reject viewAs session');
    if ('error' in result) assert.equal(result.error.status, 403);
  }
});

test('C2: a normal admin session still passes the guards', async () => {
  __setTestSession({
    id: 'admin-full', name: 'Full Admin', email: 'full@example.com', role: 'admin', isAdmin: true,
  });
  assert.ok(!('error' in (await requireAdmin())));
  assert.ok(!('error' in (await requireAdminArea('students'))));
  assert.ok(!('error' in (await requireFullAdmin())));
  assert.ok(!('error' in (await requireRoles(['admin']))));
});

test('C2: overlay strips admin capability (source pin on lib/auth.ts)', () => {
  const src = read('lib/auth.ts');
  assert.ok(src.includes('isAdminAccount(target)'), 'overlay must refuse admin targets');
  assert.ok(src.includes('isAdmin: false'), 'overlay must force isAdmin off');
  assert.ok(src.includes('adminPermissions: undefined'), 'overlay must drop adminPermissions');
});

// ---------------------------------------------------------------- H1

test('H1: restricted admin cannot suspend, delete or edit an admin account', async () => {
  const suspend = await setUserStatus('admin-restricted', 'founder', 'suspended');
  assert.ok('error' in suspend, 'suspend of admin target must be refused');

  const del = await deleteManagedUser('admin-restricted', 'founder');
  assert.ok('error' in del, 'delete of admin target must be refused');

  const edit = await updateManagedUser('admin-restricted', 'founder', { name: 'Hacked' });
  assert.ok('error' in edit, 'edit of admin target must be refused');

  const emailEdit = await updateManagedUser('admin-restricted', 'founder', { email: 'new@example.com' });
  assert.ok('error' in emailEdit, 'email change of admin target must be refused');
});

test('H1: restricted admin still manages students; full admin can act on admin targets', async () => {
  const suspendStudent = await setUserStatus('admin-restricted', 'student-1', 'suspended');
  assert.ok(!('error' in suspendStudent), 'restricted admin keeps student management');

  const suspendAdmin = await setUserStatus('admin-full', 'founder', 'suspended');
  assert.ok(!('error' in suspendAdmin), 'full admin can suspend an admin account');
});

// ---------------------------------------------------------------- H2

test('H2: layout guards fail closed and proxy sets x-pathname on prefetch (source pins)', () => {
  const adminLayout = read('app/admin/layout.tsx');
  assert.ok(adminLayout.includes('if (!pathname)'), 'admin layout must fail closed without x-pathname');
  assert.ok(!adminLayout.includes('the redirect is skipped'), 'old fail-open comment must be gone');

  const studentLayout = read('app/student/layout.tsx');
  assert.ok(
    studentLayout.includes("if (pathname !== '/student/ambassador')"),
    'ambassador view-as must bounce on missing pathname too',
  );
  assert.ok(
    !studentLayout.includes("pathname !== null && pathname !== '/student/ambassador'"),
    'old fail-open condition must be gone',
  );

  const pageEntry = proxyConfig.matcher.find(
    (entry) => typeof entry === 'object' && entry.source.startsWith('/(('),
  );
  assert.ok(
    pageEntry && typeof pageEntry === 'object' && !('missing' in pageEntry),
    'page matcher must not exempt prefetch requests',
  );
});

// ---------------------------------------------------------------- H3

function seedCertificate(revoked: boolean) {
  fake.seed('Course', [
    {
      id: 'course-3', slug: 'python', title: 'Python Crash Course', description: '', longDescription: '',
      thumbnail: '/t.png', category: 'Web_Development', level: 'beginner', pricePkr: 1500, isFree: false,
      instructorId: 'teacher-1', zoomLink: null, schedule: null, status: 'published',
      isFeatured: false, isCompleted: false, completedAt: null, requirements: [], whatYouLearn: [],
      tags: [], enrolledCount: 0, rating: 0, reviewCount: 0,
      createdAt: D('2026-01-01'), updatedAt: D('2026-01-01'),
    },
  ]);
  fake.seed('Certificate', [
    {
      id: 'cert-1', studentId: 'student-1', courseId: 'course-3', enrollmentId: 'enr-1',
      certificateNumber: 'CBAIB1002', verificationToken: 'tok-secret-123',
      batch: 'BATCH-8', issuedAt: D('2026-11-28'), revokedAt: revoked ? D('2026-12-01') : null,
    },
  ]);
}

function jsonReq(url: string, body: unknown): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'x-real-ip': '203.0.113.9' },
  });
}

test('H3: lookup answer is generic and carries no token, name or certificate data', async () => {
  seedCertificate(false);
  const known = await lookupPost(jsonReq('http://localhost/api/certificates/lookup', { email: 'student@example.com' }));
  assert.equal(known.status, 200);
  const knownText = await known.text();
  assert.deepEqual(JSON.parse(knownText), { status: 'ok' });
  assert.ok(!knownText.includes('tok-secret-123'), 'token must never be returned');
  assert.ok(!knownText.includes('Stu Dent'), 'name must not leak');
  assert.ok(!knownText.includes('CBAIB1002'), 'certificate number must not leak');

  const unknown = await lookupPost(jsonReq('http://localhost/api/certificates/lookup', { email: 'nobody@example.com' }));
  assert.equal(unknown.status, 200);
  assert.deepEqual(await unknown.json(), { status: 'ok' }, 'unknown email answers identically');
});

test('H3: a revoked certificate does not download via the public token', async () => {
  seedCertificate(true);
  __setTestSession(null);
  const res = await downloadGet(
    new NextRequest('http://localhost/api/certificates/cert-1/download?token=tok-secret-123'),
    { params: Promise.resolve({ id: 'cert-1' }) },
  );
  assert.equal(res.status, 404, 'revoked + token must be the same 404 as missing');
});

// ---------------------------------------------------------------- H4

test('H4: ambassador credits earn on paid, or free + completed - never on bare enrollment', async () => {
  const ambassador = await createAmbassador({
    email: 'teacher@example.com', userId: 'teacher-1', referralCode: 'FG2SZU',
  });
  assert.equal(await attributeSignupToAmbassador(ambassador.id, 'student-1'), true);

  const seedEnrollment = (id: string, paymentStatus: string, isCompleted: boolean) =>
    fake.seed('Enrollment', [
      {
        id, studentId: 'student-1', courseId: 'course-3', batchId: null,
        enrolledAt: D('2026-02-02'), isCompleted, completedAt: isCompleted ? D('2026-02-20') : null,
        paymentStatus, amountPaid: paymentStatus === 'paid' ? 1500 : 0, couponUsed: null, deletedAt: null,
      },
    ]);

  // Unpaid enrollment: nothing (the farming path).
  seedEnrollment('enr-pending', 'pending', false);
  assert.equal(await maybeAwardAmbassadorCreditsForEnrollment('enr-pending'), false);
  // Free but not completed: nothing yet.
  seedEnrollment('enr-free', 'free', false);
  assert.equal(await maybeAwardAmbassadorCreditsForEnrollment('enr-free'), false);
  assert.equal(await getAmbassadorCreditBalance(ambassador.id), 0);
  // Free + completed: earns.
  seedEnrollment('enr-free-done', 'free', true);
  assert.equal(await maybeAwardAmbassadorCreditsForEnrollment('enr-free-done'), true);
  assert.equal(await getAmbassadorCreditBalance(ambassador.id), 100);
  // A later paid enrollment does not double-award.
  seedEnrollment('enr-paid', 'paid', false);
  assert.equal(await maybeAwardAmbassadorCreditsForEnrollment('enr-paid'), false);
  assert.equal(await getAmbassadorCreditBalance(ambassador.id), 100);
});
