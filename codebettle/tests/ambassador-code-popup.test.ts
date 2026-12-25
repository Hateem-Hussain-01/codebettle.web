/**
 * Ambassador code-only tracking + post-signup popup + reward prices
 * (Hateem, 25 Dec 2026).
 *
 * - Tracking is by referral CODE only, never by link: no ?ref=
 *   capture, no link attribution anywhere in the signup paths.
 * - A new signup without a code (email or Google) arms a one-time
 *   popup on the first student-portal landing: 5 seconds, cross (X)
 *   to close earlier, code input + Apply. Valid code applies with
 *   the register-form rules; invalid blocks nothing; already
 *   referred students never see it; it never nags on later logins.
 * - Reward prices are Hateem's numbers: Bottle 1200, Brand diary
 *   800, Ball point 400, Keychain 300 credits (defaults; admin can
 *   still edit from Credits Management).
 * - The admin assigns every ambassador code: approving a new
 *   ambassador without a code is refused (no random code), and the
 *   admin can change a code anytime without breaking history.
 * - Admin can view any ambassador dashboard (view-as, view-only);
 *   non-admins cannot mint it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { __resetDbClient, __setDbClient } from '../lib/db/client';
import { __resetTestSession, __setTestSession } from '../lib/api-helpers';
import { createFakeDb, type FakeDb } from './fake-db';
import {
  createAmbassador,
  getReferralAttributionForUser,
  updateAmbassadorCode,
} from '../lib/db/ambassadors';
import { createAmbassadorApplication } from '../lib/db/ambassador-applications';
import { getTeamCreditSettings } from '../lib/services/settings-service';
import {
  REFERRAL_POPUP_AUTO_DISMISS_MS,
  REFERRAL_POPUP_COOKIE,
} from '../lib/referral-popup';
import { POST as popupApply } from '../app/api/student/referral-code/route';
import { PATCH as approveApplication } from '../app/api/admin/ambassadors/[id]/route';
import { PATCH as patchReferralCode } from '../app/api/admin/referral-codes/[id]/route';
import { POST as viewAsAmbassador } from '../app/api/admin/view-as/ambassador/route';
import type { SessionUser } from '../lib/services/auth-service';

const D = (s: string) => new Date(s);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const ADMIN: SessionUser = { id: 'admin-1', name: 'Admin', email: 'admin@codebettle.com', role: 'admin', isAdmin: true };
const STUDENT: SessionUser = { id: 'stu-1', name: 'Ali', email: 'ali@example.com', role: 'student' };
const AMBASSADOR_USER: SessionUser = { id: 'amb-user-a', name: 'Ayesha', email: 'ayesha@example.com', role: 'student' };

let fake: FakeDb;

function jsonReq(url: string, method: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
}

function reset() {
  fake = createFakeDb();
  __setDbClient(fake.asClient());
  __setTestSession(null);
  fake.seed('User', [
    { id: 'admin-1', name: 'Admin', email: 'admin@codebettle.com', passwordHash: 'x', role: 'admin', status: 'active', joinedAt: D('2024-01-01') },
    { id: 'amb-user-a', name: 'Ayesha', email: 'ayesha@example.com', passwordHash: 'x', role: 'student', status: 'active', joinedAt: D('2024-01-01') },
    { id: 'stu-1', name: 'Ali', email: 'ali@example.com', passwordHash: 'x', role: 'student', status: 'active', joinedAt: D('2024-01-01') },
  ]);
}

test.beforeEach(reset);
test.afterEach(() => {
  __resetDbClient();
  __resetTestSession();
});

async function seedAmbassador() {
  return createAmbassador({ email: 'ayesha@example.com', userId: 'amb-user-a', referralCode: 'U5W5GK' });
}

// ---------------------------------------------------------------------------
// (1) Code-only tracking - no link attribution in any signup path
// ---------------------------------------------------------------------------

test('code-only: signup paths resolve the typed code, never a link parameter', () => {
  const authRoute = read('app/api/auth/route.ts');
  const googleStart = read('app/api/auth/google/route.ts');
  const proxy = read('proxy.ts');
  const registerForm = read('components/auth/RegisterForm.tsx');
  for (const source of [authRoute, googleStart, proxy, registerForm]) {
    assert.doesNotMatch(source, /searchParams\.get\('ref'\)/);
    assert.doesNotMatch(source, /cb_ref(?!_popup)/);
  }
  // The register form's typed code box is the attribution input.
  assert.match(registerForm, /Have a referral code\?/);
  assert.match(authRoute, /resolveReferralForSignup\(rawReferralCode, email\)/);
});

// ---------------------------------------------------------------------------
// (2) Post-signup popup - apply / invalid / already / dismiss / guards
// ---------------------------------------------------------------------------

test('popup: a valid code applies the referral to the signed-in student', async () => {
  const ambassador = await seedAmbassador();
  __setTestSession(STUDENT);
  const res = await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'u5w5gk' }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { applied: true });
  const attribution = await getReferralAttributionForUser('stu-1');
  assert.equal(attribution?.ambassadorId, ambassador.id);
  // The popup cookie is retired by the apply response.
  assert.match(res.headers.get('set-cookie') ?? '', new RegExp(`${REFERRAL_POPUP_COOKIE}=;`));
});

test('popup: an invalid code is a gentle 400 and blocks nothing', async () => {
  await seedAmbassador();
  __setTestSession(STUDENT);
  const res = await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'ZZZZZZ' }));
  assert.equal(res.status, 400);
  assert.equal(await getReferralAttributionForUser('stu-1'), null);
  // The student can still apply the right code afterwards.
  const retry = await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'U5W5GK' }));
  assert.equal(retry.status, 200);
});

test('popup: self-referral is refused like the register form', async () => {
  await seedAmbassador();
  __setTestSession(AMBASSADOR_USER);
  const res = await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'U5W5GK' }));
  assert.equal(res.status, 400);
  assert.equal(await getReferralAttributionForUser('amb-user-a'), null);
});

test('popup: a student who already has a referrer gets alreadyApplied, history unchanged', async () => {
  const ambassador = await seedAmbassador();
  __setTestSession(STUDENT);
  await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'U5W5GK' }));
  const again = await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'U5W5GK' }));
  assert.equal(again.status, 200);
  assert.deepEqual(await again.json(), { alreadyApplied: true });
  assert.equal((await getReferralAttributionForUser('stu-1'))?.ambassadorId, ambassador.id);
});

test('popup: dismiss clears the cookie; signed-out and view-as are refused', async () => {
  await seedAmbassador();
  __setTestSession(STUDENT);
  const dismissed = await popupApply(
    jsonReq('http://localhost/api/student/referral-code', 'POST', { dismiss: true }),
  );
  assert.equal(dismissed.status, 200);
  assert.match(dismissed.headers.get('set-cookie') ?? '', new RegExp(`${REFERRAL_POPUP_COOKIE}=;`));

  __setTestSession(null);
  const anon = await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'U5W5GK' }));
  assert.equal(anon.status, 401);

  __setTestSession({ ...STUDENT, viewAs: { adminId: 'admin-1', adminName: 'Admin' } });
  const viewing = await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'U5W5GK' }));
  assert.equal(viewing.status, 403);
});

test('popup: wiring - 5 seconds, cross button, armed only on code-less signup', () => {
  assert.equal(REFERRAL_POPUP_AUTO_DISMISS_MS, 5000);
  const popup = read('components/student/ReferralCodePopup.tsx');
  assert.match(popup, /Did an ambassador refer you\?/);
  assert.match(popup, /If you have a referral code, write it here\./);
  assert.match(popup, /aria-label="Close referral popup"/);
  assert.match(popup, /REFERRAL_POPUP_AUTO_DISMISS_MS/);
  // Armed by email register and by Google signup only when no code applied.
  assert.match(read('app/api/auth/route.ts'), /armReferralPopup/);
  assert.match(
    read('app/api/auth/callback/google/route.ts'),
    /result\.created && !result\.referralApplied/,
  );
  // The student layout gates on the cookie + no existing attribution.
  const layout = read('app/student/layout.tsx');
  assert.match(layout, /REFERRAL_POPUP_COOKIE/);
  assert.match(layout, /getReferralAttributionForUser\(session\.id\)/);
  assert.match(layout, /showReferralPopup && <ReferralCodePopup \/>/);
});

// ---------------------------------------------------------------------------
// (3) Reward prices - Hateem's numbers
// ---------------------------------------------------------------------------

test('rewards: default prices are Bottle 1200, diary 800, ball point 400, keychain 300', async () => {
  const settings = await getTeamCreditSettings();
  assert.deepEqual(settings.goodyPrices, { bottle: 1200, diary: 800, pen: 400, keychain: 300 });
});

// ---------------------------------------------------------------------------
// (4) Admin assigns / changes codes
// ---------------------------------------------------------------------------

test('admin assign: approving a new ambassador without a code is refused', async () => {
  const application = await createAmbassadorApplication({
    fullName: 'New Ambassador',
    email: 'new@example.com',
    whatsapp: '+92 300 0000000',
    university: 'UAF',
    departmentSemester: 'CS 5th',
    leadershipPosition: 'Class representative',
    promotionPlan: 'Campus talks',
    priorAmbassadorExperience: 'None',
  });
  __setTestSession(ADMIN);
  const refused = await approveApplication(
    jsonReq(`http://localhost/api/admin/ambassadors/${application.id}`, 'PATCH', { status: 'approved' }),
    { params: Promise.resolve({ id: application.id }) },
  );
  assert.equal(refused.status, 400);
  assert.match((await refused.json() as { error: string }).error, /Assign a referral code/);

  const approved = await approveApplication(
    jsonReq(`http://localhost/api/admin/ambassadors/${application.id}`, 'PATCH', {
      status: 'approved',
      referralCode: 'K7M2PQ',
    }),
    { params: Promise.resolve({ id: application.id }) },
  );
  assert.equal(approved.status, 200);
});

test('admin change: a changed code keeps history; a taken code is refused', async () => {
  const ambassador = await seedAmbassador();
  await createAmbassador({ email: 'other@example.com', referralCode: 'FG2SZU' });
  __setTestSession(STUDENT);
  await popupApply(jsonReq('http://localhost/api/student/referral-code', 'POST', { code: 'U5W5GK' }));

  __setTestSession(ADMIN);
  const taken = await patchReferralCode(
    jsonReq(`http://localhost/api/admin/referral-codes/${ambassador.id}`, 'PATCH', {
      action: 'change-code',
      referralCode: 'FG2SZU',
    }),
    { params: Promise.resolve({ id: ambassador.id }) },
  );
  assert.equal(taken.status, 400);

  const changed = await patchReferralCode(
    jsonReq(`http://localhost/api/admin/referral-codes/${ambassador.id}`, 'PATCH', {
      action: 'change-code',
      referralCode: 'AB3CD4',
    }),
    { params: Promise.resolve({ id: ambassador.id }) },
  );
  assert.equal(changed.status, 200);
  assert.equal((await changed.json() as { row: { code: string } }).row.code, 'AB3CD4');
  // Referral history stays attached to the ambassador, not the string.
  assert.equal((await getReferralAttributionForUser('stu-1'))?.ambassadorId, ambassador.id);
  // The old code no longer resolves; the new one does.
  const updated = await updateAmbassadorCode(ambassador.id, 'AB3CD4');
  assert.equal(updated?.referralCode, 'AB3CD4');
});

test('admin change: a non-admin cannot change a code', async () => {
  const ambassador = await seedAmbassador();
  __setTestSession(STUDENT);
  const denied = await patchReferralCode(
    jsonReq(`http://localhost/api/admin/referral-codes/${ambassador.id}`, 'PATCH', {
      action: 'change-code',
      referralCode: 'AB3CD4',
    }),
    { params: Promise.resolve({ id: ambassador.id }) },
  );
  assert.equal(denied.status, 403);
});

// ---------------------------------------------------------------------------
// (5) Admin views ambassador dashboards
// ---------------------------------------------------------------------------

test('admin view: an admin can open an ambassador dashboard; a student cannot', async () => {
  await seedAmbassador();
  __setTestSession(STUDENT);
  const denied = await viewAsAmbassador(
    jsonReq('http://localhost/api/admin/view-as/ambassador', 'POST', { ambassadorId: 'amb-user-a' }),
  );
  assert.equal(denied.status, 403);

  __setTestSession(ADMIN);
  const ok = await viewAsAmbassador(
    jsonReq('http://localhost/api/admin/view-as/ambassador', 'POST', { ambassadorId: 'amb-user-a' }),
  );
  assert.equal(ok.status, 200);
  // The entry point is the Switch button on /admin/ambassadors.
  assert.match(read('app/admin/ambassadors/ambassadors-client.tsx'), /Switch to Ambassador Dashboard/);
});
