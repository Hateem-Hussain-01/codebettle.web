import { connection } from 'next/server';
import Card from '@/components/ui/Card';
import { listPageVisitsSince, summariseVisits, type PageVisit } from '@/lib/db/visitors';

/**
 * Admin Visitors - website traffic analytics (28 Dec 2026).
 *
 * Server component: the admin layout guards this area (the
 * 'visitors' area in lib/admin-access.ts), so no extra check is
 * needed here, same as the reports page. Reads the last 30 days of
 * page_visit rows from the AuditLog (capped at 10,000) and
 * aggregates in memory.
 *
 * City/country only appear when the edge sends geo headers
 * (x-vercel-ip-city, cf-ipcountry, ...). Behind plain Caddy on
 * Oracle those headers are absent, so location shows Unknown until
 * a geo-capable proxy is in front.
 */

function formatPkt(date: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function locationLabel(visit: PageVisit): string {
  if (visit.city && visit.country) return `${visit.city}, ${visit.country}`;
  return visit.city ?? visit.country ?? 'Unknown';
}

function CountList({
  title,
  rows,
  emptyText,
}: {
  title: string;
  rows: Array<{ label: string; count: number }>;
  emptyText: string;
}) {
  const max = rows[0]?.count ?? 0;
  return (
    <Card>
      <h2 className="text-base font-bold text-foreground mb-3">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-muted text-sm">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((row) => (
            <li key={row.label}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-foreground truncate">{row.label}</span>
                <span className="text-primary-text font-semibold shrink-0">{row.count}</span>
              </div>
              <div className="h-1.5 rounded-full bg-dark-border mt-1 overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: max > 0 ? `${Math.max(4, (row.count / max) * 100)}%` : '0%' }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default async function AdminVisitorsPage() {
  await connection();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  let visits: PageVisit[] = [];
  let loadError = false;
  try {
    visits = await listPageVisitsSince(since, 10000);
  } catch {
    loadError = true;
  }
  const stats = summariseVisits(visits);

  const cards = [
    { label: 'Visitors today', value: stats.today },
    { label: 'Last 7 days', value: stats.last7Days },
    { label: 'Last 30 days', value: stats.last30Days },
    { label: 'Unique visitors (30 days)', value: stats.uniqueVisitors30Days },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-black text-foreground">Visitors</h1>
        <p className="text-muted text-sm mt-1">
          Who is visiting the website, which pages they open, and where they come from.
          Admin browsing and bots are not counted.
        </p>
      </div>

      {loadError ? (
        <Card>
          <p className="text-foreground font-semibold">Visitor data could not be loaded.</p>
          <p className="text-muted text-sm mt-1">
            Please refresh the page in a moment. If it keeps failing, the database may be unreachable.
          </p>
        </Card>
      ) : visits.length === 0 ? (
        <Card>
          <p className="text-foreground font-semibold">No visits recorded yet.</p>
          <p className="text-muted text-sm mt-1">
            As soon as someone opens a public page on the website, the visit will appear here
            with its page, source, device and location when available.
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map((card) => (
              <Card key={card.label}>
                <p className="text-muted text-xs uppercase tracking-wide">{card.label}</p>
                <p className="text-3xl font-black text-primary-text mt-1">{card.value}</p>
              </Card>
            ))}
          </div>
          {stats.capped && (
            <p className="text-muted text-xs">
              Showing the most recent 10,000 visits from the last 30 days, so totals may be higher.
            </p>
          )}

          <div className="grid md:grid-cols-2 gap-4">
            <CountList title="Top pages" rows={stats.topPages} emptyText="No page views yet." />
            <CountList title="Traffic sources" rows={stats.sources} emptyText="No sources yet." />
            <CountList title="Devices" rows={stats.devices} emptyText="No devices yet." />
            <CountList
              title="Cities / countries"
              rows={stats.locations}
              emptyText="No locations yet."
            />
          </div>

          <Card>
            <h2 className="text-base font-bold text-foreground mb-3">Recent visits</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted border-b border-dark-border">
                    <th className="py-2 pr-3 font-medium">Time (PKT)</th>
                    <th className="py-2 pr-3 font-medium">Page</th>
                    <th className="py-2 pr-3 font-medium">Source</th>
                    <th className="py-2 pr-3 font-medium">Device</th>
                    <th className="py-2 pr-3 font-medium">City / country</th>
                    <th className="py-2 font-medium">Visitor</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recent.map((visit) => (
                    <tr key={visit.id} className="border-b border-dark-border last:border-0">
                      <td className="py-2 pr-3 text-muted whitespace-nowrap">
                        {formatPkt(visit.createdAt)}
                      </td>
                      <td className="py-2 pr-3 text-foreground">{visit.path}</td>
                      <td className="py-2 pr-3 text-foreground">
                        {visit.referrerSource === 'Other' && visit.referrerHost
                          ? `Other (${visit.referrerHost})`
                          : visit.referrerSource}
                      </td>
                      <td className="py-2 pr-3 text-foreground">{visit.device}</td>
                      <td className="py-2 pr-3 text-foreground">{locationLabel(visit)}</td>
                      <td className="py-2 text-foreground">
                        {visit.userName
                          ? `${visit.userName}${visit.userRole ? ` (${visit.userRole})` : ''}`
                          : 'Guest'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
