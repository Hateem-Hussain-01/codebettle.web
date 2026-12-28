import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Navbar from '@/components/layout/Navbar';
import Footer from '@/components/layout/Footer';
import FadeIn from '@/components/ui/FadeIn';
import { getPostBySlug } from '@/lib/db/blog';
import { getSession } from '@/lib/auth';
import { formatDate } from '@/lib/utils';
import { sanitizeBlogHtml } from '@/lib/sanitize';
import { addHeadingIds } from '@/lib/blog-content';
import { Clock, Tag, FileText, Download, CalendarDays } from 'lucide-react';
import ReadingProgress from '@/components/blog/ReadingProgress';
import ArticleViewBeacon from '@/components/blog/ArticleViewBeacon';
import { articleStats } from '@/lib/db/writer';
import { Eye } from 'lucide-react';

/** A post's `content` is HTML when it was written in the admin rich-text
 * editor, and plain text for older posts. HTML is sanitized before it is
 * rendered (Phase 7, SEC-08 - see lib/sanitize.ts); keep the old
 * paragraph split for plain-text posts. */
function isHtml(content: string): boolean {
  return /<[a-z][\s\S]*>/i.test(content);
}

/**
 * Per-post metadata (Phase 7, CB-16 SEO): the post title and excerpt
 * in the tab and in link previews.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  if (!post) return { title: 'Post not found | CodeBettle' };
  return {
    title: `${post.title} | CodeBettle`,
    description: post.excerpt,
    openGraph: {
      title: `${post.title} | CodeBettle`,
      description: post.excerpt,
      images: post.thumbnail ? [{ url: post.thumbnail }] : undefined,
    },
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPostBySlug(slug);
  // Drafts (including community submissions awaiting approval) are
  // never public, even by direct slug.
  if (!post || !post.isPublished) notFound();
  const session = await getSession();
  const stats = await articleStats([post.id]).catch(() => new Map());
  const views = stats.get(post.id)?.views ?? 0;
  const rich = isHtml(post.content) ? addHeadingIds(sanitizeBlogHtml(post.content)) : null;

  return (
    <>
      <ReadingProgress />
      <ArticleViewBeacon slug={post.slug} />
      <Navbar session={session} />
      <main className="relative min-h-screen overflow-hidden bg-background pt-16">
        {/* Login-page grid texture (Hateem, 28 Dec 2026): same layers
            as components/auth/AuthShell.tsx so the black background
            is not plain. Cards stay opaque, text stays readable in
            light and dark theme. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              'linear-gradient(to right, color-mix(in srgb, var(--color-foreground) 12%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--color-foreground) 12%, transparent) 1px, transparent 1px)',
            backgroundSize: '60px 60px',
          }}
        />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/40 to-background/80" />
        <div aria-hidden="true" className="absolute top-1/4 left-1/2 h-[400px] w-[600px] -translate-x-1/2 rounded-full bg-primary/5 blur-[100px]" />
        {/* Option C Editorial Split (Hateem, 28 Dec 2026): sticky
            writer details on the side, article title first, header
            image below the title, then the article body. Reading
            progress bar on top, fade/slide on scroll. */}
        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-20">
          <div className="grid gap-8 lg:grid-cols-[280px_minmax(0,1fr)]">
            <FadeIn>
              <aside className="rounded-2xl border border-dark-border bg-dark-card p-6 lg:sticky lg:top-24">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/20 text-2xl font-black text-primary-text">
                  {post.authorName.charAt(0).toUpperCase()}
                </div>
                <p className="mt-4 text-lg font-bold text-foreground">{post.authorName}</p>
                <p className="text-sm text-primary-text font-medium">{post.category}</p>
                <div className="mt-5 space-y-2 border-t border-dark-border pt-4 text-sm text-muted">
                  <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4" />{formatDate(post.publishedAt)}</p>
                  <p className="flex items-center gap-2"><Clock className="h-4 w-4" />{post.readTime}</p>
                  <p className="flex items-center gap-2"><Eye className="h-4 w-4" />{views} impressions</p>
                </div>
                {post.tags.length > 0 && (
                  <div className="mt-5 flex flex-wrap gap-2 border-t border-dark-border pt-4">
                    {post.tags.filter((tag) => tag !== 'community-submission').map((tag) => (
                      <span key={tag} className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs text-primary-text">{tag}</span>
                    ))}
                  </div>
                )}
                {rich && rich.toc.length > 0 && (
                  <nav className="mt-5 border-t border-dark-border pt-4" aria-label="On this page">
                    <p className="text-sm font-bold text-foreground">On this page</p>
                    <ul className="mt-2 space-y-1.5">
                      {rich.toc.map((item) => (
                        <li key={item.id} className={item.level === 3 ? 'pl-4' : ''}>
                          <a href={`#${item.id}`} className="text-sm text-muted transition-colors hover:text-primary-text">{item.text}</a>
                        </li>
                      ))}
                    </ul>
                  </nav>
                )}
              </aside>
            </FadeIn>

            <FadeIn delay={0.08}>
              <article className="rounded-2xl border border-dark-border bg-dark-card p-6 sm:p-10">
                <span className="text-xs font-semibold uppercase tracking-wider text-primary-text">{post.category}</span>
                <h1 className="mt-2 text-3xl sm:text-4xl font-black leading-tight text-foreground">{post.title}</h1>
                {post.thumbnail && (
                  <div className="mt-6 overflow-hidden rounded-xl border border-dark-border">
                    <img src={post.thumbnail} alt={post.title} className="h-64 w-full object-cover sm:h-80" />
                  </div>
                )}
                <p className="mt-6 border-b border-dark-border pb-6 text-base leading-relaxed text-muted">{post.excerpt}</p>
                <div className="pt-6">
                  {rich ? (
                    <div
                      className="max-w-none leading-[1.85] text-muted [&_a]:text-primary-text [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-primary/60 [&_blockquote]:pl-4 [&_blockquote]:italic [&_h2]:mt-8 [&_h2]:scroll-mt-24 [&_h2]:text-2xl [&_h2]:font-black [&_h2]:text-foreground [&_h3]:mt-6 [&_h3]:scroll-mt-24 [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-foreground [&_img]:my-4 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-xl [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-4 [&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [[&_pre]:bg-black_pre]:bg-ink [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-sm [&_pre]:leading-relaxed [&_pre]:text-green-300 [&_table]:my-4 [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_td]:border [&_td]:border-dark-border [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-dark-border [&_th]:bg-dark-border/20 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-foreground [&_ul]:list-disc [&_ul]:pl-6"
                      dangerouslySetInnerHTML={{ __html: rich.html }}
                    />
                  ) : (
                    <div className="max-w-none">
                      {post.content.split('\n\n').map((para, i) => (
                        <p key={i} className="mb-5 whitespace-pre-wrap leading-[1.85] text-muted">{para}</p>
                      ))}
                    </div>
                  )}
                </div>
                {post.pdfUrl && (
                  <div className="mt-8 overflow-hidden rounded-xl border border-dark-border">
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-dark-border/20 px-4 py-3">
                      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <FileText className="h-4 w-4 text-primary-text" /> Attached PDF
                      </span>
                      <a
                        href={post.pdfUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:bg-primary-dark"
                      >
                        <Download className="h-3.5 w-3.5" /> View / download PDF
                      </a>
                    </div>
                    {/* Theme audit: bg-white is intentional - embedded PDF pages render white. */}
                    <iframe src={post.pdfUrl} title={`PDF for ${post.title}`} className="h-[600px] w-full bg-white" />
                  </div>
                )}
                <div className="mt-10 flex flex-wrap items-center gap-2 border-t border-dark-border pt-6">
                  <Tag className="h-4 w-4 text-muted" />
                  <span className="text-sm text-muted">Written by</span>
                  <span className="text-sm font-semibold text-foreground">{post.authorName}</span>
                </div>
              </article>
            </FadeIn>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
