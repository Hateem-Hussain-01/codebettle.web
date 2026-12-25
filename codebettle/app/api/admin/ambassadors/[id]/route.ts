import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { invalidBody, readJson, requireAdminArea } from '@/lib/api-helpers';
import {
  deleteAmbassadorApplication,
  getAmbassadorApplicationById,
  updateAmbassadorApplicationStatus,
} from '@/lib/db/ambassador-applications';
import {
  ensureAmbassadorForApplication,
  getAmbassadorByApplicationId,
  getAmbassadorByEmail,
  validateReferralCodeForAssignment,
} from '@/lib/db/ambassadors';
import { logAudit } from '@/lib/db/audit';
import { ensureAmbassadorCoupon } from '@/lib/db/ambassador-credits';

/** PATCH /api/admin/ambassadors/[id] - approve/reject an application (admin only). Body: { status: 'pending' | 'approved' | 'rejected', referralCode?: string } - the admin assigns the code at approve time (Hateem, 25 Dec 2026: the code is always admin-assigned, never random). Approving a NEW ambassador without a code is a 400; re-approving someone who already has an ambassador row needs no code. */
const patchSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']),
  referralCode: z.string().optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminArea('ambassadors');
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const body = await readJson(request);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return invalidBody('status is required');
  // The admin assigns every ambassador code (Hateem, 25 Dec 2026).
  // Approving someone who does not have an ambassador row yet
  // REQUIRES the admin-typed code - no random code is generated on
  // this path any more. The code is validated BEFORE the application
  // status changes, so a missing/bad code is a 400 with the
  // application untouched.
  if (parsed.data.status === 'approved') {
    const application = await getAmbassadorApplicationById(id);
    if (!application) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    const existing =
      (await getAmbassadorByApplicationId(id)) ?? (await getAmbassadorByEmail(application.email));
    if (!existing && !parsed.data.referralCode?.trim()) {
      return NextResponse.json(
        { error: 'Assign a referral code for this ambassador before approving.' },
        { status: 400 },
      );
    }
    if (parsed.data.referralCode?.trim() && !existing) {
      const problem = await validateReferralCodeForAssignment(parsed.data.referralCode);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }
  }
  const updated = await updateAmbassadorApplicationStatus(id, parsed.data.status);
  if (!updated) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
  // Approving creates the ambassador with the admin-assigned code
  // immediately and ensures the code's Rs 200 coupon. Best-effort -
  // if the referral tables are not set up yet (migration not run),
  // the approval still succeeds and the admin assigns the code from
  // Referral Codes once the tables exist.
  if (parsed.data.status === 'approved') {
    try {
      const ambassador = await ensureAmbassadorForApplication(updated, parsed.data.referralCode);
      await ensureAmbassadorCoupon(ambassador.referralCode);
      await logAudit({
        actorId: auth.session.id,
        action: 'ambassador.approve',
        entity: 'ambassador',
        entityId: ambassador.id,
        detail: ambassador.referralCode,
      });
    } catch (e) {
      console.error('Failed to create ambassador record on approve', e);
    }
  }
  return NextResponse.json({ application: updated });
}

/** DELETE /api/admin/ambassadors/[id] - delete an application (admin only). */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminArea('ambassadors');
  if ('error' in auth) return auth.error;
  const { id } = await params;
  const removed = await deleteAmbassadorApplication(id);
  if (!removed) return NextResponse.json({ error: 'Application not found' }, { status: 404 });
  return NextResponse.json({ success: true });
}
