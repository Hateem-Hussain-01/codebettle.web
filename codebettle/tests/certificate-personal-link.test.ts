// Personal certificate link (temporary, Eman, 28 Nov 2026): one link
// per student — /certificates/<verificationToken> — sent to them
// directly. No login, no dashboard, no form. The name on the
// certificate comes from the database record, never from user input,
// so forwarding the link cannot change the name: whoever opens it
// gets that student's certificate, with that student's name.
//
// These tests pin the three pieces: the token resolves to the issued
// certificate (and to nothing for an unknown token), the download
// route serves a real PDF to the token with no session (the happy
// path the form tests never covered — wrong token is the same 404,
// STU-02), and the page itself is a no-login, no-input page (name
// from the record, Download button, revoked + not-found states,
// noindex) with a Copy link button in the admin certificates list.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NextRequest } from 'next/server';
import { __resetDbClient, __setDbClient } from '../lib/db/client';
import { __resetTestSession, __setTestSession } from '../lib/api-helpers';
import { createFakeDb, type FakeDb } from './fake-db';
import { getCertificateByToken } from '../lib/db/certificates';
import { GET as downloadGet } from '../app/api/certificates/[id]/download/route';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const TOKEN = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4';

let fake: FakeDb;

test.beforeEach(() => {
  fake = createFakeDb();
  __setDbClient(fake.asClient());
  __resetTestSession();
  fake.seed('User', [
    {
      id: 'student-1',
      name: 'Test Student',
      email: 'student@example.com',
      passwordHash: 'hash',
      role: 'student',
      status: 'active',
      joinedAt: new Date('2026-01-01'),
    },
  ]);
  fake.seed('Course', [
    { id: 'course-3', slug: 'python-machine-learning', title: 'Python Crash Course', thumbnail: null },
  ]);
  fake.seed('Enrollment', [
    { id: 'enr-1', studentId: 'student-1', courseId: 'course-3', enrolledAt: new Date('2026-05-01'), isCompleted: true, completedAt: new Date('2026-06-01'), paymentStatus: 'paid', amountPaid: 1500, couponUsed: null, deletedAt: null },
  ]);
  fake.seed('Certificate', [
    {
      id: 'cert-1',
      studentId: 'student-1',
      courseId: 'course-3',
      enrollmentId: 'enr-1',
      certificateNumber: 'CBAIB1002',
      verificationToken: TOKEN,
      batch: 'BATCH-8',
      issuedAt: new Date('2026-11-28'),
      revokedAt: null,
    },
  ]);
});

test.afterEach(() => {
  __resetDbClient();
  __resetTestSession();
});

test('the token resolves to the issued certificate (id + batch), null for an unknown token', async () => {
  const found = await getCertificateByToken(TOKEN);
  assert.equal(found?.id, 'cert-1');
  assert.equal(found?.certificateNumber, 'CBAIB1002');
  assert.equal(found?.batch, 'BATCH-8');
  assert.equal(await getCertificateByToken('f'.repeat(32)), null);
});

test('download: no session + the right token gets a real PDF with the certificate filename', async () => {
  // Force "no session" through the test seam — the real getSession()
  // reads cookies(), which throws outside a Next request scope.
  __setTestSession(null);
  const res = await downloadGet(
    new NextRequest(`http://localhost/api/certificates/cert-1/download?token=${TOKEN}`),
    { params: Promise.resolve({ id: 'cert-1' }) },
  );
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('Content-Type'), 'application/pdf');
  assert.equal(
    res.headers.get('Content-Disposition'),
    'attachment; filename="CodeBettle-Certificate-CBAIB1002.pdf"',
  );
  const buf = Buffer.from(await res.arrayBuffer());
  assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
});

test('the personal link page shows the stored name + Download, never asks for a name or a login', () => {
  const pageSrc = read('app/certificates/[token]/page.tsx');
  // The name comes from the database record, looked up by the token,
  // and is passed to the card — never typed in by the visitor.
  assert.ok(pageSrc.includes('getCertificateByToken'), 'the page must resolve the token to the issued certificate');
  assert.ok(pageSrc.includes('student?.name'), 'the name shown must be the stored student name');
  assert.ok(pageSrc.includes('<PersonalCertificateCard'), 'the valid state must render the personal certificate card');
  // The Download button hits the existing ?token= route with the
  // certificate's own id + token — no session needed.
  assert.ok(pageSrc.includes('/download?token=${certificate.verificationToken}'), 'the Download URL must use the token route');
  // No inputs of any kind: no name field, no email field, no login.
  assert.ok(!pageSrc.includes('<input'), 'the personal link page must have no inputs — the name is not typed in');
  assert.ok(!pageSrc.includes('/auth/login'), 'the personal link page must not ask for a login');
  assert.ok(!pageSrc.includes('getRequestSession'), 'the personal link page must never require a session');
  // Revoked shows as revoked with no download; unknown token is a
  // generic not-found; token URLs must never be indexed.
  assert.ok(pageSrc.includes('This certificate has been revoked'), 'a revoked certificate must show as revoked');
  assert.ok(pageSrc.includes('isn&apos;t valid'), 'an unknown token must show a generic not-found');
  assert.ok(pageSrc.includes('index: false'), 'token URLs must be noindex');
  // The card itself carries the Download button and nothing else
  // interactive — no inputs, no login.
  const cardSrc = read('components/certificates/PersonalCertificateCard.tsx');
  assert.ok(cardSrc.includes('Download your certificate'), 'the button must say Download your certificate');
  assert.ok(!cardSrc.includes('<input'), 'the card must have no inputs');
  assert.ok(!cardSrc.includes('/auth/login'), 'the card must not link to a login');
});

test('the admin certificates list has a Copy link button for the personal link', () => {
  const adminSrc = read('app/admin/certificates/certificates-client.tsx');
  assert.ok(adminSrc.includes('Copy link'), 'each valid certificate row must offer Copy link');
  assert.ok(adminSrc.includes('/certificates/${cert.verificationToken}'), 'the copied link must be the personal link for that certificate');
  assert.ok(adminSrc.includes('window.location.origin'), 'the link must use the live site origin, not a hardcoded host');
  assert.ok(adminSrc.includes('navigator.clipboard.writeText'), 'copying must use the clipboard');
  assert.ok(adminSrc.includes('Personal certificate link copied'), 'copying must confirm with a toast');
});
