// Temporary certificate request + approve + claim (Eman, 28 Nov 2026):
// Batch 08 students fill a public form (name + email) at
// /certificates/request; the admin Allows each one in Admin ->
// Certificates, which ISSUES the real certificate at once (same gates
// as the Issue form: enrollment completed + paid/free); the student
// then opens ONE shared link, /certificates/claim, types the same name
// + email, and is redirected to their personal link
// (/certificates/<token>) with the Download button. The issued
// Certificate row is permanent (verifiable via /verify); only the
// request form, the claim link and the admin approval section are
// temporary.
//
// These tests pin the whole chain: request create + dedupe, approve
// issues a real certificate (and, since 29 Nov 2026, provisions a
// missing account + enrollment instead of failing — only an enrollment
// that EXISTS but is not completed still fails, leaving the request
// pending), reject frees the email for a fresh request, claim answers
// only for the matching name + email (wrong name = same generic
// not_found; pending = 'pending'), and the claim fallback finds
// certificates issued the old way. Page pins cover both public forms
// + the admin Allow button.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import { __resetDbClient, __setDbClient } from '../lib/db/client';
import { __resetTestSession, __setTestSession } from '../lib/api-helpers';
import { createFakeDb, type FakeDb } from './fake-db';
import type { SessionUser } from '../lib/services/auth-service';
import { getCertificateByToken } from '../lib/db/certificates';
import { listCertificateRequests } from '../lib/db/certificate-requests';
import { getSafeUserByEmail } from '../lib/db/users';
import { listEnrollments } from '../lib/db/enrollments';
import { POST as requestPost } from '../app/api/certificates/requests/route';
import { POST as claimPost } from '../app/api/certificates/claim/route';
import { POST as approvePost } from '../app/api/admin/certificate-requests/[id]/approve/route';
import { POST as rejectPost } from '../app/api/admin/certificate-requests/[id]/reject/route';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const D = (s: string) => new Date(s);

const ADMIN: SessionUser = { id: 'admin-1', name: 'Admin', email: 'admin@codebettle.com', role: 'admin' };

let fake: FakeDb;

function seedBase() {
  fake.seed('User', [
    { id: 'student-1', name: 'Test Student', email: 'student@example.com', passwordHash: 'hash', role: 'student', status: 'active', joinedAt: D('2026-01-01') },
    { id: 'student-2', name: 'No Enrollment', email: 'noenroll@example.com', passwordHash: 'hash', role: 'student', status: 'active', joinedAt: D('2026-01-01') },
    { id: 'student-3', name: 'Not Complete', email: 'notcomplete@example.com', passwordHash: 'hash', role: 'student', status: 'active', joinedAt: D('2026-01-01') },
    { id: 'student-4', name: 'Old Way', email: 'oldway@example.com', passwordHash: 'hash', role: 'student', status: 'active', joinedAt: D('2026-01-01') },
  ]);
  fake.seed('Course', [
    { id: 'course-3', slug: 'python-machine-learning', title: 'Python Crash Course', thumbnail: null, category: 'Programming' },
  ]);
  fake.seed('Batch', [
    { id: 'batch-8', courseId: 'course-3', batchNumber: 8, status: 'completed', startDate: D('2026-09-01'), endDate: D('2026-11-01'), capacity: 30, instructorId: null, createdAt: D('2026-09-01'), updatedAt: D('2026-09-01') },
  ]);
  fake.seed('Enrollment', [
    { id: 'enr-1', studentId: 'student-1', courseId: 'course-3', batchId: 'batch-8', enrolledAt: D('2026-09-01'), isCompleted: true, completedAt: D('2026-11-01'), paymentStatus: 'paid', amountPaid: 1500, couponUsed: null, deletedAt: null },
    { id: 'enr-3', studentId: 'student-3', courseId: 'course-3', batchId: 'batch-8', enrolledAt: D('2026-09-01'), isCompleted: false, completedAt: null, paymentStatus: 'paid', amountPaid: 1500, couponUsed: null, deletedAt: null },
    { id: 'enr-4', studentId: 'student-4', courseId: 'course-3', batchId: 'batch-8', enrolledAt: D('2026-09-01'), isCompleted: true, completedAt: D('2026-11-01'), paymentStatus: 'paid', amountPaid: 1500, couponUsed: null, deletedAt: null },
  ]);
}

test.beforeEach(() => {
  fake = createFakeDb();
  __setDbClient(fake.asClient());
  __resetTestSession();
  seedBase();
});

test.afterEach(() => {
  __resetDbClient();
  __resetTestSession();
});

const requestBody = (email: string, firstName = 'Test', lastName = 'Student') =>
  new NextRequest('http://localhost/api/certificates/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName, lastName, email }),
  });

const claimBody = (email: string, firstName = 'Test', lastName = 'Student') =>
  new NextRequest('http://localhost/api/certificates/claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ firstName, lastName, email }),
  });

test('request: creates a pending Batch 08 request; a second submit for the same email is already_submitted, not a duplicate', async () => {
  __setTestSession(null);
  const first = await requestPost(requestBody('student@example.com'));
  assert.equal(first.status, 201);
  assert.equal((await first.json()).status, 'submitted');
  const second = await requestPost(requestBody('student@example.com'));
  assert.equal(second.status, 200);
  assert.equal((await second.json()).status, 'already_submitted');
  const page = await listCertificateRequests({ status: 'pending' });
  assert.equal(page.total, 1);
  assert.equal(page.items[0].studentName, 'Test Student');
  assert.equal(page.items[0].courseId, 'course-3');
  assert.equal(page.items[0].batch, 'BATCH-8');
});

test('approve: issues the real certificate at once (auto number, batch, token) and marks the request approved', async () => {
  __setTestSession(null);
  await requestPost(requestBody('student@example.com'));
  const { items } = await listCertificateRequests({ status: 'pending' });
  __setTestSession(ADMIN);
  const res = await approvePost(new NextRequest('http://localhost/api/admin/certificate-requests/x/approve', { method: 'POST' }), {
    params: Promise.resolve({ id: items[0].id }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.certificate.certificateNumber, 'CB-2026-001');
  assert.equal(data.certificate.batch, 'BATCH-8');
  assert.equal(data.certificate.studentId, 'student-1');
  assert.equal(data.certificate.enrollmentId, 'enr-1');
  assert.equal(data.request.status, 'approved');
  assert.equal(data.request.certificateId, data.certificate.id);
  // The issued certificate is verifiable by its token — the permanent record.
  const verified = await getCertificateByToken(data.certificate.verificationToken);
  assert.equal(verified?.id, data.certificate.id);
  assert.equal((await listCertificateRequests({ status: 'pending' })).total, 0);
});

test('approve: no account / no enrollment — provisions the student + enrollment and issues the certificate (Eman, 29 Nov 2026)', async () => {
  __setTestSession(null);
  // No account at all for this email.
  await requestPost(requestBody('ghost@example.com', 'Ghost', 'Person'));
  // Account, but no enrollment for this student.
  await requestPost(requestBody('noenroll@example.com', 'No', 'Enrollment'));
  const { items } = await listCertificateRequests({ status: 'pending' });
  assert.equal(items.length, 2);
  __setTestSession(ADMIN);
  const approve = (id: string) =>
    approvePost(new NextRequest('http://localhost/api/admin/certificate-requests/x/approve', { method: 'POST' }), {
      params: Promise.resolve({ id }),
    });
  const byEmail = Object.fromEntries(items.map((r) => [r.email, r.id]));
  // No account: the student is provisioned from the request's own
  // name + email, the enrollment is provisioned as completed for
  // Batch 08, and the certificate issues — no "student not found".
  const ghost = await approve(byEmail['ghost@example.com']);
  assert.equal(ghost.status, 200);
  const ghostData = await ghost.json();
  assert.equal(ghostData.certificate.certificateNumber, 'CB-2026-001');
  assert.equal(ghostData.certificate.batch, 'BATCH-8');
  assert.equal(ghostData.request.status, 'approved');
  const ghostUser = await getSafeUserByEmail('ghost@example.com');
  assert.ok(ghostUser, 'approval must create the student account');
  assert.equal(ghostUser?.name, 'Ghost Person');
  assert.equal(ghostData.certificate.studentId, ghostUser?.id);
  const ghostEnrollments = await listEnrollments({ studentId: ghostUser!.id, courseId: 'course-3' });
  assert.equal(ghostEnrollments.total, 1);
  assert.equal(ghostEnrollments.items[0].isCompleted, true);
  assert.equal(ghostEnrollments.items[0].batchId, 'batch-8');
  assert.equal(ghostData.certificate.enrollmentId, ghostEnrollments.items[0].id);
  // The issued certificate is verifiable by its token, and claimable
  // by the same name + email — no login anywhere.
  const verified = await getCertificateByToken(ghostData.certificate.verificationToken);
  assert.equal(verified?.id, ghostData.certificate.id);
  __setTestSession(null);
  const claimed = await claimPost(claimBody('ghost@example.com', 'Ghost', 'Person'));
  const claimedData = await claimed.json();
  assert.equal(claimedData.status, 'found');
  assert.equal(claimedData.verificationToken, ghostData.certificate.verificationToken);
  // No enrollment: same provisioning, second certificate number.
  __setTestSession(ADMIN);
  const noEnroll = await approve(byEmail['noenroll@example.com']);
  assert.equal(noEnroll.status, 200);
  const noEnrollData = await noEnroll.json();
  assert.equal(noEnrollData.certificate.certificateNumber, 'CB-2026-002');
  assert.equal(noEnrollData.certificate.studentId, 'student-2');
  assert.equal((await listCertificateRequests({ status: 'pending' })).total, 0);
});

test('approve: an enrollment that EXISTS but is not completed still fails — the request stays pending', async () => {
  __setTestSession(null);
  await requestPost(requestBody('notcomplete@example.com', 'Not', 'Complete'));
  const { items } = await listCertificateRequests({ status: 'pending' });
  assert.equal(items.length, 1);
  __setTestSession(ADMIN);
  const res = await approvePost(new NextRequest('http://localhost/api/admin/certificate-requests/x/approve', { method: 'POST' }), {
    params: Promise.resolve({ id: items[0].id }),
  });
  assert.equal((await res.json()).error, 'Course is not completed yet');
  // The request is still pending — nothing was half-issued.
  assert.equal((await listCertificateRequests({ status: 'pending' })).total, 1);
  assert.equal((await listCertificateRequests({ status: 'approved' })).total, 0);
});

test('reject: marks the request rejected, and the student may submit a fresh request afterwards', async () => {
  __setTestSession(null);
  await requestPost(requestBody('student@example.com'));
  const { items } = await listCertificateRequests({ status: 'pending' });
  __setTestSession(ADMIN);
  const res = await rejectPost(new NextRequest('http://localhost/api/admin/certificate-requests/x/reject', { method: 'POST' }), {
    params: Promise.resolve({ id: items[0].id }),
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).request.status, 'rejected');
  __setTestSession(null);
  const again = await requestPost(requestBody('student@example.com'));
  assert.equal((await again.json()).status, 'submitted');
});

test('claim: matching name + email returns the personal-link token; wrong name is the same generic not_found; pending says pending', async () => {
  __setTestSession(null);
  await requestPost(requestBody('student@example.com'));
  const { items } = await listCertificateRequests({ status: 'pending' });
  // Still pending — the claim says so, it does not issue anything.
  assert.equal((await (await claimPost(claimBody('student@example.com'))).json()).status, 'pending');
  __setTestSession(ADMIN);
  const approved = await approvePost(new NextRequest('http://localhost/api/admin/certificate-requests/x/approve', { method: 'POST' }), {
    params: Promise.resolve({ id: items[0].id }),
  });
  const token = (await approved.json()).certificate.verificationToken as string;
  __setTestSession(null);
  const found = await claimPost(claimBody('student@example.com'));
  const foundData = await found.json();
  assert.equal(foundData.status, 'found');
  assert.equal(foundData.verificationToken, token);
  assert.equal(foundData.studentName, 'Test Student');
  // Wrong name, right email: generic not_found (never reveals which part failed).
  assert.equal((await (await claimPost(claimBody('student@example.com', 'Wrong', 'Name'))).json()).status, 'not_found');
  // Unknown email: same generic not_found.
  assert.equal((await (await claimPost(claimBody('nobody@example.com', 'No', 'Body'))).json()).status, 'not_found');
});

test('claim fallback: a certificate issued the old way (no request) is claimable by the same name + email', async () => {
  fake.seed('Certificate', [
    {
      id: 'cert-old',
      studentId: 'student-4',
      courseId: 'course-3',
      enrollmentId: 'enr-4',
      certificateNumber: 'CB-2026-009',
      verificationToken: 'b'.repeat(32),
      batch: 'BATCH-8',
      issuedAt: D('2026-11-28'),
      revokedAt: null,
    },
  ]);
  __setTestSession(null);
  const res = await claimPost(claimBody('oldway@example.com', 'Old', 'Way'));
  const data = await res.json();
  assert.equal(data.status, 'found');
  assert.equal(data.verificationToken, 'b'.repeat(32));
});

test('the request page is a public name + email form for Batch 08 that never asks for a login', () => {
  const src = read('app/certificates/request/page.tsx');
  assert.ok(src.includes('/api/certificates/requests'), 'the form must post to the requests route');
  assert.ok(src.includes('Submit Request'), 'the button must say Submit Request');
  assert.ok(src.includes('Batch 08'), 'the form must say which batch it is for');
  // Success state (Eman, 29 Nov 2026): NO download button or link —
  // Sir Hateem sends the download URL after approval.
  assert.ok(!src.includes('/certificates/claim'), 'the request page must not point to the claim link');
  assert.ok(!src.includes('Download Your Certificate'), 'the request page must not show a download button');
  assert.ok(src.includes('Sir Hateem will send you the download URL'), 'the success message must say Sir Hateem will send the download URL');
  assert.ok(!src.includes('/auth/login'), 'the request form must never ask for a login');
  assert.ok(!src.includes('getRequestSession'), 'the request page must never require a session');
});

test('the claim page is a public name + email form that redirects a match to the personal link', () => {
  const src = read('app/certificates/claim/page.tsx');
  assert.ok(src.includes('/api/certificates/claim'), 'the form must post to the claim route');
  assert.ok(src.includes('Download Your Certificate'), 'the button must say Download Your Certificate');
  assert.ok(src.includes('/certificates/${'), 'a match must redirect to the personal link');
  assert.ok(src.includes('still waiting for approval'), 'a pending request must say it is waiting');
  assert.ok(!src.includes('/auth/login'), 'the claim form must never ask for a login');
});

test('the admin certificates page has the temporary approval section with Allow per request', () => {
  const src = read('app/admin/certificates/certificates-client.tsx');
  assert.ok(src.includes('Certificate Requests'), 'the admin page must list the requests');
  assert.ok(src.includes('Allow'), 'each pending request must have an Allow button');
  assert.ok(src.includes('/api/admin/certificate-requests/${'), 'Allow must call the approve route');
  assert.ok(src.includes('certificate-requests'), 'the section must fetch the requests API');
});
