import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getBlogPostById, updateBlogPost } from '@/lib/db/blog';
import { uploadBlogSubmissionImage } from '@/lib/services/course-image-storage';
import { blogExcerpt, blogReadTime } from '@/lib/blog-submission';
import { blogPlainText } from '@/lib/blog-content';
import { sanitizeBlogHtml } from '@/lib/sanitize';

/**
 * PATCH /api/writer/articles/[id] - edit own article. Editing a
 * published article sends it back for admin approval (never bypass
 * review); Save draft keeps it unpublished as a draft.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.viewAs) return NextResponse.json({ error: 'Please sign in' }, { status: 401 });
  const { id } = await params;
  const post = await getBlogPostById(id);
  if (!post || post.authorId !== session.id) return NextResponse.json({ error: 'Article not found' }, { status: 404 });
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'Invalid form data' }, { status: 400 });
  const title = String(form.get('title') ?? '').trim();
  const content = sanitizeBlogHtml(String(form.get('content') ?? '').trim());
  const mode = String(form.get('mode') ?? 'submit');
  if (!title || title.length > 160) return NextResponse.json({ error: 'Article title is required (160 characters or fewer)' }, { status: 400 });
  if (!blogPlainText(content)) return NextResponse.json({ error: 'Article text is required' }, { status: 400 });
  try {
    let thumbnail = post.thumbnail;
    const image = form.get('image');
    if (image instanceof File && image.size > 0) {
      thumbnail = (await uploadBlogSubmissionImage({
        name: image.name, type: image.type, size: image.size, arrayBuffer: await image.arrayBuffer(),
      })).url;
    }
    const updated = await updateBlogPost(id, {
      title, content, thumbnail,
      excerpt: blogExcerpt(content), readTime: blogReadTime(content),
      isPublished: false, publishedAt: null,
      tags: mode === 'draft' ? ['writer-draft'] : ['community-submission', 'writer-submission'],
    });
    return NextResponse.json({ ok: true, id: updated?.id ?? id, slug: post.slug });
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    if (message.includes('images are allowed') || message.includes('5 MB')) {
      return NextResponse.json({ error: message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Article could not be saved. Please try again.' }, { status: 500 });
  }
}
