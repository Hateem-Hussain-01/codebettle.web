/**
 * Temporary certificate requests (Eman, 28 Nov 2026).
 *
 * Batch 08 students fill a public form (name + email) instead of the
 * admin picking each student from dropdowns. The admin sees the names
 * in Admin -> Certificates and Allows each one — Allow ISSUES the real
 * certificate immediately (same service + same enrollment gates as the
 * Issue form: completed + paid/free). The student then opens ONE shared
 * claim link, types the same name + email, and gets the Download page.
 *
 * NO ACCOUNT NEEDED (Eman, 29 Nov 2026): Allow issues the certificate
 * whether or not the student has an account — the student never has
 * to create one for this temporary flow. When the request's email has
 * no User, approval provisions one (same unusable-password convention
 * as user imports: a bcrypt hash of a random value nobody knows), and
 * when there is no enrollment for the student in this course, it
 * provisions that too, marked completed for this batch. Eman's
 * approval IS the attestation that the student completed Batch 08.
 * No payment is recorded as verified for a provisioned enrollment
 * (paymentStatus 'free', amountPaid 0). An enrollment that DOES exist
 * but is not completed still blocks approval — the admin marks it
 * complete first, as before.
 * The issued Certificate row is PERMANENT (verifiable via /verify
 * forever); only the request form, the claim link and the admin
 * approval section are temporary — deleted when Eman says so.
 *
 * The request flow is fixed to the Python Crash Course, Batch 08
 * (course-3 / BATCH-8): the course + batch are server-side constants,
 * never taken from client input.
 *
 * FAIL-SAFE (same shape as lib/db/ambassador-applications.ts): the
 * CertificateRequest table arrives via migration
 * 20261128T1922_add_certificate_requests, which Eman runs himself
 * (`npx prisma migrate deploy` — see README "Database: migrations +
 * seed"). Until it runs, reads return empty and writes return a clear
 * error telling him to run the migration first.
 */
import { randomBytes } from 'node:crypto';
import { getDb } from './client';
import { mapCertificateRequestRow } from './mappers';
import { parsePageParams, toPage, type Page } from './pagination';
import type { Certificate, CertificateRequest, CertificateRequestStatus, Enrollment } from './types';
import { getSafeUserByEmail, createUser } from './users';
import { listEnrollments, createEnrollment, updateEnrollment } from './enrollments';
import { getBatchesByCourse } from './batches';
import { getEnrollmentBatchLabel } from './batches';
import { hashPassword } from '../security';
import { issueCertificateWithRetry } from '../services/certificate-service';

/** The only course + batch this temporary flow serves. */
export const CERTIFICATE_REQUEST_COURSE_ID = 'course-3';
export const CERTIFICATE_REQUEST_BATCH = 'BATCH-8';

/** Collapse whitespace + trim — the same name typed with extra spaces still matches. */
export function normalizeCertificateName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Trim + lowercase — emails are matched case-insensitively. */
export function normalizeCertificateEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** True when the error is "relation does not exist" for the CertificateRequest table (migration not run yet). */
export function isMissingCertificateRequestTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  const message = (error as { message?: unknown }).message;
  const text = typeof message === 'string' ? message : '';
  const namesTable = text.includes('CertificateRequest');
  if (code === '42P01' && namesTable) return true;
  return /relation .* does not exist/i.test(text) && namesTable;
}

export const CERTIFICATE_REQUEST_TABLE_MISSING_MESSAGE =
  'The CertificateRequest table is not set up yet — run `npx prisma migrate deploy` (migration 20261128T1922_add_certificate_requests) first.';

/** Cheap probe: true when the table exists (migration has run). */
export async function isCertificateRequestTableReady(): Promise<boolean> {
  try {
    await getDb().orm.public.CertificateRequest.orderBy((r) => r.createdAt.desc()).limit(1).all();
    return true;
  } catch (error) {
    if (isMissingCertificateRequestTableError(error)) return false;
    throw error;
  }
}

/** A read that returns the fallback when the table is missing, instead of throwing. */
async function withCertificateRequestTableFallback<T>(fetch: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fetch();
  } catch (error) {
    if (isMissingCertificateRequestTableError(error)) return fallback;
    throw error;
  }
}

function throwIfTableMissing(error: unknown): never {
  if (isMissingCertificateRequestTableError(error)) {
    throw new Error(CERTIFICATE_REQUEST_TABLE_MISSING_MESSAGE);
  }
  throw error;
}

export interface CreateCertificateRequestInput {
  studentName: string;
  email: string;
}

/**
 * Create a pending request. A second request for the same email is
 * refused while a pending or approved one exists — the student already
 * has a request in the queue (a rejected request may be re-submitted).
 */
export async function createCertificateRequest(
  input: CreateCertificateRequestInput,
): Promise<{ request: CertificateRequest } | { error: string }> {
  const studentName = normalizeCertificateName(input.studentName);
  const email = normalizeCertificateEmail(input.email);
  try {
    const existing = await getCertificateRequestByEmail(email);
    if (existing && (existing.status === 'pending' || existing.status === 'approved')) {
      return { error: 'A certificate request already exists for this email.' };
    }
    const row = await getDb().orm.public.CertificateRequest.create({
      studentName,
      email,
      courseId: CERTIFICATE_REQUEST_COURSE_ID,
      batch: CERTIFICATE_REQUEST_BATCH,
      // Explicit: the test fake does not apply @default('pending')
      // (it only fills timestamp + Review defaults), and the real DB
      // default is a backstop, not the source of truth.
      status: 'pending',
    });
    return { request: mapCertificateRequestRow(row) };
  } catch (error) {
    throwIfTableMissing(error);
  }
}

/** The latest request for an email, or null. */
export async function getCertificateRequestByEmail(email: string): Promise<CertificateRequest | null> {
  const normalized = normalizeCertificateEmail(email);
  return withCertificateRequestTableFallback(async () => {
    const row = await getDb()
      .orm.public.CertificateRequest.where({ email: normalized })
      .orderBy((r) => r.requestedAt.desc())
      .first();
    return row ? mapCertificateRequestRow(row) : null;
  }, null);
}

export async function getCertificateRequestById(id: string): Promise<CertificateRequest | null> {
  return withCertificateRequestTableFallback(async () => {
    const row = await getDb().orm.public.CertificateRequest.where({ id }).first();
    return row ? mapCertificateRequestRow(row) : null;
  }, null);
}

export interface ListCertificateRequestsOptions {
  status?: CertificateRequestStatus;
  page?: string | string[];
  limit?: string | string[];
}

/** Requests oldest first — the admin works through the queue in order. */
export async function listCertificateRequests(
  opts: ListCertificateRequestsOptions = {},
): Promise<Page<CertificateRequest>> {
  const params = parsePageParams({ page: opts.page, limit: opts.limit });
  return withCertificateRequestTableFallback(async () => {
    let query = getDb().orm.public.CertificateRequest;
    if (opts.status) query = query.where({ status: opts.status });
    const total = (await query.all()).length;
    const rows = await query.orderBy((r) => r.requestedAt.asc()).limit(params.limit).offset(params.offset).all();
    return toPage(rows.map(mapCertificateRequestRow), total, params);
  }, toPage([], 0, params));
}

async function decideCertificateRequest(
  id: string,
  status: CertificateRequestStatus,
  adminId: string,
  certificateId?: string,
): Promise<CertificateRequest | null> {
  try {
    const row = await getDb().orm.public.CertificateRequest.where({ id }).first();
    if (!row) return null;
    const updated = await getDb()
      .orm.public.CertificateRequest.where({ id })
      .update({ status, decidedAt: new Date(), decidedBy: adminId, ...(certificateId ? { certificateId } : {}) });
    if (!updated) return null;
    return mapCertificateRequestRow(updated);
  } catch (error) {
    throwIfTableMissing(error);
  }
}

/**
 * Approve a request — and ISSUE the certificate right now. The student
 * account is found by email (or provisioned from the request's own
 * name + email when there is none — Eman, 29 Nov 2026: Allow issues
 * the certificate whether or not the student has an account); the
 * Batch 08 enrollment for that student is found by course + batch
 * label (or provisioned, marked completed, when there is none); the
 * certificate is issued through the same service as the admin Issue
 * form (auto number CB-<year>-<seq>, one certificate per enrollment).
 * A failure leaves the request pending with a clear reason for the
 * admin — the certificate is never half-issued. The only gate left
 * is an enrollment that EXISTS but is not completed (or not paid/free):
 * the admin marks it complete first, as before.
 */
export async function approveCertificateRequest(
  id: string,
  adminId: string,
): Promise<{ request: CertificateRequest; certificate: Certificate } | { error: string }> {
  try {
    const request = await getCertificateRequestById(id);
    if (!request) return { error: 'Certificate request not found' };
    if (request.status !== 'pending') return { error: 'This request has already been decided' };
    // No account for this email? Provision one from the request's own
    // name + email — the student never has to create an account for
    // this temporary flow. Unusable password: a bcrypt hash of a
    // random value nobody knows (same convention as user imports);
    // the student cannot sign in until a password is set via reset.
    let user = await getSafeUserByEmail(request.email);
    if (!user) {
      user = await createUser({
        name: request.studentName,
        email: request.email,
        passwordHash: await hashPassword(randomBytes(32).toString('hex')),
        role: 'student',
      });
    }
    const { items: enrollments } = await listEnrollments({
      studentId: user.id,
      courseId: request.courseId,
      limit: '100',
    });
    let enrollment: Enrollment | undefined;
    if (enrollments.length === 0) {
      // No enrollment at all for this student in this course? Provision
      // one, marked completed for this batch — Eman's approval is the
      // attestation that the student completed it. No payment is
      // recorded as verified ('free', amountPaid 0).
      const batches = await getBatchesByCourse(request.courseId).catch(() => []);
      const batch = batches.find((b) => `BATCH-${b.batchNumber}` === request.batch);
      const created = await createEnrollment({
        studentId: user.id,
        courseId: request.courseId,
        ...(batch ? { batchId: batch.id } : {}),
        paymentStatus: 'free',
        amountPaid: 0,
      });
      if ('error' in created) return { error: created.error };
      const completed = await updateEnrollment(created.enrollment.id, {
        isCompleted: true,
        completedAt: new Date().toISOString(),
      });
      if (!completed) return { error: 'Could not set up the enrollment for this student' };
      enrollment = completed;
    } else {
      // Prefer the enrollment in the requested batch (BATCH-8); otherwise
      // the first enrollment, so the issue service reports the real gate
      // failure (not completed / payment not verified) for it.
      enrollment = enrollments[0];
      for (const candidate of enrollments) {
        const label = await getEnrollmentBatchLabel(candidate.id).catch(() => null);
        if (label === request.batch) {
          enrollment = candidate;
          break;
        }
      }
    }
    const issued = await issueCertificateWithRetry({
      studentId: user.id,
      courseId: request.courseId,
      enrollmentId: enrollment.id,
      batch: request.batch ?? undefined,
    });
    if ('error' in issued) return { error: issued.error };
    const decided = await decideCertificateRequest(id, 'approved', adminId, issued.certificate.id);
    if (!decided) return { error: 'Certificate request not found' };
    return { request: decided, certificate: issued.certificate };
  } catch (error) {
    throwIfTableMissing(error);
  }
}

/** Reject a request — the student may submit a fresh one afterwards. */
export async function rejectCertificateRequest(
  id: string,
  adminId: string,
): Promise<{ request: CertificateRequest } | { error: string }> {
  try {
    const request = await getCertificateRequestById(id);
    if (!request) return { error: 'Certificate request not found' };
    if (request.status !== 'pending') return { error: 'This request has already been decided' };
    const decided = await decideCertificateRequest(id, 'rejected', adminId);
    if (!decided) return { error: 'Certificate request not found' };
    return { request: decided };
  } catch (error) {
    throwIfTableMissing(error);
  }
}
