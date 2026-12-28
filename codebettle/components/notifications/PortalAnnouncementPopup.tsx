'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Megaphone, X } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

interface Announcement {
  enabled: boolean;
  title: string;
  body: string;
  buttonText: string;
  buttonUrl: string;
}

/**
 * Portal announcement popup (Hateem, 28 Dec 2026): when any user
 * opens a portal (student / ambassador / writer / team / teacher /
 * admin - all share PortalLayout), show the announcement once.
 * Dismiss is stored per user per day in localStorage, so it does
 * not repeat the same day/session, and shows again next day while
 * the admin keeps it on. Content + on/off: Admin > Settings.
 * Renders nothing on fetch failure.
 */
export default function PortalAnnouncementPopup({ userId }: { userId: string }) {
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    let cancelled = false;
    const today = new Date().toISOString().slice(0, 10);
    const key = `cb-portal-announcement-dismissed-${userId}`;
    try {
      if (window.localStorage.getItem(key) === today) return;
    } catch {
      // storage blocked - still show once this session
    }
    fetch('/api/portal/announcement')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.announcement?.enabled) return;
        setAnnouncement(data.announcement as Announcement);
        setOpen(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const dismiss = () => {
    setOpen(false);
    try {
      window.localStorage.setItem(
        `cb-portal-announcement-dismissed-${userId}`,
        new Date().toISOString().slice(0, 10),
      );
    } catch {
      // ignore - popup already closed for this session
    }
  };

  return (
    <AnimatePresence>
      {open && announcement && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={announcement.title}
          onClick={dismiss}
        >
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="relative w-full max-w-md rounded-2xl border border-primary/30 bg-dark-card p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={dismiss}
              aria-label="Close announcement"
              className="absolute right-3 top-3 rounded-lg p-1.5 text-muted transition-colors hover:bg-dark-border hover:text-foreground cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15">
              <Megaphone className="h-5 w-5 text-primary-text" />
            </div>
            <h2 className="pr-8 text-lg font-black leading-snug text-foreground">{announcement.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{announcement.body}</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Link
                href={announcement.buttonUrl}
                onClick={dismiss}
                className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-center text-sm font-bold text-ink transition-opacity hover:opacity-90"
              >
                {announcement.buttonText}
              </Link>
              <button
                type="button"
                onClick={dismiss}
                className="rounded-xl border border-dark-border px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-dark-border cursor-pointer"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
