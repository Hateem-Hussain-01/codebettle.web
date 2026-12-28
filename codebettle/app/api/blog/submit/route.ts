import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { checkRateLimitAsync, getClientIp, blogSubmitRateLimitKey } from '@/lib/rate-limit';
import { createBlogPost, getBlogOwnerId } from '@/lib/db/blog';
import { uploadBlogSubmissionImage } from '@/lib/services/course-image-storage';
import { isUploadValidationError } from '@/lib/services/file-validation';
import {
  COMMUNITY_BLOG_CATEGORY,
  COMMUNITY_BLOG_TAG,
  blogExcerpt,
  blogReadTime,
  blogSubmissionSlug,
  validateBlogSubmission,
} from '@/lib/blog-submission';
import { sanitizeBlogHtml } from '@/lib/sanitize';

/**
 * POST /api/blog/submit - free community blog submission (Hateem,
 * 28 Dec 2026). multipart: name, email, title, content, image file.
 * Saved as an unpublished draft for admin approval; never public
 * before an admin publishes it from the blog panel.
 */
export async function POST(request: NextRequest) {
  const limit = await checkRateLimitAsync(blogSubmitRateLimitKey(getClientIp(request)), 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many submissions. Please try again later.' }, { status: 429 });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
  }
  // Honeypot: real visitors never fill the hidden website field.
  if (String(form.get('website') ?? '').trim() !== '') {
    return NextResponse.json({ ok: true }, { status: 201 });
  }
  const input = {
    name: String(form.get('name') ?? ''),
    email: String(form.get('email') ?? ''),
    title: String(form.get('title') ?? ''),
    content: String(form.get('content') ?? ''),
  };
  const problem = validateBlogSubmission(input);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const image = form.get('image');
  if (!image || !(image instanceof File) || image.size === 0) {
    return NextResponse.json({ error: 'An article image is required' }, { status: 400 });
  }
  try {
    const { url } = await uploadBlogSubmissionImage({
      name: image.name,
      type: image.type,
      size: image.size,
      arrayBuffer: await image.arrayBuffer(),
    });
    const ownerId = await getBlogOwnerId();
    if (!ownerId) throw new Error('No blog owner account');
    const cleanContent = sanitizeBlogHtml(input.content.trim());
    const post = await createBlogPost({
      slug: blogSubmissionSlug(input.title, randomUUID().slice(0, 8)),
      title: input.title.trim(),
      excerpt: blogExcerpt(cleanContent),
      content: cleanContent,
      thumbnail: url,
      category: COMMUNITY_BLOG_CATEGORY,
      authorId: ownerId,
      authorName: input.name.trim(),
      publishedAt: null,
      isPublished: false,
      readTime: blogReadTime(cleanContent),
      tags: [COMMUNITY_BLOG_TAG, `guest-email:${input.email.trim().toLowerCase()}`],
    });
    return NextResponse.json({ ok: true, id: post.id }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    if (isUploadValidationError(message) || message.includes('images are allowed') || message.includes('5 MB')) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Blog submission failed. Please try again.' }, { status: 500 });
  }
}
