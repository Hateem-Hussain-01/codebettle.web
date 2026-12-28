import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getPostBySlug } from '@/lib/db/blog';
import { recordArticleFullRead, recordArticleView } from '@/lib/db/writer';
import { getClientIp } from '@/lib/rate-limit';
import { randomUUID } from 'node:crypto';

/** POST /api/blog/view { slug, fullRead } - one impression per visitor per day. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const slug = typeof body?.slug === 'string' ? body.slug : '';
  if (!slug) return NextResponse.json({ error: 'slug required' }, { status: 400 });
  const post = await getPostBySlug(slug);
  if (!post || !post.isPublished) return NextResponse.json({ ok: false }, { status: 404 });
  const session = await getSession().catch(() => null);
  const ip = getClientIp(request);
  // Visitor cookie: one impression per visitor per day even when
  // the network IP changes between requests.
  let visitorKey = request.cookies.get('cb_visitor')?.value;
  const isNewVisitor = !visitorKey;
  if (!visitorKey) visitorKey = randomUUID();
  const counted = body.fullRead
    ? await recordArticleFullRead(post.id, slug, ip, session?.id ?? null, visitorKey)
    : await recordArticleView(post.id, slug, ip, session?.id ?? null, visitorKey);
  const response = NextResponse.json({ ok: true, counted });
  if (isNewVisitor) {
    response.cookies.set('cb_visitor', visitorKey, { maxAge: 60 * 60 * 24 * 365, path: '/', sameSite: 'lax' });
  }
  return response;
}
