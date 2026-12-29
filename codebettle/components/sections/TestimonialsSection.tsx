'use client';
import { motion } from 'framer-motion';
import { ArrowRight, Quote } from 'lucide-react';
import Link from 'next/link';
import TiltCard from '@/components/ui/TiltCard';
import TeamPhoto from './TeamPhoto';
import type { PublicSuccessStory } from '@/lib/db/types';

/**
 * Home testimonials (Hateem, 28 Dec 2026): these cards are REAL
 * approved success stories, not the old dummy Testimonial table
 * (Sana Javed / Hamza Sheikh / Maryam Noor seed rows). The home
 * page passes featured approved stories; each card shows a quote
 * excerpt from the student's own story, their photo (or initials),
 * name and course, and links to the full story page. No invented
 * star ratings.
 *
 * Carousel (Hateem, 28-29 Dec 2026): cards enter from the right
 * and move slowly and continuously to the left in a seamless
 * loop. The story set is duplicated so the wrap point is
 * invisible. Movement is a CSS transform animation
 * (.testimonials-track in globals.css), NOT JS scrollLeft: the
 * scrollLeft version kept stalling against the global smooth
 * scrolling. It pauses only while the cursor is over a card
 * itself, and the global reduced-motion rules still collapse it.
 *
 * Card effect (Hateem, 28 Dec 2026, preview approved): tilt at
 * 20 percent strength, max 2.4 degrees, plus a soft orange/gold
 * glow spot (orange 0.14, gold 0.08) that follows the mouse
 * across the card. Glow is testimonial cards only; every other
 * card on the site also tilts at max 2.4 degrees, no glow.
 */
function excerpt(story: PublicSuccessStory): string {
  const text = (story.experience || story.story || '').replace(/\s+/g, ' ').trim();
  return text.length > 240 ? `${text.slice(0, 237).trimEnd()}...` : text;
}

function StoryCard({
  story,
  index,
  duplicate,
}: {
  story: PublicSuccessStory;
  index: number;
  duplicate: boolean;
}) {
  return (
    <div
      aria-hidden={duplicate || undefined}
      className="testimonial-card w-[85vw] max-w-[400px] shrink-0 sm:w-[400px]"
    >
      <TiltCard max={2.4} className="h-full">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: (index % 3) * 0.1 }}
          className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-dark-border bg-dark-card p-6 transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)]"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            e.currentTarget.style.setProperty('--glow-x', `${e.clientX - rect.left}px`);
            e.currentTarget.style.setProperty('--glow-y', `${e.clientY - rect.top}px`);
          }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            style={{
              background:
                'radial-gradient(240px circle at var(--glow-x, 50%) var(--glow-y, 50%), rgba(249,115,22,0.14), rgba(250,204,21,0.08) 45%, transparent 70%)',
            }}
          />
          <Quote className="relative mb-4 h-6 w-6 text-primary-text/40" />
          <p className="mb-6 flex-1 text-sm leading-relaxed text-muted">
            &ldquo;{excerpt(story)}&rdquo;
          </p>
          <div className="flex items-center gap-3">
            <TeamPhoto
              photoUrl={story.profilePictureUrl}
              fullName={story.fullName}
              className="h-10 w-10 rounded-full border-2 border-primary/30 object-cover"
              initialClassName="text-base"
              sizes="40px"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{story.fullName}</p>
              <p className="truncate text-xs text-muted">{story.courseTitle}</p>
            </div>
          </div>
          <Link
            href={`/success-stories/${story.id}`}
            tabIndex={duplicate ? -1 : undefined}
            className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary-text hover:underline"
          >
            Read full story <ArrowRight className="h-4 w-4" />
          </Link>
        </motion.div>
      </TiltCard>
    </div>
  );
}

export default function TestimonialsSection({ stories }: { stories: PublicSuccessStory[] }) {
  if (stories.length === 0) return null;

  // Two identical halves; each half repeats the set twice so even
  // three stories fill a wide screen without a gap at the wrap.
  const half = [...stories, ...stories];
  // Slow right-to-left speed (Hateem, 29 Dec 2026): one half is
  // stories x 2 cards of 424px incl. gap, so 36s per story keeps
  // the track near 24px per second whatever the story count.
  const durationSeconds = Math.max(72, stories.length * 36);

  return (
    <section className="bg-background py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-16 text-center">
          <span className="text-sm font-semibold uppercase tracking-wider text-primary-text">
            Testimonials
          </span>
          <h2 className="mt-2 text-3xl font-black text-foreground sm:text-4xl">
            What Our <span className="gradient-text">Students Say</span>
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-muted">
            Real stories from real students who transformed their careers with CodeBettle.
          </p>
        </div>
      </div>

      {/* relative z-40: the gold HomeThread (z-30) passes UNDER
          these cards and emerges below them, never crossing over
          a card (Hateem, 29 Dec 2026). */}
      <div className="relative z-40">
        <div
          data-testid="testimonials-carousel"
          aria-label="Student testimonials carousel"
          className="overflow-hidden pb-2"
        >
          <div
            className="testimonials-track flex w-max"
            style={{ animationDuration: `${durationSeconds}s` }}
          >
            {[0, 1].map((halfIndex) => (
              <div
                key={halfIndex}
                data-loop-half={halfIndex === 1 ? 'second' : 'first'}
                className="flex gap-6 pr-6"
              >
                {half.map((story, i) => (
                  <StoryCard
                    key={`${story.id}-${halfIndex}-${i}`}
                    story={story}
                    index={i}
                    duplicate={halfIndex === 1 || i >= stories.length}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
        {/* Edge fades so cards melt in from the right, out to the left. */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-background to-transparent sm:w-20" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent sm:w-20" />
      </div>
    </section>
  );
}
