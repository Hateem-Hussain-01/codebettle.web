'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Send } from 'lucide-react';
import ArticleImageUpload from '@/components/ui/ArticleImageUpload';
import BlogRichEditor from '@/components/blog/BlogRichEditor';
import { blogPlainText } from '@/lib/blog-content';

/**
 * Free community blog submission form (Hateem, 28 Dec 2026).
 * Name, email, title, article image, article text with no word
 * limit. Up to 30 percent AI assistance is accepted. Every
 * submission is reviewed by admin before it is published.
 */
export default function SubmitBlogClient() {
  const [form, setForm] = useState({ name: '', email: '', title: '', content: '', website: '' });
  const [image, setImage] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const words = blogPlainText(form.content) ? blogPlainText(form.content).split(/\s+/).length : 0;

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!image) {
      setError('Please choose an article image.');
      return;
    }
    if (!blogPlainText(form.content)) {
      setError('Please write your article text.');
      return;
    }
    setBusy(true);
    try {
      const data = new FormData();
      data.set('name', form.name);
      data.set('email', form.email);
      data.set('title', form.title);
      data.set('content', form.content);
      data.set('website', form.website);
      data.set('image', image);
      const res = await fetch('/api/blog/submit', { method: 'POST', body: data });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Submission failed. Please try again.');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-dark-border bg-dark-card p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-primary-text" />
        <h2 className="mt-4 text-2xl font-black text-foreground">Blog submitted</h2>
        <p className="mt-2 text-muted">
          Thank you. Your article is with our admin team for review. Once approved, it will be
          published on the CodeBettle blog under your name.
        </p>
        <Link href="/blog" className="mt-6 inline-block rounded-lg bg-primary px-6 py-2.5 font-semibold text-ink hover:bg-primary-dark">
          Back to Blog
        </Link>
      </div>
    );
  }

  const inputClass =
    'w-full rounded-lg border border-dark-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-primary';
  const labelClass = 'mb-1 block text-sm font-medium text-foreground';

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-dark-border bg-dark-card p-6 sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Your Name *</span>
          <input required value={form.name} onChange={set('name')} className={inputClass} placeholder="Full name" />
        </label>
        <label className="block">
          <span className={labelClass}>Email *</span>
          <input required type="email" value={form.email} onChange={set('email')} className={inputClass} placeholder="you@example.com" />
        </label>
      </div>
      <label className="block">
        <span className={labelClass}>Article Title *</span>
        <input required value={form.title} onChange={set('title')} className={inputClass} placeholder="Give your article a clear title" />
      </label>
      <div>
        <span className={labelClass}>Article Image *</span>
        <ArticleImageUpload file={image} onChange={setImage} required />
      </div>
      <div>
        <span className={labelClass}>Article Text *</span>
        <BlogRichEditor
          initialHtml=""
          onChange={(html) => setForm((f) => ({ ...f, content: html }))}
          disabled={busy}
        />
        <span className="mt-1 block text-xs text-muted">{words} words - no word limit</span>
      </div>
      {/* Honeypot, hidden from real visitors. */}
      <input value={form.website} onChange={set('website')} className="hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <p className="rounded-lg bg-primary/10 px-4 py-3 text-sm text-muted">
        Writing with AI help is fine: up to <span className="font-semibold text-primary-text">30 percent AI</span> content
        is accepted. Every submission is reviewed by admin before publishing, so keep it original,
        helpful and respectful.
      </p>
      {error && <p className="rounded-lg bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 font-semibold text-ink transition-colors hover:bg-primary-dark disabled:opacity-60"
      >
        <Send className="h-4 w-4" /> {busy ? 'Submitting...' : 'Submit Your Blog'}
      </button>
    </form>
  );
}
