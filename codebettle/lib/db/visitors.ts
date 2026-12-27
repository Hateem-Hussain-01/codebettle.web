/**
 * Visitors analytics storage (28 Dec 2026).
 *
 * Page visits are stored in the existing AuditLog table instead of a
 * new table, so no Prisma contract migration is needed:
 * - action   = 'page_visit'
 * - entity   = 'PageVisit'
 * - entityId = the visited path
 * - actorId  = signed-in user id, or null for guests
 * - ip       = truncated SHA-256 hash of the visitor IP (never raw)
 * - detail   = JSON { path, referrerSource, referrerHost, device,
 *              city, country, userName, userRole }
 *
 * The admin Visitors page aggregates the last 30 days in memory from
 * a capped newest-first read (10,000 rows), the same .all() pattern
 * the audit log filters use.
 */
import { createHash } from 'node:crypto';
import { getDb } from './client';
import type { ReferrerSource, VisitorDevice } from '../visitors';

export const PAGE_VISIT_ACTION = 'page_visit';
export const PAGE_VISIT_ENTITY = 'PageVisit';

/**
 * Hash a visitor IP for unique-visitor counting. Salted with
 * VISITOR_HASH_SALT when set, otherwise a static app salt, and
 * truncated so the stored value cannot be reversed into an IP by
 * brute force over the IPv4 space without the salt.
 */
export function hashVisitorIp(ip: string): string {
  const salt = process.env.VISITOR_HASH_SALT || 'codebettle-visitors-v1';
  return createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 32);
}

export interface RecordVisitInput {
  path: string;
  referrerSource: ReferrerSource;
  referrerHost: string | null;
  device: VisitorDevice;
  city: string | null;
  country: string | null;
  /** Raw IP from getClientIp - hashed here, never stored as-is. */
  ip: string;
  userId: string | null;
  userName: string | null;
  userRole: string | null;
}

export async function recordPageVisit(input: RecordVisitInput): Promise<void> {
  const detail = JSON.stringify({
    path: input.path,
    referrerSource: input.referrerSource,
    referrerHost: input.referrerHost,
    device: input.device,
    city: input.city,
    country: input.country,
    userName: input.userName,
    userRole: input.userRole,
  });
  await getDb().orm.public.AuditLog.create({
    actorId: input.userId,
    action: PAGE_VISIT_ACTION,
    entity: PAGE_VISIT_ENTITY,
    entityId: input.path,
    detail,
    ip: hashVisitorIp(input.ip),
  });
}

export interface PageVisit {
  id: string;
  path: string;
  referrerSource: string;
  referrerHost: string | null;
  device: string;
  city: string | null;
  country: string | null;
  userName: string | null;
  userRole: string | null;
  /** Truncated IP hash, for unique-visitor counting only. */
  ipHash: string | null;
  createdAt: Date;
}

function parseVisitDetail(detail: string | null): Record<string, unknown> {
  if (!detail) return {};
  try {
    const parsed: unknown = JSON.parse(detail);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // A malformed detail row still counts as a visit; fields fall back.
  }
  return {};
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

/** Newest-first page visits since `since`, capped at `limit` rows. */
export async function listPageVisitsSince(
  since: Date,
  limit = 10000,
): Promise<PageVisit[]> {
  const rows = await getDb()
    .orm.public.AuditLog.where({ action: PAGE_VISIT_ACTION })
    .where((a) => a.createdAt.gte(since))
    .orderBy((a) => a.createdAt.desc())
    .limit(limit)
    .all();
  return rows.map((row) => {
    const detail = parseVisitDetail(row.detail);
    return {
      id: row.id,
      path: asString(detail.path) ?? row.entityId ?? '/',
      referrerSource: asString(detail.referrerSource) ?? 'Direct',
      referrerHost: asString(detail.referrerHost),
      device: asString(detail.device) ?? 'Desktop',
      city: asString(detail.city),
      country: asString(detail.country),
      userName: asString(detail.userName),
      userRole: asString(detail.userRole),
      ipHash: row.ip ?? null,
      createdAt: row.createdAt,
    };
  });
}

export interface VisitorStats {
  today: number;
  last7Days: number;
  last30Days: number;
  uniqueVisitors30Days: number;
  topPages: Array<{ label: string; count: number }>;
  sources: Array<{ label: string; count: number }>;
  devices: Array<{ label: string; count: number }>;
  locations: Array<{ label: string; count: number }>;
  recent: PageVisit[];
  /** True when the 10,000-row cap was hit (counts are a floor). */
  capped: boolean;
}

function topCounts(
  visits: PageVisit[],
  key: (visit: PageVisit) => string,
  limit = 10,
): Array<{ label: string; count: number }> {
  const counts = new Map<string, number>();
  for (const visit of visits) {
    const label = key(visit);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit);
}

/**
 * Aggregate stats for the admin Visitors page. "Today" is the
 * Pakistan (Asia/Karachi) calendar day, matching how the team reads
 * the numbers. Pure over the given rows so it stays easy to reason
 * about; the page passes the last-30-days read.
 */
export function summariseVisits(visits: PageVisit[], now = new Date()): VisitorStats {
  const dayMs = 24 * 60 * 60 * 1000;
  // Start of today in Asia/Karachi (UTC+5, no DST).
  const pktNow = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const pktMidnightUtc =
    Date.UTC(pktNow.getUTCFullYear(), pktNow.getUTCMonth(), pktNow.getUTCDate()) -
    5 * 60 * 60 * 1000;
  const since7 = now.getTime() - 7 * dayMs;
  const since30 = now.getTime() - 30 * dayMs;

  let today = 0;
  let last7Days = 0;
  let last30Days = 0;
  const unique = new Set<string>();
  for (const visit of visits) {
    const t = visit.createdAt.getTime();
    if (t >= pktMidnightUtc) today += 1;
    if (t >= since7) last7Days += 1;
    if (t >= since30) {
      last30Days += 1;
      if (visit.ipHash) unique.add(visit.ipHash);
    }
  }

  return {
    today,
    last7Days,
    last30Days,
    uniqueVisitors30Days: unique.size,
    topPages: topCounts(visits, (v) => v.path),
    sources: topCounts(visits, (v) =>
      v.referrerSource === 'Other' && v.referrerHost
        ? `Other (${v.referrerHost})`
        : v.referrerSource,
    ),
    devices: topCounts(visits, (v) => v.device),
    locations: topCounts(visits, (v) => {
      if (v.city && v.country) return `${v.city}, ${v.country}`;
      return v.city ?? v.country ?? 'Unknown';
    }),
    recent: visits.slice(0, 50),
    capped: visits.length >= 10000,
  };
}
