'use client';

/**
 * Visitors analytics beacon (28 Dec 2026).
 *
 * Mounted once in the root layout. On every route change it sends a
 * tiny same-origin POST to /api/visitors with the path and
 * document.referrer; the server classifies source/device/geo and
 * stores the visit. Admin, API and auth paths are skipped here and
 * again on the server. Failures are silent - analytics must never
 * break a page.
 */
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { isExcludedVisitPath } from '@/lib/visitors';

export default function VisitorBeacon() {
  const pathname = usePathname();
  const lastSent = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || isExcludedVisitPath(pathname)) return;
    // React strict-mode double effects and re-renders must not
    // double-count the same page view.
    if (lastSent.current === pathname) return;
    lastSent.current = pathname;

    const payload = JSON.stringify({
      path: pathname,
      referrer: typeof document !== 'undefined' ? document.referrer : '',
    });

    try {
      if (typeof navigator !== 'undefined' && 'sendBeacon' in navigator) {
        const blob = new Blob([payload], { type: 'application/json' });
        if (navigator.sendBeacon('/api/visitors', blob)) return;
      }
      void fetch('/api/visitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      // Analytics is best-effort only.
    }
  }, [pathname]);

  return null;
}
