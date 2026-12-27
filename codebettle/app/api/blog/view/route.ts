import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getPostBySlug } from '@/lib/db/blog';
import { recordArticleFullRead, recordArticleView } from '@/lib/db/writer';
import { getClientIp } from '@/lib/rate-limit';

/** POST /api/blog/view { slug, fullRead } - one impression per visitor per day. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const slug = typeof body?.slug === 'string' ? body.slug : '';
  if (!slug) return NextResponse.json({ error: 'slug required' }, { status: 400 });
  const post = await getPostBySlug(slug);
  if (!post || !post.isPublished) return NextResponse.json({ ok: false }, { status: 404 });
  const session = await getSession().catch(() => null);
  const ip = getClientIp(request);
  const counted = body.fullRead
    ? await recordArticleFullRead(post.id, slug, ip, session?.id ?? null)
    : await recordArticleView(post.id, slug, ip, session?.id ?? null);
  return NextResponse.json({ ok: true, counted });
}
