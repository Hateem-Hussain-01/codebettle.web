import { BadgeCheck, Download } from 'lucide-react';
import Card from '@/components/ui/Card';
import { formatDate } from '@/lib/utils';

/**
 * The valid-state card of the personal certificate link page
 * (/certificates/<token>). Presentational only — the page resolves the
 * token to the issued certificate and passes the stored facts in.
 * Kept separate so the card can be visually probed with mock data
 * (local dev has no database); the name shown is always the stored
 * student name, never anything typed in.
 */
export default function PersonalCertificateCard({
  studentName,
  courseTitle,
  certificateNumber,
  batch,
  issuedAt,
  downloadUrl,
}: {
  studentName: string;
  courseTitle: string;
  certificateNumber: string;
  batch?: string | null;
  issuedAt: string;
  downloadUrl: string;
}) {
  return (
    <Card className="border-primary/30">
      <div className="flex items-center gap-2 mb-5">
        <span className="animate-seal-pop inline-flex">
          <BadgeCheck className="w-6 h-6 text-green-400" />
        </span>
        <h2 className="text-foreground font-bold">Your certificate is ready</h2>
      </div>
      <dl className="space-y-3 text-sm">
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Awarded to</dt>
          <dd className="text-foreground font-medium text-right">{studentName}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Course</dt>
          <dd className="text-foreground font-medium text-right">{courseTitle}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Certificate no.</dt>
          <dd className="text-foreground font-medium text-right">{certificateNumber}</dd>
        </div>
        {batch && (
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Batch</dt>
            <dd className="text-foreground font-medium text-right">{batch}</dd>
          </div>
        )}
        <div className="flex justify-between gap-4">
          <dt className="text-muted">Issued</dt>
          <dd className="text-foreground font-medium text-right">{formatDate(issuedAt)}</dd>
        </div>
      </dl>
      <div className="mt-6">
        {/* Plain anchor, not Button-in-Link: Button renders a
            <button>, which is invalid inside an <a>, and this href
            IS the download (the route sets Content-Disposition:
            attachment). Classes mirror Button primary/md. */}
        <a
          href={downloadUrl}
          className="inline-flex w-full items-center justify-center gap-2 font-semibold rounded-lg transition-all duration-200 bg-primary text-ink hover:bg-primary-dark active:scale-95 glow-sm text-sm px-4 py-2 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          Download your certificate
        </a>
      </div>
      <p className="text-muted text-xs mt-4 text-center">
        This link is personal to you. Sharing it only shares your certificate, with your name on it.
      </p>
    </Card>
  );
}
