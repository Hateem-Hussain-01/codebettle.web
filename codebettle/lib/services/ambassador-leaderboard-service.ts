/**
 * Public ambassador leaderboard data (25 Dec 2026).
 *
 * Server-side only. Reads the existing ambassador, referral-stats
 * and credit-ledger repositories and hands the page display-only
 * rows through rankAmbassadors() (lib/ambassador-leaderboard.ts),
 * which is the privacy boundary: no email, user id, ambassador id
 * or group link ever leaves this service.
 *
 * Numbers, from the existing systems (nothing new is counted):
 * - paidReferrals = the 3-stage "payments" count: referred students
 *   with a paid enrollment (approved payment or paid enrollment).
 * - creditsEarned = lifetime "earn" ledger entries only. Holds and
 *   releases for redemptions do not lower a public rank, and the
 *   H4 rule (credits on paid enrollment, or free course completion)
 *   is already baked into what the ledger contains.
 *
 * Display name: the linked user account's name (and avatar) first,
 * else the application full name, else a generic label - NEVER the
 * email (the admin page falls back to email; the public page must
 * not).
 *
 * Fail-safe: any read failure returns [] so the public page renders
 * its empty state instead of a 500. The repository reads already
 * return empty when the referral tables are missing.
 */
import { getDb } from '@/lib/db/client';
import { getAmbassadorApplicationById } from '@/lib/db/ambassador-applications';
import { listAmbassadorCreditLedger } from '@/lib/db/ambassador-credits';
import { getReferralStatsForAmbassadors, listAmbassadors } from '@/lib/db/ambassadors';
import {
  rankAmbassadors,
  type AmbassadorLeaderboardInput,
  type PublicAmbassadorLeaderboardEntry,
} from '@/lib/ambassador-leaderboard';

export async function listPublicAmbassadorLeaderboard(): Promise<
  PublicAmbassadorLeaderboardEntry[]
> {
  try {
    const ambassadors = (await listAmbassadors()).filter((a) => a.status === 'active');
    if (ambassadors.length === 0) return [];

    const [statsById, ledger] = await Promise.all([
      getReferralStatsForAmbassadors(ambassadors.map((a) => a.id)),
      listAmbassadorCreditLedger(),
    ]);

    const creditsEarnedById = new Map<string, number>();
    for (const entry of ledger) {
      if (entry.kind !== 'earn') continue;
      creditsEarnedById.set(
        entry.ambassadorId,
        (creditsEarnedById.get(entry.ambassadorId) ?? 0) + entry.amount,
      );
    }

    // Linked user accounts: name + avatar ONLY (never email).
    const linkedUserIds = ambassadors
      .map((a) => a.userId)
      .filter((id): id is string => Boolean(id));
    const userById = new Map<string, { name: string; avatar?: string }>();
    if (linkedUserIds.length > 0) {
      const rows = await getDb()
        .orm.public.User.where((u) => u.id.in(linkedUserIds))
        .where((u) => u.deletedAt.isNull())
        .select('id', 'name', 'avatar')
        .all();
      for (const row of rows) {
        userById.set(row.id as string, {
          name: row.name as string,
          avatar: (row.avatar as string | null) ?? undefined,
        });
      }
    }

    const inputs: AmbassadorLeaderboardInput[] = [];
    for (const ambassador of ambassadors) {
      const user = ambassador.userId ? userById.get(ambassador.userId) : undefined;
      let name = user?.name;
      if (!name && ambassador.applicationId) {
        name = (await getAmbassadorApplicationById(ambassador.applicationId))?.fullName;
      }
      inputs.push({
        status: ambassador.status,
        name,
        avatarUrl: user?.avatar,
        referralCode: ambassador.referralCode,
        paidReferrals: statsById.get(ambassador.id)?.stats.payments ?? 0,
        creditsEarned: creditsEarnedById.get(ambassador.id) ?? 0,
      });
    }

    return rankAmbassadors(inputs);
  } catch (error) {
    console.error('Failed to load public ambassador leaderboard', error);
    return [];
  }
}
