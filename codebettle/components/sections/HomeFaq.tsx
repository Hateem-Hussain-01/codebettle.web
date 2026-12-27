'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, MessageCircle } from 'lucide-react';
import FadeIn from '@/components/ui/FadeIn';

/**
 * Common Questions Answered (Hateem, 28 Dec 2026). Real CodeBettle
 * questions with truthful generic answers - no invented fees or
 * dates; fee and timing questions point to WhatsApp 03217855411.
 */
const FAQS = [
  {
    q: 'Are CodeBettle courses online or physical?',
    a: 'Our courses run online, so you can join from anywhere in Pakistan. Live classes, assignments and support all happen online.',
  },
  {
    q: 'Do I get a certificate after the course?',
    a: 'Yes. Students who complete the course receive a verifiable CodeBettle certificate with its own online verification link and QR code.',
  },
  {
    q: 'What are the batch timings?',
    a: 'Batch timings are announced for each new batch. Message us on WhatsApp at 03217855411 and we will share the current batch schedule.',
  },
  {
    q: 'What is the course fee and how do I pay?',
    a: 'Fees depend on the course and batch, and installment options may be available. Message us on WhatsApp at 03217855411 for the current fee and payment details.',
  },
  {
    q: 'I am a complete beginner. Can I join?',
    a: 'Yes. Our crash courses are made for beginners and start from the basics, then build up step by step with practice and projects.',
  },
  {
    q: 'What is the Campus Ambassador program?',
    a: 'Campus Ambassadors represent CodeBettle at their university, share their referral code with students, and earn credits and rewards on paid enrollments. You can apply from the Become a Campus Ambassador page.',
  },
  {
    q: 'Can I write a blog on CodeBettle?',
    a: 'Yes, blog writing is free. Use the Submit Your Blog button on the blog page, add your article and image, and after admin review it is published under your name. There is no word limit, and up to 30 percent AI assistance is accepted.',
  },
];

export default function HomeFaq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="bg-background py-24">
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <FadeIn className="mb-12 text-center">
          <span className="text-sm font-semibold uppercase tracking-wider text-primary-text">FAQ</span>
          <h2 className="mt-2 text-3xl font-black text-foreground sm:text-4xl">
            Common Questions <span className="gradient-text">Answered</span>
          </h2>
        </FadeIn>
        <div className="space-y-3">
          {FAQS.map((faq, i) => {
            const isOpen = open === i;
            return (
              <FadeIn key={faq.q} delay={Math.min(i, 4) * 0.05}>
                <div className="overflow-hidden rounded-xl border border-dark-border bg-dark-card transition-colors hover:border-primary/30">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="font-semibold text-foreground">{faq.q}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-primary-text transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: 'easeOut' }}
                      >
                        <p className="px-5 pb-5 text-sm leading-relaxed text-muted">{faq.a}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </FadeIn>
            );
          })}
        </div>
        <FadeIn className="mt-10 text-center">
          <p className="text-muted">Still have a question?</p>
          <a
            href="https://wa.me/923217855411"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 font-semibold text-ink transition-all hover:bg-primary-dark hover:-translate-y-0.5"
          >
            <MessageCircle className="h-4 w-4" /> Ask on WhatsApp
          </a>
        </FadeIn>
      </div>
    </section>
  );
}
