import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimitAsync, getClientIp } from '@/lib/rate-limit';
import { getCertificatesByStudent } from '@/lib/db/certificates';
import { getCourseCertificateInfo } from '@/lib/db/courses';
import { getSafeUserByEmail } from '@/lib/db/users';
import { getAppBaseUrl, sendNotificationEmail } from '@/lib/email/resend';

/**
 * POST /api/certificates/lookup - public certificate lookup by email.
 *
 * Temporary pre-launch form (Eman, 28 Nov 2026): Batch 08 students get
 * their certificates by entering the email they enrolled with - no
 * login, no password. The page at /certificates posts here.
 *
 * Audit H3 (25 Dec 2026): this endpoint used to return the student's
 * name, certificates AND each verificationToken to anyone who typed
 * the email - and the token is the download capability, so knowing
 * an email was enough to download that student's PDF (revoked ones
 * included). Now the response is ALWAYS the same generic
 * `{ status: 'ok' }` for a valid email, whether or not certificates
 * exist, and the personal download link is emailed to the mailbox
 * itself - only whoever controls the inbox ever sees a token.
 * Revoked certificates are never emailed.
 *
 * Abuse: 10 lookups / 15 min per IP + email (same shape as the login /
 * reset limiters), which also caps link-email spam to one inbox.
 */
const lookupSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const parsed = lookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Enter a valid email address' }, { status: 400 });
  }
  const email = parsed.data.email;
  const ip = getClientIp(request);
  const limit = await checkRateLimitAsync(`cert-lookup:${ip}:${email}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many attempts. Try again in a few minutes.' }, { status: 429 });
  }
  try {
    const user = await getSafeUserByEmail(email);
    if (user) {
      const certificates = (await getCertificatesByStudent(user.id)).filter(
        (certificate) => !certificate.revokedAt,
      );
      if (certificates.length > 0) {
        const baseUrl = getAppBaseUrl(request.nextUrl.origin);
        const lines = await Promise.all(
          certificates.map(async (certificate) => {
            const course = await getCourseCertificateInfo(certificate.courseId).catch(() => null);
            const courseTitle = course?.title ?? 'CodeBettle course';
            return `${courseTitle} (${certificate.certificateNumber}): ${baseUrl}/certificates/${certificate.verificationToken}`;
          }),
        );
        // Best-effort: the generic response below must not depend on
        // the email succeeding, or it would leak existence again.
        await sendNotificationEmail(
          email,
          'Your CodeBettle certificate download link',
          [
            `Assalam o Alaikum ${user.name},`,
            '',
            'Here is your personal certificate download link:',
            ...lines,
            '',
            'This link is personal to you - please do not share it.',
          ].join('\n'),
        ).catch((error) => {
          console.error('Certificate link email failed:', error);
        });
      }
    }
  } catch (error) {
    // Still answer generically: a 500 here would distinguish
    // "email exists, something broke" from "email unknown".
    console.error('Certificate lookup failed:', error);
  }
  return NextResponse.json({ status: 'ok' });
}
