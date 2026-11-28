import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import {
  CERTIFICATE_REQUEST_BATCH,
  CERTIFICATE_REQUEST_COURSE_ID,
  getCertificateRequestByEmail,
  normalizeCertificateName,
} from '@/lib/db/certificate-requests';
import { getCertificateById, getCertificatesByStudent } from '@/lib/db/certificates';
import { getSafeUserByEmail } from '@/lib/db/users';

/**
 * POST /api/certificates/claim — public certificate claim (temporary, Eman, 28 Nov 2026).
 *
 * ONE shared link for every Batch 08 student (/certificates/claim):
 * they type the same first name, last name and email they used in the
 * request form. The name + email must match an APPROVED request — a
 * wrong name or email gets the same generic not_found as no request at
 * all (the lookup never confirms which part was wrong, and never
 * confirms an email is registered). The certificate itself is issued
 * at approve time, so a match returns its personal-link token and the
 * page redirects to /certificates/<token> (Download Your Certificate).
 * A still-pending request returns 'pending' so the student knows to
 * wait for approval.
 *
 * Fallback: students whose certificate was already issued the old way
 * (admin Issue form, no request) can claim it here too — the lookup
 * falls back to their certificates by email, matched on the account
 * name. The claim never issues a certificate itself; only the admin
 * approval does.
 *
 * Abuse: 10 claims / 15 min per IP + email (same shape as the
 * certificate lookup limiter).
 */
const claimSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  email: z.string().trim().toLowerCase().email(),
});

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = claimSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter your first name, last name and a valid email address' }, { status: 400 });
  }
  const { firstName, lastName, email } = parsed.data;
  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync(`cert-claim:${ip}:${email}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a few minutes.' }, { status: 429 });
  }
  const typedName = normalizeCertificateName(`${firstName} ${lastName}`);
  try {
    const requestRow = await getCertificateRequestByEmail(email);
    if (requestRow) {
      if (normalizeCertificateName(requestRow.studentName) !== typedName) {
        return NextResponse.json({ status: 'not_found' });
      }
      if (requestRow.status === 'pending') return NextResponse.json({ status: 'pending' });
      if (requestRow.status !== 'approved' || !requestRow.certificateId) {
        return NextResponse.json({ status: 'not_found' });
      }
      const certificate = await getCertificateById(requestRow.certificateId);
      if (!certificate || certificate.revokedAt) return NextResponse.json({ status: 'not_found' });
      return NextResponse.json({
        status: 'found',
        studentName: requestRow.studentName,
        verificationToken: certificate.verificationToken,
      });
    }
    // No request: fall back to certificates already issued the old way.
    const user = await getSafeUserByEmail(email);
    if (!user || normalizeCertificateName(user.name) !== typedName) {
      return NextResponse.json({ status: 'not_found' });
    }
    const certificates = await getCertificatesByStudent(user.id);
    const valid = certificates.filter((c) => !c.revokedAt);
    const match =
      valid.find((c) => c.courseId === CERTIFICATE_REQUEST_COURSE_ID && c.batch === CERTIFICATE_REQUEST_BATCH) ??
      valid[0];
    if (!match) return NextResponse.json({ status: 'not_found' });
    return NextResponse.json({
      status: 'found',
      studentName: user.name,
      verificationToken: match.verificationToken,
    });
  } catch (error) {
    console.error('Certificate claim failed:', error);
    return NextResponse.json({ error: 'Could not look up certificates. Please try again.' }, { status: 500 });
  }
}
