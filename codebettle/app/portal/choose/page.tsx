import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { portalsForUser } from '@/lib/portals';
import FadeIn from '@/components/ui/FadeIn';
import { ArrowRight, PenLine } from 'lucide-react';

export const metadata = { robots: { index: false, follow: false } };

/** Portal chooser: shown on every login when the account holds 2+ portals. */
export default async function ChoosePortalPage() {
  const session = await getSession();
  if (!session) redirect('/auth/login');
  const portals = await portalsForUser(session);
  if (portals.length === 1) redirect(portals[0].href);
  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4 pt-20">
      <div className="w-full max-w-2xl">
        <FadeIn>
          <h1 className="text-3xl sm:text-4xl font-black text-foreground text-center">
            Which portal would you like to <span className="gradient-text">open?</span>
          </h1>
          <p className="mt-3 text-center text-muted">
            Hi {session.name.split(' ')[0]}, your account has {portals.length} portals. Pick one, you can switch any time without logging out.
          </p>
        </FadeIn>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {portals.map((portal, i) => (
            <FadeIn key={portal.id} delay={i * 0.08}>
              <Link href={portal.href} className="group block rounded-2xl border border-dark-border bg-dark-card p-6 transition-all hover:border-primary/50 hover:-translate-y-1">
                <p className="text-lg font-black text-foreground group-hover:text-primary-text">{portal.label}</p>
                <p className="mt-1 text-sm text-muted">{portal.description}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary-text">
                  Open <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </FadeIn>
          ))}
        </div>
        {!portals.some((p) => p.id === 'writer') && (
          <p className="mt-6 text-center text-sm text-muted">
            <Link href="/writer/dashboard" className="inline-flex items-center gap-1 font-semibold text-primary-text hover:underline">
              <PenLine className="h-4 w-4" /> Become a writer
            </Link>{' '}
            and join the article leaderboard.
          </p>
        )}
      </div>
    </main>
  );
}
