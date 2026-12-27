/**
 * Writer portal + 15-day article leaderboard (Hateem, 28 Dec 2026).
 * Pure helpers, no Next.js imports, unit-testable.
 * Prize is a surprise: copy says so, never an amount.
 */
export const LEADERBOARD_CYCLE_DAYS = 15;
export const LEADERBOARD_ANCHOR = Date.UTC(2026, 11, 28); // 28 Dec 2026 UTC
export const SURPRISE_PRIZE_TEXT = 'Surprise Prize by CodeBettle';

export interface LeaderboardCycle {
  index: number;
  id: string;
  startsAt: Date;
  endsAt: Date;
}

export function cycleFor(date: Date): LeaderboardCycle {
  const ms = LEADERBOARD_CYCLE_DAYS * 24 * 60 * 60 * 1000;
  const index = Math.max(0, Math.floor((date.getTime() - LEADERBOARD_ANCHOR) / ms));
  const startsAt = new Date(LEADERBOARD_ANCHOR + index * ms);
  return { index, id: `cycle-${index}`, startsAt, endsAt: new Date(startsAt.getTime() + ms) };
}

export function previousCycle(date: Date): LeaderboardCycle | null {
  const current = cycleFor(date);
  if (current.index === 0) return null;
  return cycleFor(new Date(current.startsAt.getTime() - 1));
}

/** PKT calendar day key for unique-visitor-per-day dedupe. */
export function pktDayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(date);
}

export interface RankedArticle {
  postId: string;
  slug: string;
  title: string;
  authorName: string;
  authorId: string;
  thumbnail: string;
  views: number;
  fullReads: number;
}

export function rankArticles(articles: RankedArticle[]): RankedArticle[] {
  return [...articles].sort(
    (a, b) => b.views - a.views || b.fullReads - a.fullReads || a.title.localeCompare(b.title),
  );
}

export function countdownParts(endsAt: Date, now: Date) {
  const diff = Math.max(0, endsAt.getTime() - now.getTime());
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
  };
}
