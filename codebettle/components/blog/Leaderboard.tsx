import Link from 'next/link';
import { getLeaderboard } from '@/lib/db/writer';
import { SURPRISE_PRIZE_TEXT, countdownParts } from '@/lib/writer';
import FadeIn from '@/components/ui/FadeIn';
import { Trophy, Eye, Crown, Gift } from 'lucide-react';

const MEDALS = [
  'border-yellow-400/60 bg-yellow-400/10 text-yellow-300',
  'border-zinc-300/50 bg-zinc-300/10 text-zinc-200',
  'border-amber-700/60 bg-amber-700/10 text-amber-400',
];

/** Attractive 15-day article leaderboard on the blog page. */
export default async function Leaderboard() {
  const { cycle, ranked, winners } = await getLeaderboard().catch(() => null) ?? { cycle: null, ranked: [], winners: [] };
  if (!cycle) return null;
  const left = countdownParts(cycle.endsAt, new Date());
  const top3 = ranked.slice(0, 3);
  const rest = ranked.slice(3, 10);
  return (
    <section id="leaderboard" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-14">
      <FadeIn>
        <div className="rounded-3xl border border-primary/30 bg-dark-card p-6 sm:p-10 overflow-hidden relative">
          <div aria-hidden className="absolute -top-16 right-10 h-40 w-40 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-primary-text">
                <Trophy className="h-4 w-4" /> Writer Leaderboard
              </p>
              <h2 className="mt-2 text-3xl font-black text-foreground">Most read article wins</h2>
              <p className="mt-2 inline-flex items-center gap-2 text-muted">
                <Gift className="h-4 w-4 text-primary-text" /> {SURPRISE_PRIZE_TEXT} for the writer who leads the board.
              </p>
            </div>
            <div className="flex gap-2 text-center">
              {[{ v: left.days, l: 'Days' }, { v: left.hours, l: 'Hours' }, { v: left.minutes, l: 'Mins' }].map((u) => (
                <div key={u.l} className="rounded-xl border border-dark-border bg-background px-4 py-3">
                  <p className="text-2xl font-black text-primary-text">{u.v}</p>
                  <p className="text-xs text-muted">{u.l} left</p>
                </div>
              ))}
            </div>
          </div>

          {ranked.length === 0 ? (
            <p className="relative mt-8 text-muted">
              No ranked articles yet in this cycle. <Link href="/writer/new" className="font-semibold text-primary-text hover:underline">Write the first article</Link> and take the lead.
            </p>
          ) : (
            <>
              <div className="relative mt-8 grid gap-4 md:grid-cols-3">
                {top3.map((article, i) => (
                  <FadeIn key={article.postId} delay={i * 0.1}>
                    <Link href={`/blog/${article.slug}`} className={`block h-full rounded-2xl border p-5 transition-all hover:-translate-y-1 ${MEDALS[i]} ${i === 0 ? 'md:scale-105 shadow-[0_0_40px_rgba(234,179,8,0.15)]' : ''}`}>
                      <p className="flex items-center gap-2 font-black">
                        {i === 0 && <Crown className="h-5 w-5" />} #{i + 1}
                      </p>
                      {article.thumbnail && <img src={article.thumbnail} alt="" className="mt-3 h-28 w-full rounded-xl object-cover" />}
                      <p className="mt-3 font-bold leading-snug text-foreground">{article.title}</p>
                      <p className="mt-2 flex items-center gap-2 text-sm text-muted">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/20 font-bold text-primary-text">{article.authorName.charAt(0).toUpperCase()}</span>
                        {article.authorName}
                      </p>
                      <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary-text"><Eye className="h-4 w-4" /> {article.views} impressions</p>
                    </Link>
                  </FadeIn>
                ))}
              </div>
              {rest.length > 0 && (
                <ol className="relative mt-6 divide-y divide-dark-border rounded-2xl border border-dark-border">
                  {rest.map((article, i) => (
                    <li key={article.postId}>
                      <Link href={`/blog/${article.slug}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-primary/5">
                        <span className="min-w-0 truncate text-foreground"><span className="mr-3 font-black text-primary-text">#{i + 4}</span>{article.title} <span className="text-muted">by {article.authorName}</span></span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-sm text-muted"><Eye className="h-4 w-4" /> {article.views}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}

          {winners.length > 0 && (
            <div className="relative mt-8">
              <h3 className="font-black text-foreground">Past winners</h3>
              <ul className="mt-3 space-y-2 text-sm text-muted">
                {winners.slice(0, 5).map((w) => (
                  <li key={w.cycleId} className="flex flex-wrap gap-2">
                    <Trophy className="h-4 w-4 text-primary-text" />
                    <Link href={`/blog/${w.slug}`} className="font-semibold text-foreground hover:text-primary-text">{w.title}</Link>
                    <span>by {w.authorName} · {w.views} impressions</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </FadeIn>
    </section>
  );
}
