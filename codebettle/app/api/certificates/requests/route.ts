import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import { createCertificateRequest, isMissingCertificateRequestTableError } from '@/lib/db/certificate-requests';

/**
 * POST /api/certificates/requests — public certificate request (temporary, Eman, 28 Nov 2026).
 *
 * Batch 08 students submit their first name, last name and the email
 * they enrolled with. The request goes into the admin's approval queue
 * (Admin -> Certificates); nothing is issued here. The course + batch
 * are fixed server-side (Python Crash Course, BATCH-8) — the client
 * cannot choose them. One pending/approved request per email: a second
 * submit for the same email returns already_submitted instead of a
 * duplicate row (a rejected request may be re-submitted).
 *
 * Abuse: 10 requests / 15 min per IP + email (same shape as the
 * certificate lookup limiter).
 */
const requestSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(100),
  lastName: z.string().trim().min(1, 'Last name is required').max(100),
  email: z.string().trim().toLowerCase().email(),
});

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter your first name, last name and a valid email address' }, { status: 400 });
  }
  const { firstName, lastName, email } = parsed.data;
  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync(`cert-request:${ip}:${email}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a few minutes.' }, { status: 429 });
  }
  try {
    const created = await createCertificateRequest({
      studentName: `${firstName} ${lastName}`,
      email,
    });
    if ('error' in created) {
      return NextResponse.json({ status: 'already_submitted' });
    }
    return NextResponse.json({ status: 'submitted' }, { status: 201 });
  } catch (error) {
    console.error('Certificate request failed:', error);
    // The migration-missing message is admin-facing; students just see
    // a generic failure (the admin list shows the migration state).
    if (isMissingCertificateRequestTableError(error)) {
      return NextResponse.json({ error: 'Could not submit. Please try again.' }, { status: 500 });
    }
    return NextResponse.json({ error: 'Could not submit. Please try again.' }, { status: 500 });
  }
}
