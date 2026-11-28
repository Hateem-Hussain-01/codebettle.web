import { NextRequest, NextResponse } from 'next/server';
import { requireAdminArea } from '@/lib/api-helpers';
import { rejectCertificateRequest } from '@/lib/db/certificate-requests';
import { logAudit } from '@/lib/db/audit';

/**
 * POST /api/admin/certificate-requests/[id]/reject — reject a request (admin only).
 * The student may submit a fresh request afterwards.
 */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminArea('certificates');
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const rejected = await rejectCertificateRequest(id, auth.session.id);
  if ('error' in rejected) {
    const status =
      rejected.error === 'Certificate request not found'
        ? 404
        : rejected.error === 'This request has already been decided'
          ? 400
          : 500;
    return NextResponse.json({ error: rejected.error }, { status });
  }
  await logAudit({
    actorId: auth.session.id,
    action: 'certificate.request.reject',
    entity: 'certificate-request',
    entityId: rejected.request.id,
    detail: rejected.request.studentName,
  });
  return NextResponse.json({ request: rejected.request });
}
