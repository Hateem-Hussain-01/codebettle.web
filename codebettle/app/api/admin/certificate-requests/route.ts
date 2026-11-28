import { NextRequest, NextResponse } from 'next/server';
import { requireAdminArea } from '@/lib/api-helpers';
import { isCertificateRequestTableReady, listCertificateRequests } from '@/lib/db/certificate-requests';

/**
 * GET /api/admin/certificate-requests — paginated certificate requests (admin only).
 * Query params: status (pending | approved | rejected), page, limit.
 * tableReady is false until migration 20261128T1922 runs — the admin
 * page shows the "run the migration" state instead of an empty list.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminArea('certificates');
  if ('error' in auth) return auth.error;
  const params = request.nextUrl.searchParams;
  const status = params.get('status');
  const tableReady = await isCertificateRequestTableReady();
  const page = await listCertificateRequests({
    status: status === 'pending' || status === 'approved' || status === 'rejected' ? status : undefined,
    page: params.get('page') ?? undefined,
    limit: params.get('limit') ?? undefined,
  });
  return NextResponse.json({
    requests: page.items,
    page: page.page,
    totalPages: page.totalPages,
    total: page.total,
    tableReady,
  });
}
