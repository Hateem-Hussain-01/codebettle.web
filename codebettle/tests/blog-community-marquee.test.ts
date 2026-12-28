// Community blog Option C + skills marquee (Hateem, 28 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  blogExcerpt,
  blogReadTime,
  blogSubmissionSlug,
  validateBlogSubmission,
} from '../lib/blog-submission';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('blog submission validation: no word limit, required fields only', () => {
  const long = 'word '.repeat(5000);
  assert.equal(
    validateBlogSubmission({ name: 'Areeba', email: 'a@example.com', title: 'My story', content: long }),
    null,
  );
  assert.ok(validateBlogSubmission({ name: '', email: 'a@example.com', title: 'T', content: 'x' }));
  assert.ok(validateBlogSubmission({ name: 'A', email: 'bad', title: 'T', content: 'x' }));
  assert.equal(blogSubmissionSlug('Hello World!', 'abcd1234'), 'hello-world-abcd1234');
  assert.ok(blogExcerpt(long).length <= 180);
  assert.equal(blogReadTime('one two three'), '1 min read');
});

test('submit flow: draft for admin approval, never auto-published', () => {
  const route = read('app/api/blog/submit/route.ts');
  assert.ok(route.includes('isPublished: false'));
  assert.ok(route.includes('COMMUNITY_BLOG_TAG'));
  assert.ok(route.includes('blogSubmitRateLimitKey'));
  const form = read('app/blog/submit/submit-blog-client.tsx');
  assert.ok(form.includes('30 percent AI'));
  assert.ok(form.includes('no word limit'));
  assert.ok(read('app/blog/page.tsx').includes('Submit Your Blog'));
  assert.ok(read('app/admin/blog/blog-client.tsx').includes('Pending approval'));
});

test('article page: editorial split, progress bar, drafts hidden', () => {
  const page = read('app/blog/[slug]/page.tsx');
  assert.ok(page.includes('ReadingProgress'));
  assert.ok(page.includes('lg:sticky'));
  assert.ok(page.includes('lg:grid-cols-[280px_minmax(0,1fr)]'));
  assert.ok(page.includes('!post.isPublished'), 'unpublished drafts must 404');
});

test('skills marquee: same-size pills, loop, pause on hover, no invented employers', () => {
  const marquee = read('components/sections/SkillsMarquee.tsx');
  assert.ok(marquee.includes('h-12 w-44'), 'every pill same height and card size');
  assert.ok(marquee.includes('cb-marquee'));
  assert.ok(marquee.includes('group-hover:[animation-play-state:paused]'));
  // Hateem, 28 Dec 2026: fixed side labels, pills slide under them.
  assert.ok(marquee.includes('Our learners'));
  assert.ok(marquee.includes('work with'));
  assert.ok(marquee.includes('and more'));
  assert.ok(marquee.includes('z-20'), 'label panels must sit above the pills');
  assert.ok(marquee.includes('bg-dark-card'), 'label panels mask pills with section background');
  assert.ok(marquee.includes('bg-gradient-to-r from-dark-card to-transparent'));
  assert.ok(marquee.includes('bg-gradient-to-l from-dark-card to-transparent'));
  assert.ok(read('app/globals.css').includes('@keyframes cb-marquee'));
  const page = read('app/page.tsx');
  assert.ok(page.includes('<SkillsMarquee />'));
  // Hateem, 28 Dec 2026: marquee right after hero, above stats.
  const heroAt = page.indexOf('<HeroSection');
  const marqueeAt = page.indexOf('<SkillsMarquee');
  const statsAt = page.indexOf('<StatsSection');
  assert.ok(heroAt >= 0 && marqueeAt > heroAt, 'marquee must come after hero');
  assert.ok(statsAt > marqueeAt, 'marquee must sit above stats');
});

test('home FAQ: common questions, truthful answers, WhatsApp for fees/timing', () => {
  const faq = read('components/sections/HomeFaq.tsx');
  assert.ok(faq.includes('Common Questions'));
  assert.ok(faq.includes('certificate'));
  assert.ok(faq.includes('Campus Ambassador'));
  assert.ok(faq.includes('Submit Your Blog'));
  assert.ok(faq.includes('https://wa.me/923217855411'));
  assert.ok(read('app/page.tsx').includes('<HomeFaq />'));
});

test('community section: compact, real links, placeholders not invented', () => {
  const section = read('components/sections/CommunitySection.tsx');
  assert.ok(section.includes('Be a Part of'));
  assert.ok(section.includes('CodeBettle Community'));
  for (const label of ['LinkedIn', 'Instagram', 'Telegram', 'WhatsApp Community', 'WhatsApp Channel']) {
    assert.ok(section.includes(label), label);
  }
  assert.ok(!section.includes('YouTube'), 'YouTube icon removed (Hateem, 28 Dec 2026)');
  assert.ok(!section.includes('WhatsApp Group'), 'renamed to WhatsApp Community');
  assert.ok(section.includes('WHATSAPP_COMMUNITY_URL'));
  assert.ok(section.includes('WHATSAPP_CHANNEL_URL'));
  assert.ok(
    read('lib/social.ts').includes('https://whatsapp.com/channel/0029VbBXfZ5KgsNu8pVu5I1u'),
    'real WhatsApp Channel link',
  );
  const page = read('app/page.tsx');
  const ctaAt = page.indexOf('<CTABanner />');
  const communityAt = page.indexOf('<CommunitySection />');
  const footerAt = page.indexOf('<Footer />');
  assert.ok(ctaAt >= 0 && communityAt > ctaAt, 'community after CTA banner');
  assert.ok(footerAt > communityAt, 'community just above footer');
});
