/**
 * Public ambassador leaderboard ranking (25 Dec 2026).
 *
 * Pure ranking + safe serializer for the public /ambassadors page.
 * Ranking: paid referrals first (referred students with a paid
 * enrollment - the existing 3-stage "payments" count), then credits
 * earned as the tiebreak, then name A to Z so equal rows have a
 * stable, explainable order. Only ACTIVE ambassadors are ranked.
 *
 * The serializer is the privacy boundary: it copies ONLY the display
 * fields below into a fresh object. Emails, user ids, ambassador ids
 * and group links can never ride along, even if a caller passes a
 * wider row in.
 */

export interface AmbassadorLeaderboardInput {
  status: string;
  /** Display name; blank or missing falls back to a generic label. */
  name?: string | null;
  avatarUrl?: string | null;
  referralCode: string;
  /** Referred students with a paid enrollment. */
  paidReferrals: number;
  /** Lifetime credits earned (earn entries only, not balance). */
  creditsEarned: number;
}

export interface PublicAmbassadorLeaderboardEntry {
  rank: number;
  name: string;
  avatarUrl?: string;
  referralCode: string;
  paidReferrals: number;
  creditsEarned: number;
}

export const AMBASSADOR_LEADERBOARD_FALLBACK_NAME = 'CodeBettle Ambassador';

function cleanCount(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function cleanAvatarUrl(value: string | null | undefined): string | undefined {
  const url = value?.trim();
  if (!url) return undefined;
  // Only web URLs or site-relative paths are rendered as an avatar;
  // anything else (data URLs, javascript:, bare text) is dropped and
  // the page shows the name initial instead.
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/')) {
    return url;
  }
  return undefined;
}

/**
 * Rank active ambassadors for the public leaderboard. Returns fresh
 * display-only objects (see the privacy note above), rank starting
 * at 1. An empty input (or no active ambassadors) returns [] - the
 * page renders its intentional empty state for that.
 */
export function rankAmbassadors(
  inputs: AmbassadorLeaderboardInput[],
): PublicAmbassadorLeaderboardEntry[] {
  return inputs
    .filter((input) => input.status === 'active')
    .map((input) => ({
      name: input.name?.trim() ? input.name.trim() : AMBASSADOR_LEADERBOARD_FALLBACK_NAME,
      avatarUrl: cleanAvatarUrl(input.avatarUrl),
      referralCode: input.referralCode.trim().toUpperCase(),
      paidReferrals: cleanCount(input.paidReferrals),
      creditsEarned: cleanCount(input.creditsEarned),
    }))
    .sort(
      (a, b) =>
        b.paidReferrals - a.paidReferrals ||
        b.creditsEarned - a.creditsEarned ||
        a.name.localeCompare(b.name) ||
        a.referralCode.localeCompare(b.referralCode),
    )
    .map((entry, index) => ({ rank: index + 1, ...entry }));
}

/** True when nobody has scored yet - the page shows its "race is just getting started" state. */
export function isLeaderboardZeroState(entries: PublicAmbassadorLeaderboardEntry[]): boolean {
  return entries.every((entry) => entry.paidReferrals === 0 && entry.creditsEarned === 0);
}
