/**
 * Writer role, article impressions and leaderboard winners, stored in
 * the existing AuditLog table (same pattern as visitors analytics,
 * PR #139) so no Prisma contract migration is needed and existing
 * users keep working untouched:
 * - writer grant:  action 'writer_role', entity 'User', entityId userId
 * - article view:  action 'article_view', entity 'BlogPost', entityId postId,
 *                  ip = hashed visitor ip, detail { day, slug }
 * - full read:     action 'article_full_read', same shape
 * - cycle winner:  action 'leaderboard_winner', entity 'LeaderboardCycle',
 *                  entityId cycle id, detail { postId, slug, title, authorName, views }
 * A view counts once per visitor per PKT day per article, so refresh
 * spam cannot inflate the board.
 */
import { getDb } from './client';
import { getPublishedPosts } from './blog';
import { hashVisitorIp } from './visitors';
import { cycleFor, pktDayKey, previousCycle, rankArticles, type RankedArticle } from '../writer';

export async function isWriter(userId: string): Promise<boolean> {
  try {
    const row = await getDb().orm.public.AuditLog.where({
      action: 'writer_role', entity: 'User', entityId: userId,
    }).first();
    if (row) return true;
    const post = await getDb().orm.public.BlogPost.where({ authorId: userId }).first();
    return post !== null;
  } catch { return false; }
}

export async function grantWriterRole(userId: string): Promise<void> {
  if (await isWriter(userId)) return;
  await getDb().orm.public.AuditLog.create({
    actorId: userId, action: 'writer_role', entity: 'User', entityId: userId,
    detail: JSON.stringify({ source: 'writer-portal' }), ip: null,
  });
}

async function recordDeduped(action: string, postId: string, slug: string, ip: string, userId: string | null, visitorKey?: string): Promise<boolean> {
  const day = pktDayKey(new Date());
  const ipHash = hashVisitorIp(ip);
  const rows = await getDb().orm.public.AuditLog.where({ action, entityId: postId }).all();
  const seen = rows.some((r) => {
    try {
      const d = JSON.parse(r.detail ?? '{}');
      if (d.day !== day) return false;
      if (userId && r.actorId === userId) return true;
      if (visitorKey && d.visitor === visitorKey) return true;
      return r.ip === ipHash;
    } catch { return false; }
  });
  if (seen) return false;
  await getDb().orm.public.AuditLog.create({
    actorId: userId, action, entity: 'BlogPost', entityId: postId,
    detail: JSON.stringify({ day, slug, visitor: visitorKey ?? null }), ip: ipHash,
  });
  return true;
}

export function recordArticleView(postId: string, slug: string, ip: string, userId: string | null, visitorKey?: string) {
  return recordDeduped('article_view', postId, slug, ip, userId, visitorKey);
}
export function recordArticleFullRead(postId: string, slug: string, ip: string, userId: string | null, visitorKey?: string) {
  return recordDeduped('article_full_read', postId, slug, ip, userId, visitorKey);
}

async function countsSince(action: string, since: Date): Promise<Map<string, number>> {
  const rows = await getDb().orm.public.AuditLog.where({ action })
    .where((a) => a.createdAt.gte(since)).all();
  const map = new Map<string, number>();
  for (const r of rows) if (r.entityId) map.set(r.entityId, (map.get(r.entityId) ?? 0) + 1);
  return map;
}

export async function articleStats(postIds: string[]): Promise<Map<string, { views: number; fullReads: number }>> {
  const [views, reads] = await Promise.all([
    countsSince('article_view', new Date(0)),
    countsSince('article_full_read', new Date(0)),
  ]);
  return new Map(postIds.map((id) => [id, { views: views.get(id) ?? 0, fullReads: reads.get(id) ?? 0 }]));
}

export interface WinnerRecord { cycleId: string; title: string; slug: string; authorName: string; views: number; }

export async function listWinners(): Promise<WinnerRecord[]> {
  const rows = await getDb().orm.public.AuditLog.where({ action: 'leaderboard_winner' })
    .orderBy((a) => a.createdAt.desc()).all();
  return rows.flatMap((r) => {
    try {
      const d = JSON.parse(r.detail ?? '{}');
      return [{ cycleId: r.entityId ?? '', title: d.title ?? '', slug: d.slug ?? '', authorName: d.authorName ?? '', views: d.views ?? 0 }];
    } catch { return []; }
  });
}

async function rankedForWindow(startsAt: Date, endsAt: Date): Promise<RankedArticle[]> {
  const posts = await getPublishedPosts();
  const [viewRows, readRows] = await Promise.all([
    getDb().orm.public.AuditLog.where({ action: 'article_view' })
      .where((a) => a.createdAt.gte(startsAt)).where((a) => a.createdAt.lt(endsAt)).all(),
    getDb().orm.public.AuditLog.where({ action: 'article_full_read' })
      .where((a) => a.createdAt.gte(startsAt)).where((a) => a.createdAt.lt(endsAt)).all(),
  ]);
  const count = (rows: typeof viewRows) => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.entityId) m.set(r.entityId, (m.get(r.entityId) ?? 0) + 1);
    return m;
  };
  const views = count(viewRows); const reads = count(readRows);
  return rankArticles(posts.map((p) => ({
    postId: p.id, slug: p.slug, title: p.title, authorName: p.authorName,
    authorId: p.authorId, thumbnail: p.thumbnail,
    views: views.get(p.id) ?? 0, fullReads: reads.get(p.id) ?? 0,
  })).filter((a) => a.views > 0));
}

/** Record the previous cycle winner once, automatically, on first read after it ends. */
async function ensurePreviousWinner(now: Date): Promise<void> {
  const prev = previousCycle(now);
  if (!prev) return;
  const existing = await getDb().orm.public.AuditLog.where({
    action: 'leaderboard_winner', entityId: prev.id,
  }).first();
  if (existing) return;
  const ranked = await rankedForWindow(prev.startsAt, prev.endsAt);
  const top = ranked[0];
  if (!top) return;
  await getDb().orm.public.AuditLog.create({
    actorId: top.authorId, action: 'leaderboard_winner', entity: 'LeaderboardCycle',
    entityId: prev.id, ip: null,
    detail: JSON.stringify({ postId: top.postId, slug: top.slug, title: top.title, authorName: top.authorName, views: top.views }),
  });
}

export async function getLeaderboard(now = new Date()) {
  const cycle = cycleFor(now);
  try { await ensurePreviousWinner(now); } catch { /* board must never break the blog page */ }
  const [ranked, winners] = await Promise.all([
    rankedForWindow(cycle.startsAt, cycle.endsAt),
    listWinners(),
  ]);
  return { cycle, ranked, winners };
}
