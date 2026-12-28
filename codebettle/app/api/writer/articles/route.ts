import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getSession } from '@/lib/auth';
import { createBlogPost } from '@/lib/db/blog';
import { grantWriterRole } from '@/lib/db/writer';
import { uploadBlogSubmissionImage } from '@/lib/services/course-image-storage';
import { blogExcerpt, blogReadTime, blogSubmissionSlug } from '@/lib/blog-submission';
import { blogPlainText } from '@/lib/blog-content';
import { sanitizeBlogHtml } from '@/lib/sanitize';

/** POST /api/writer/articles - writer portal article, draft or submit for admin approval. */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session || session.viewAs) return NextResponse.json({ error: 'Please sign in' }, { status: 401 });
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
  const title = String(form.get('title') ?? '').trim();
  const content = sanitizeBlogHtml(String(form.get('content') ?? '').trim());
  const mode = String(form.get('mode') ?? 'submit');
  if (!title || title.length > 160) return NextResponse.json({ error: 'Article title is required (160 characters or fewer)' }, { status: 400 });
  if (!blogPlainText(content)) return NextResponse.json({ error: 'Article text is required' }, { status: 400 });
  let thumbnail = '';
  const image = form.get('image');
  try {
    if (image instanceof File && image.size > 0) {
      thumbnail = (await uploadBlogSubmissionImage({
        name: image.name, type: image.type, size: image.size, arrayBuffer: await image.arrayBuffer(),
      })).url;
    }
    await grantWriterRole(session.id);
    const post = await createBlogPost({
      slug: blogSubmissionSlug(title, randomUUID().slice(0, 8)),
      title, excerpt: blogExcerpt(content), content, thumbnail,
      category: 'Community', authorId: session.id, authorName: session.name,
      publishedAt: null, isPublished: false, readTime: blogReadTime(content),
      tags: mode === 'draft' ? ['writer-draft'] : ['community-submission', 'writer-submission'],
    });
    return NextResponse.json({ ok: true, id: post.id, slug: post.slug }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    if (message.includes('images are allowed') || message.includes('5 MB')) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Article could not be saved. Please try again.' }, { status: 500 });
  }
}
