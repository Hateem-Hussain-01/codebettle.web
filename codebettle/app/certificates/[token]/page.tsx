import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FadeIn from '@/components/ui/FadeIn';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import { Award, ShieldAlert, XCircle } from 'lucide-react';
import { getCertificateByToken } from '@/lib/db/certificates';
import { getCourseCertificateInfo } from '@/lib/db/courses';
import { getUserById } from '@/lib/db/users';
import { formatDate } from '@/lib/utils';
import PersonalCertificateCard from '@/components/certificates/PersonalCertificateCard';

/**
 * Personal certificate link (temporary, Eman, 28 Nov 2026).
 * /certificates/<verificationToken> - one link per student, sent to
 * them directly. No login, no dashboard, no form: the page shows the
 * certificate with the name STORED in the database and a Download
 * button that hits the existing ?token= download route.
 *
 * The name NEVER comes from user input - that is the whole point.
 * Forwarding the link only forwards that student's certificate, with
 * that student's name on it; nobody can change the name, and the
 * token is a random 32-hex secret that cannot be guessed. A revoked
 * certificate shows as revoked with no download (the verify page is
 * the source of truth for validity, same as everywhere else).
 *
 * The page is noindex: token URLs must never be indexed.
 * `await connection()` opts out of build-time prerendering (public
 * page, token only known at request time).
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function PersonalCertificatePage({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  // The temporary Batch 08 request/claim pages were removed
  // (25 Dec 2026). Their old URLs land on this dynamic segment, so
  // answer a real 404 instead of the invalid-link card. Real tokens
  // are 32 hex chars, never these words, so no issued personal link
  // is affected.
  if (token === 'request' || token === 'claim') notFound();
  const certificate = await getCertificateByToken(token);
  const student = certificate ? await getUserById(certificate.studentId) : null;
  const course = certificate ? await getCourseCertificateInfo(certificate.courseId) : null;
  const revoked = Boolean(certificate?.revokedAt);
  const downloadUrl = certificate
    ? `/api/certificates/${certificate.id}/download?token=${certificate.verificationToken}`
    : null;

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-background pt-16">
        <div className="max-w-xl mx-auto px-4 sm:px-6 py-16">
          <FadeIn className="text-center mb-8">
            <Award className="w-12 h-12 text-primary-text mx-auto mb-3" />
            <h1 className="text-3xl font-black text-foreground">Your Certificate</h1>
            <p className="text-muted mt-2 text-sm">Download your CodeBettle certificate - no login needed.</p>
          </FadeIn>

          <FadeIn delay={0.08}>
          {certificate && !revoked ? (
            <PersonalCertificateCard
              studentName={student?.name ?? 'Unknown student'}
              courseTitle={course?.title ?? 'Unknown course'}
              certificateNumber={certificate.certificateNumber}
              batch={certificate.batch}
              issuedAt={certificate.issuedAt}
              downloadUrl={downloadUrl ?? '#'}
            />
          ) : certificate && revoked ? (
            <Card className="border-amber-500/40">
              <div className="flex items-center gap-2 mb-3">
                <ShieldAlert className="w-6 h-6 text-amber-400" />
                <h2 className="text-foreground font-bold">This certificate has been revoked</h2>
              </div>
              <p className="text-muted text-sm">
                Certificate {certificate.certificateNumber} was revoked by
                CodeBettle{certificate.revokedAt ? ` on ${formatDate(certificate.revokedAt)}` : ''} and
                is no longer valid. If you believe this is a mistake, contact
                CodeBettle with the certificate number above.
              </p>
              <div className="mt-5">
                <Link href="/certificates">
                  <Button>Go to the certificate form</Button>
                </Link>
              </div>
            </Card>
          ) : (
            <Card className="border-red-500/30">
              <div className="flex items-center gap-2 mb-3">
                <XCircle className="w-6 h-6 text-red-400" />
                <h2 className="text-foreground font-bold">Certificate link isn&apos;t valid</h2>
              </div>
              <p className="text-muted text-sm">
                No certificate matches this link. Check the link you were
                given - or ask CodeBettle for a fresh one.
              </p>
              <div className="mt-5">
                <Link href="/certificates">
                  <Button>Go to the certificate form</Button>
                </Link>
              </div>
            </Card>
          )}
          </FadeIn>
        </div>
      </main>
      <Footer />
    </>
  );
}
