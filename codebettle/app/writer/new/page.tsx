'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NewArticlePage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(mode: 'draft' | 'submit') {
    setBusy(true); setError('');
    const form = new FormData();
    form.set('title', title); form.set('content', content); form.set('mode', mode);
    const image = (document.getElementById('article-image') as HTMLInputElement)?.files?.[0];
    if (image) form.set('image', image);
    const res = await fetch('/api/writer/articles', { method: 'POST', body: form });
    setBusy(false);
    if (!res.ok) { setError((await res.json().catch(() => ({}))).error ?? 'Failed. Please try again.'); return; }
    router.push('/writer/dashboard');
  }

  const input = 'w-full rounded-lg border border-dark-border bg-background px-4 py-3 text-foreground outline-none focus:border-primary/60';
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="text-2xl font-black text-foreground">Write Article</h1>
        <p className="text-sm text-muted">No word limit. Up to 30 percent AI assistance is accepted. Admin reviews before publishing.</p>
      </div>
      {error && <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-foreground">{error}</p>}
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Article title" className={input} />
      <label className="block text-sm text-muted">
        Article image (optional)
        <input id="article-image" type="file" accept="image/*" className="mt-2 block w-full text-sm text-muted" />
      </label>
      <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={18} placeholder="Write your article here..." className={input} />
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
