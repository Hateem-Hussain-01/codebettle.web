import Link from 'next/link';
import { connection } from 'next/server';
import { BadgeCheck, Coins, Sparkles, Trophy, Users } from 'lucide-react';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FadeIn from '@/components/ui/FadeIn';
import PublicPageBackdrop from '@/components/ui/PublicPageBackdrop';
import { getSession } from '@/lib/auth';
import { isLeaderboardZeroState } from '@/lib/ambassador-leaderboard';
import { listPublicAmbassadorLeaderboard } from '@/lib/services/ambassador-leaderboard-service';

export const metadata = {
  title: 'Ambassador Leaderboard | CodeBettle',
  description:
    'Meet the CodeBettle campus ambassadors, ranked by the students they helped start learning. Use a referral code at registration and save on your course.',
};

/**
 * Public ambassador leaderboard (25 Dec 2026).
 *
 * Server-rendered per request (connection() opts out of prerender -
 * there is no database at build time). Data comes only from
 * listPublicAmbassadorLeaderboard(), whose serializer exposes rank,
 * name, avatar, referral code, paid referrals and credits earned -
 * never emails or account ids. Referral codes are shown on purpose:
 * they are meant to be shared, and a student who types one at
 * registration saves on their course.
 *
 * Zero state is a first-class state, not an error: while nobody has
 * scored yet the page says the race is just getting started and
 * explains how ranking works, with the ambassadors still listed.
 */
export default async function AmbassadorsPage() {
  await connection();
  const [session, entries] = await Promise.all([
    getSession(),
    listPublicAmbassadorLeaderboard(),
  ]);
  const zeroState = isLeaderboardZeroState(entries);

  return (
    <>
      <Navbar session={session} />
      <main className="min-h-screen bg-background pt-16">
        <div className="relative py-16 bg-dark-card border-b border-dark-border text-center overflow-hidden">
          <PublicPageBackdrop variant="hero" />
          <FadeIn className="relative max-w-2xl mx-auto px-4">
            <span className="inline-flex items-center gap-2 text-primary-text text-sm font-semibold uppercase tracking-wider">
              <Trophy className="w-4 h-4" /> Campus Ambassadors
            </span>
            <h1 className="text-4xl md:text-5xl font-black text-foreground mt-3 mb-3">
              Ambassador <span className="gradient-text">Leaderboard</span>
            </h1>
            <p className="text-muted max-w-xl mx-auto">
              Our ambassadors help students at their campus start learning. They are ranked by
              paid referrals first, then by credits earned. Joining with an ambassador code saves
              you money on your course.
            </p>
          </FadeIn>
        </div>

        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
          {entries.length === 0 ? (
            <FadeIn className="bg-dark-card border border-dark-border rounded-2xl p-8 text-center">
              <Users className="w-10 h-10 text-primary-text mx-auto mb-3" />
              <h2 className="text-xl font-bold text-foreground mb-2">
                Our first ambassadors are on their way
              </h2>
              <p className="text-muted text-sm leading-relaxed max-w-md mx-auto mb-6">
                The leaderboard fills up as ambassadors join and students enroll with their codes.
                Want to represent CodeBettle at your campus? The top spot is wide open.
              </p>
              <Link
                href="/become-ambassador"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-ink hover:opacity-90 transition-opacity"
              >
                Become an ambassador
              </Link>
            </FadeIn>
          ) : (
            <>
              {zeroState && (
                <FadeIn className="bg-dark-card border border-primary/30 rounded-2xl p-6 text-center mb-8">
                  <Sparkles className="w-8 h-8 text-primary-text mx-auto mb-2" />
                  <h2 className="text-lg font-bold text-foreground mb-1">
                    The race is just getting started
                  </h2>
                  <p className="text-muted text-sm leading-relaxed max-w-lg mx-auto">
                    No paid referrals yet, so everyone starts level. The first students who enroll
                    with an ambassador code will put their ambassador on top. Pick a code below and
                    be one of them.
                  </p>
                </FadeIn>
              )}

              <ol className="space-y-3">
                {entries.map((entry, index) => (
                  <FadeIn key={entry.referralCode} delay={Math.min(index, 6) * 0.05}>
                    <li
                      className={
                        'flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-dark-card px-4 py-4 sm:px-6 ' +
                        (entry.rank === 1 && !zeroState
                          ? 'border-primary/50'
                          : 'border-dark-border')
                      }
                    >
                      <span
                        className={
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-black ' +
                          (entry.rank === 1
                            ? 'bg-primary text-ink'
                            : 'border border-dark-border text-muted')
                        }
                        aria-label={`Rank ${entry.rank}`}
                      >
                        {entry.rank === 1 ? <Trophy className="w-5 h-5" /> : entry.rank}
                      </span>

                      {entry.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- avatar URLs are user-uploaded, same pattern as the instructors page
                        <img
                          src={entry.avatarUrl}
                          alt=""
                          className="h-12 w-12 shrink-0 rounded-full border-2 border-primary/30 object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-primary/30 bg-background text-lg font-black text-primary-text"
                        >
                          {entry.name.charAt(0).toUpperCase()}
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-foreground">{entry.name}</p>
                        <p className="text-muted text-xs">
                          Referral code{' '}
                          <span className="font-mono font-semibold tracking-widest text-primary-text select-all">
                            {entry.referralCode}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-5 text-center">
                        <div>
                          <p className="flex items-center justify-center gap-1 text-lg font-black text-foreground">
                            <BadgeCheck className="w-4 h-4 text-primary-text" />
                            {entry.paidReferrals}
                          </p>
                          <p className="text-muted text-[11px] uppercase tracking-wide">
                            Paid referrals
                          </p>
                        </div>
                        <div>
                          <p className="flex items-center justify-center gap-1 text-lg font-black text-foreground">
                            <Coins className="w-4 h-4 text-primary-text" />
                            {entry.creditsEarned}
                          </p>
                          <p className="text-muted text-[11px] uppercase tracking-wide">
                            Credits earned
                          </p>
                        </div>
                      </div>
                    </li>
                  </FadeIn>
                ))}
              </ol>

              <FadeIn className="mt-10 text-center">
                <p className="text-muted text-sm mb-4">
                  Want your name on this board? Represent CodeBettle at your campus and earn credits
                  for every student who joins with your code.
                </p>
                <Link
                  href="/become-ambassador"
                  className="inline-flex items-center gap-2 rounded-full border border-primary/60 px-6 py-2.5 text-sm font-semibold text-primary-text hover:bg-primary hover:text-ink transition-colors"
                >
                  Become an ambassador
                </Link>
              </FadeIn>
            </>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
