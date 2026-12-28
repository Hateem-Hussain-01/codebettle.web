/**
 * Community blog submissions (Hateem, 28 Dec 2026 - Blog Option C).
 *
 * Blog writing is free: anyone submits name, email, title, an
 * article image and the article text (no word limit; up to 30
 * percent AI assistance is accepted, stated on the form). A
 * submission is saved as an unpublished BlogPost draft in the
 * Community category, tagged community-submission, so the existing
 * admin blog panel is the approval queue: Publish approves it,
 * Delete rejects it. Nothing submitted is public before approval.
 * The submitter email is kept in a guest-email tag (admin-only, never
 * rendered on the public site) so admin can contact the author.
 */
import { blogPlainText } from './blog-content';

export const COMMUNITY_BLOG_CATEGORY = 'Community';
export const COMMUNITY_BLOG_TAG = 'community-submission';

export interface BlogSubmissionInput {
  name: string;
  email: string;
  title: string;
  content: string;
}

export function validateBlogSubmission(input: BlogSubmissionInput): string | null {
  if (!input.name.trim()) return 'Your name is required';
  if (input.name.trim().length > 80) return 'Name must be 80 characters or fewer';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) return 'Enter a valid email address';
  if (!input.title.trim()) return 'Article title is required';
  if (input.title.trim().length > 160) return 'Title must be 160 characters or fewer';
  if (!blogPlainText(input.content)) return 'Article text is required';
  return null;
}

export function blogSubmissionSlug(title: string, suffix: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return `${base || 'community-article'}-${suffix}`;
}

export function blogExcerpt(content: string): string {
  const text = blogPlainText(content);
  return text.length > 180 ? `${text.slice(0, 177).trimEnd()}...` : text;
}

export function blogReadTime(content: string): string {
  const words = blogPlainText(content).split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 200))} min read`;
}
