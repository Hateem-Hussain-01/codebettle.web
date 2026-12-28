'use client';

import { motion } from 'framer-motion';
import { Send } from 'lucide-react';
import { InstagramIcon, LinkedInIcon, WhatsAppIcon } from '@/components/auth/BrandIcons';
import { SOCIAL_PLATFORMS, WHATSAPP_CHANNEL_URL, WHATSAPP_COMMUNITY_URL } from '@/lib/social';
import FadeIn from '@/components/ui/FadeIn';

/**
 * Be a Part of CodeBettle Community (Hateem, 28 Dec 2026, Apna
 * College reference): compact dark+gold section with a wave top
 * and social icon links. Real links come from lib/social.ts
 * (Instagram, LinkedIn, WhatsApp number, WhatsApp community
 * group, WhatsApp Channel). Telegram has no known CodeBettle
 * URL yet, so it points to # until Hateem shares the real link -
 * no URL is invented. Sits just above the footer, after the CTA
 * banner (Hateem, 28 Dec 2026).
 */
function socialUrl(key: string): string {
  return SOCIAL_PLATFORMS.find((p) => p.key === key)?.defaultUrl ?? '#';
}

const LINKS = [
  { label: 'LinkedIn', href: socialUrl('linkedin'), icon: <LinkedInIcon className="h-6 w-6" /> },
  { label: 'Instagram', href: socialUrl('instagram'), icon: <InstagramIcon className="h-6 w-6" /> },
  { label: 'Telegram', href: '#', icon: <Send className="h-6 w-6" /> },
  { label: 'WhatsApp Community', href: WHATSAPP_COMMUNITY_URL, icon: <WhatsAppIcon className="h-6 w-6" /> },
  { label: 'WhatsApp Channel', href: WHATSAPP_CHANNEL_URL, icon: <WhatsAppIcon className="h-6 w-6" /> },
];

export default function CommunitySection() {
  return (
    <section aria-label="CodeBettle community" className="relative overflow-hidden bg-background">
      {/* Gold wave top */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 70"
        preserveAspectRatio="none"
        className="block h-6 w-full text-primary-text sm:h-8"
      >
        <path
          fill="currentColor"
          opacity="0.18"
          d="M0,40 C240,80 480,0 720,30 C960,60 1200,10 1440,40 L1440,70 L0,70 Z"
        />
        <path
          fill="currentColor"
          opacity="0.35"
          d="M0,55 C260,20 520,70 780,45 C1040,20 1240,60 1440,35 L1440,70 L0,70 Z"
        />
      </svg>
      <div className="bg-dark-card pb-6 pt-1">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <FadeIn>
            <h2 className="text-2xl font-black text-foreground sm:text-3xl">
              Be a Part of <span className="gradient-text">CodeBettle Community</span>
            </h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
              Learn with students across Pakistan. Follow us, join the community, and never miss a new batch.
            </p>
          </FadeIn>
          <div className="mt-4 flex flex-wrap items-start justify-center gap-3 sm:gap-5">
            {LINKS.map((link, i) => (
              <motion.a
                key={link.label}
                href={link.href}
                target={link.href.startsWith('http') ? '_blank' : undefined}
                rel={link.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                aria-label={`CodeBettle on ${link.label}`}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06, duration: 0.35, ease: 'easeOut' }}
                whileHover={{ y: -4 }}
                className="group flex w-20 flex-col items-center gap-2"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-dark-border bg-background text-primary-text transition-colors group-hover:border-primary group-hover:bg-primary group-hover:text-ink">
                  {link.icon}
                </span>
                <span className="text-xs font-medium text-muted group-hover:text-foreground">{link.label}</span>
              </motion.a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
