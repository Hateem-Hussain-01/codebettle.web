'use client';
import { motion } from 'framer-motion';
import { ArrowRight, Quote } from 'lucide-react';
import Link from 'next/link';
import TiltCard from '@/components/ui/TiltCard';
import TeamPhoto from './TeamPhoto';
import type { SuccessStorySubmission } from '@/lib/db/types';

/**
 * Home testimonials (Hateem, 28 Dec 2026): these cards are REAL
 * approved success stories, not the old dummy Testimonial table
 * (Sana Javed / Hamza Sheikh / Maryam Noor seed rows). The home
 * page passes featured approved stories; each card shows a quote
 * excerpt from the student's own story, their photo (or initials),
 * name and course, and links to the full story page. No invented
 * star ratings.
 */
function excerpt(story: SuccessStorySubmission): string {
  const text = (story.experience || story.story || '').replace(/\s+/g, ' ').trim();
  return text.length > 240 ? `${text.slice(0, 237).trimEnd()}...` : text;
}

export default function TestimonialsSection({ stories }: { stories: SuccessStorySubmission[] }) {
  if (stories.length === 0) return null;
  return (
    <section className="py-24 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <span className="text-primary-text text-sm font-semibold uppercase tracking-wider">Testimonials</span>
          <h2 className="text-3xl sm:text-4xl font-black text-foreground mt-2">
            What Our <span className="gradient-text">Students Say</span>
          </h2>
          <p className="text-muted mt-3 max-w-xl mx-auto">Real stories from real students who transformed their careers with CodeBettle.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {stories.map((story, i) => (
            <TiltCard key={story.id} max={5} className="h-full">
            <motion.div
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              className="bg-dark-card border border-dark-border rounded-xl p-6 hover:border-primary/30 hover:-translate-y-1 hover:shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)] transition-all duration-300 flex flex-col h-full"
            >
              <Quote className="w-6 h-6 text-primary-text/40 mb-4" />
              <p className="text-muted text-sm leading-relaxed flex-1 mb-6">&ldquo;{excerpt(story)}&rdquo;</p>
              <div className="flex items-center gap-3">
                <TeamPhoto
                  photoUrl={story.profilePictureUrl}
                  fullName={story.fullName}
                  className="w-10 h-10 rounded-full border-2 border-primary/30 object-cover"
                  initialClassName="text-base"
                  sizes="40px"
                />
                <div className="min-w-0">
                  <p className="text-foreground text-sm font-medium truncate">{story.fullName}</p>
                  <p className="text-muted text-xs truncate">{story.courseTitle}</p>
                </div>
              </div>
              <Link
                href={`/success-stories/${story.id}`}
                className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary-text hover:underline"
              >
                Read full story <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.div>
            </TiltCard>
          ))}
        </div>
      </div>
    </section>
  );
}
