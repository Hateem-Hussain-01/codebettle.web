'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { REFERRAL_POPUP_AUTO_DISMISS_MS } from '@/lib/referral-popup';

/**
 * Post-signup referral popup (Hateem, 25 Dec 2026).
 *
 * Shown once, on the first landing in the student portal after a
 * signup that carried no referral code (the student layout decides
 * from the cb_ref_popup cookie + no existing attribution). Small
 * card, bottom corner - it never blocks the page. It asks whether
 * an ambassador referred the student and lets them write the
 * referral code here; tracking is by CODE only, never by link.
 *
 * Timing (Hateem's words): the popup stays for 5 seconds, and the
 * cross (X) button at the top closes it before that. One kindness
 * on top: once the student starts typing or focuses the box, the
 * countdown pauses - vanishing mid-code would lose the referral.
 * Applying, dismissing and timing out all retire the popup
 * server-side (cookie cleared), so it never shows again.
 */
export default function ReferralCodePopup() {
  const [visible, setVisible] = useState(true);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const engagedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const retire = useCallback((dismiss: boolean) => {
    setVisible(false);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (dismiss) {
      // Fire and forget: the cookie must die even if this fails, the
      // layout also checks for an existing attribution, and the
      // cookie expires on its own within a week.
      fetch('/api/student/referral-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dismiss: true }),
      }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    timerRef.current = setTimeout(() => {
      if (!engagedRef.current) retire(true);
    }, REFERRAL_POPUP_AUTO_DISMISS_MS);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [retire]);

  const apply = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setError('Write the referral code here, or close this popup.');
      return;
    }
    setApplying(true);
    setError(null);
    try {
      const res = await fetch('/api/student/referral-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? 'This referral code is not valid. Check the code and try again.');
        return;
      }
      toast.success(
        data.alreadyApplied
          ? 'A referral code is already applied to your account.'
          : 'Referral code applied. Welcome to CodeBettle!',
      );
      retire(false);
    } catch {
      setError('Could not apply the code. Please try again.');
    } finally {
      setApplying(false);
    }
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="dialog"
          aria-label="Referral code"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.25 }}
          className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-primary/40 bg-dark-card p-4 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => retire(true)}
            aria-label="Close referral popup"
            className="absolute right-3 top-3 text-muted transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-start gap-3 pr-6">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15">
              <Users className="h-5 w-5 text-primary-text" />
            </span>
            <div>
              <p className="text-sm font-bold text-foreground">Did an ambassador refer you?</p>
              <p className="mt-0.5 text-xs text-muted">
                If you have a referral code, write it here.
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <input
              value={code}
              onChange={(e) => {
                engagedRef.current = true;
                setCode(e.target.value.toUpperCase());
                setError(null);
              }}
              onFocus={() => {
                engagedRef.current = true;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') apply();
              }}
              placeholder="e.g. U5W5GK"
              aria-label="Referral code"
              maxLength={6}
              className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm uppercase tracking-widest text-foreground placeholder:text-muted focus:border-primary/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={apply}
              disabled={applying}
              className="shrink-0 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {applying ? 'Applying...' : 'Apply'}
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
