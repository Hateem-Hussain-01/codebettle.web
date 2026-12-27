'use client';
import { useEffect } from 'react';

/** Records one impression on open, and a full read at 80 percent scroll. */
export default function ArticleViewBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    const send = (fullRead: boolean) => {
      fetch('/api/blog/view', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, fullRead }), keepalive: true,
      }).catch(() => {});
    };
    send(false);
    let done = false;
    const onScroll = () => {
      if (done) return;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max > 0 && window.scrollY / max >= 0.8) { done = true; send(true); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [slug]);
  return null;
}
