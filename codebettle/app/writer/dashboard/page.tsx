import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { listBlogPosts } from '@/lib/db/blog';
import { articleStats, getLeaderboard } from '@/lib/db/writer';
import { SURPRISE_PRIZE_TEXT, countdownParts } from '@/lib/writer';
import { Eye, BookOpenCheck, PenLine, Trophy, Clock } from 'lucide-react';

export default async function WriterDashboardPage() {
  const session = await getSession();
  if (!session) redirect('/auth/login');
  const [all, board] = await Promise.all([listBlogPosts(), getLeaderboard()]);
  const mine = all.filter((p) => p.authorId === session.id);
  const stats = await articleStats(mine.map((p) => p.id));
  const totalViews = mine.reduce((sum, p) => sum + (stats.get(p.id)?.views ?? 0), 0);
  const totalReads = mine.reduce((sum, p) => sum + (stats.get(p.id)?.fullReads ?? 0), 0);
  const myBest = board.ranked.findIndex((a) => a.authorId === session.id);
  const left = countdownParts(board.cycle.endsAt, new Date());

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-foreground">Writer Portal</h1>
          <p className="text-sm text-muted">Your articles, impressions and leaderboard position.</p>
        </div>
        <Link href="/writer/new" className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 font-semibold text-ink hover:bg-primary-dark">
          <PenLine className="h-4 w-4" /> Write Article
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Impressions', value: totalViews, icon: <Eye className="h-5 w-5 text-primary-text" /> },
          { label: 'Full reads', value: totalReads, icon: <BookOpenCheck className="h-5 w-5 text-primary-text" /> },
          { label: 'Articles', value: mine.length, icon: <PenLine className="h-5 w-5 text-primary-text" /> },
          { label: 'Leaderboard position', value: myBest >= 0 ? `#${myBest + 1}` : 'Not ranked yet', icon: <Trophy className="h-5 w-5 text-primary-text" /> },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-dark-border bg-dark-card p-5">
            {card.icon}
            <p className="mt-3 text-2xl font-black text-foreground">{card.value}</p>
            <p className="text-sm text-muted">{card.label}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
        <p className="flex items-center gap-2 font-bold text-foreground">
          <Trophy className="h-5 w-5 text-primary-text" /> 15 day leaderboard
        </p>
        <p className="mt-1 text-sm text-muted">
          Most read article wins the {SURPRISE_PRIZE_TEXT}.{' '}
          <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {left.days}d {left.hours}h {left.minutes}m left in this cycle.</span>{' '}
          <Link href="/blog#leaderboard" className="font-semibold text-primary-text hover:underline">See the board</Link>
        </p>
      </div>

      <div className="rounded-2xl border border-dark-border bg-dark-card">
        <h2 className="border-b border-dark-border p-5 font-black text-foreground">My articles</h2>
        {mine.length === 0 ? (
          <p className="p-5 text-sm text-muted">No articles yet. Write your first one, admin approval ke baad live ho jayega.</p>
        ) : (
          <ul className="divide-y divide-dark-border">
            {mine.map((post) => {
              const s = stats.get(post.id) ?? { views: 0, fullReads: 0 };
              const status = post.isPublished ? 'Published' : post.tags.includes('writer-draft') ? 'Draft' : 'Pending approval';
              return (
                <li key={post.id} className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <div className="min-w-0">
                    <p className="font-bold text-foreground">{post.title}</p>
                    <p className="text-xs text-muted">{status} · {post.readTime}</p>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-muted">
                    <span className="inline-flex items-center gap-1"><Eye className="h-4 w-4" /> {s.views}</span>
                    <span className="inline-flex items-center gap-1"><BookOpenCheck className="h-4 w-4" /> {s.fullReads}</span>
                    <Link href={`/writer/edit/${post.id}`} className="font-semibold text-primary-text hover:underline">Edit</Link>
                    {post.isPublished && (
                      <Link href={`/blog/${post.slug}`} className="font-semibold text-primary-text hover:underline">View</Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
