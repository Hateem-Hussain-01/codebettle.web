'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import ArticleImageUpload from '@/components/ui/ArticleImageUpload';
import BlogRichEditor from '@/components/blog/BlogRichEditor';
import { blogPlainText } from '@/lib/blog-content';

/** Writer new/edit article form with the rich editor (Hateem, 28 Dec 2026). */
export default function WriterArticleForm({
  articleId, initialTitle = '', initialContent = '',
}: {
  articleId?: string;
  initialTitle?: string;
  initialContent?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [content, setContent] = useState(initialContent);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [image, setImage] = useState<File | null>(null);
  const words = blogPlainText(content) ? blogPlainText(content).split(/\s+/).length : 0;

  async function submit(mode: 'draft' | 'submit') {
    if (!title.trim()) { setError('Article title is required'); return; }
    if (!blogPlainText(content)) { setError('Article text is required'); return; }
    setBusy(true); setError('');
    const form = new FormData();
    form.set('title', title); form.set('content', content); form.set('mode', mode);
    if (image) form.set('image', image);
    const res = await fetch(
      articleId ? `/api/writer/articles/${articleId}` : '/api/writer/articles',
      { method: articleId ? 'PATCH' : 'POST', body: form },
    );
    setBusy(false);
    if (!res.ok) { setError((await res.json().catch(() => ({}))).error ?? 'Failed. Please try again.'); return; }
    router.push('/writer/dashboard');
    router.refresh();
  }

  const input = 'w-full rounded-lg border border-dark-border bg-background px-4 py-3 text-foreground outline-none focus:border-primary/60';
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-black text-foreground">{articleId ? 'Edit Article' : 'Write Article'}</h1>
        <p className="text-sm text-muted">No word limit. Up to 30 percent AI assistance is accepted. Admin reviews before publishing.</p>
      </div>
      {error && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-foreground">{error}</p>}
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Article title" className={input} />
      <div>
        <span className="mb-2 block text-sm text-muted">Article image {articleId ? '(choose only to replace it)' : '(optional)'}</span>
        <ArticleImageUpload file={image} onChange={setImage} />
      </div>
      <div>
        <span className="mb-2 block text-sm text-muted">Article</span>
        <BlogRichEditor initialHtml={initialContent} onChange={setContent} disabled={busy} />
        <span className="mt-1 block text-xs text-muted">{words} words - no word limit</span>
      </div>
      <div className="flex flex-wrap gap-3">
        <button disabled={busy} onClick={() => submit('submit')} className="rounded-lg bg-primary px-6 py-3 font-semibold text-ink hover:bg-primary-dark disabled:opacity-60">
          Submit for approval
        </button>
        <button disabled={busy} onClick={() => submit('draft')} className="rounded-lg border border-dark-border px-6 py-3 font-semibold text-foreground hover:border-primary/50 disabled:opacity-60">
          Save draft
        </button>
      </div>
    </div>
  );
}
