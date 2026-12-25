import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { assertNotViewAs, invalidBody, readJson, requireRoles } from '@/lib/api-helpers';
import {
  attributeSignupToAmbassador,
  getReferralAttributionForUser,
  resolveReferralForSignup,
} from '@/lib/db/ambassadors';
import {
  attributeSignupToTeamMember,
  getTeamReferralAttributionByUserId,
  resolveTeamReferralForSignup,
} from '@/lib/db/team-credits';
import { logAudit } from '@/lib/db/audit';
import { normalizeReferralCode } from '@/lib/referral';
import { REFERRAL_POPUP_COOKIE } from '@/lib/referral-popup';

/**
 * POST /api/student/referral-code - the post-signup referral popup
 * (Hateem, 25 Dec 2026). Tracking is by referral CODE only, never
 * by link. A student who signed up without a code gets one small
 * popup on their first landing in the student portal; this route is
 * its two actions:
 *
 * - { code } - apply the typed code to the signed-in student's own
 *   account, with exactly the register-form rules (ambassador code
 *   first, then team code; exists / active / not self-referral;
 *   one attribution per user, ever). An invalid code is a gentle
 *   400 and blocks nothing - the student can retry or close the
 *   popup. A student who already has a referrer gets
 *   { alreadyApplied: true } and nothing changes.
 * - { dismiss: true } - the cross (X) button or the 5-second
 *   auto-dismiss: just clears the popup cookie so it never shows
 *   again for this account.
 *
 * The student is resolved from the session only - no user id is
 * accepted from the client, so nobody can attribute someone else.
 * View-as sessions are view-only and refused.
 */
const bodySchema = z.object({
  code: z.string().max(32).optional(),
  dismiss: z.boolean().optional(),
});

function clearPopupCookie(response: NextResponse): NextResponse {
  response.cookies.delete({ name: REFERRAL_POPUP_COOKIE, path: '/' });
  return response;
}

export async function POST(request: NextRequest) {
  const auth = await requireRoles(['student']);
  if ('error' in auth) return auth.error;
  const viewOnly = assertNotViewAs(auth.session);
  if (viewOnly) return viewOnly;
  const body = await readJson(request);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return invalidBody('a referral code is required');

  if (parsed.data.dismiss) {
    return clearPopupCookie(NextResponse.json({ dismissed: true }));
  }

  const rawCode = parsed.data.code?.trim() ? normalizeReferralCode(parsed.data.code) : '';
  if (!rawCode) return invalidBody('a referral code is required');

  const { id: userId, email } = auth.session;

  // One user, one referrer: a code applied at signup (or by an
  // earlier popup) is final. Report it calmly and retire the popup.
  const [ambassadorAttribution, teamAttribution] = await Promise.all([
    getReferralAttributionForUser(userId),
    getTeamReferralAttributionByUserId(userId),
  ]);
  if (ambassadorAttribution || teamAttribution) {
    return clearPopupCookie(NextResponse.json({ alreadyApplied: true }));
  }

  // Same resolution order as the register form: ambassador first,
  // then team. Self-referral resolves to null in both.
  const ambassadorId = await resolveReferralForSignup(rawCode, email);
  const teamAccessId = ambassadorId ? null : await resolveTeamReferralForSignup(rawCode, email);
  if (!ambassadorId && !teamAccessId) {
    return NextResponse.json(
      { error: 'This referral code is not valid. Check the code and try again, or close this popup.' },
      { status: 400 },
    );
  }

  const applied = ambassadorId
    ? await attributeSignupToAmbassador(ambassadorId, userId)
    : await attributeSignupToTeamMember(teamAccessId!, userId);
  if (!applied) {
    // Lost a race with a concurrent apply, or the referrer was
    // deactivated between resolve and write. Either way the popup
    // has done its job - retire it without an error.
    return clearPopupCookie(NextResponse.json({ alreadyApplied: true }));
  }

  await logAudit({
    actorId: userId,
    action: 'referral.popup.apply',
    entity: ambassadorId ? 'ambassador' : 'team_access',
    entityId: ambassadorId ?? teamAccessId ?? undefined,
    detail: rawCode,
  });
  return clearPopupCookie(NextResponse.json({ applied: true }));
}
