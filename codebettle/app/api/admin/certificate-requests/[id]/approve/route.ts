import { NextRequest, NextResponse } from 'next/server';
import { requireAdminArea } from '@/lib/api-helpers';
import { approveCertificateRequest } from '@/lib/db/certificate-requests';
import { onCertificateIssued } from '@/lib/services/notification-service';
import { logAudit } from '@/lib/db/audit';

/**
 * POST /api/admin/certificate-requests/[id]/approve — approve a request AND issue the certificate (admin only).
 *
 * The approval IS the issue: the certificate is created through the
 * same service as the admin Issue form (auto number CB-<year>-<seq>,
 * same enrollment gates: completed + paid/free, one certificate per
 * enrollment). The student then claims it at the shared link
 * /certificates/claim with the same name + email. A gate failure
 * (no account / no enrollment / not completed / payment not verified)
 * leaves the request pending with the reason in the error — the
 * certificate is never half-issued.
 */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminArea('certificates');
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const approved = await approveCertificateRequest(id, auth.session.id);
  if ('error' in approved) {
    const status =
      approved.error === 'Certificate request not found'
        ? 404
        : approved.error === 'This request has already been decided'
          ? 400
          : approved.error === 'No student account found for this email' ||
              approved.error === 'No enrollment found for this student in this course' ||
              approved.error === 'Course is not completed yet' ||
              approved.error === 'Payment has not been verified for this enrollment' ||
              approved.error === 'A certificate already exists for this enrollment'
            ? 400
            : 500;
    return NextResponse.json({ error: approved.error }, { status });
  }
  await logAudit({
    actorId: auth.session.id,
    action: 'certificate.request.approve',
    entity: 'certificate-request',
    entityId: approved.request.id,
    detail: approved.certificate.certificateNumber,
  });
  // Notify the student (Phase 4 hook — best-effort, never throws).
  await onCertificateIssued(approved.certificate);
  return NextResponse.json({ request: approved.request, certificate: approved.certificate });
}
