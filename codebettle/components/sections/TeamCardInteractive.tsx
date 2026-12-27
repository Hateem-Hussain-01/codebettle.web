'use client';

import { useCallback, useState, type ReactNode } from 'react';
import type { TeamMember } from '@/lib/db/types';
import TeamMemberDialog from './TeamMemberDialog';

/**
 * Client shell around one server-rendered team card (Hateem,
 * 25 Dec 2026): clicking the card (or pressing Enter/Space on it)
 * opens the member's full details dialog. TeamSection itself stays
 * a server component; only this thin wrapper and the dialog run on
 * the client.
 */
export default function TeamCardInteractive({
  member,
  children,
}: {
  member: TeamMember;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-label={`View full details of ${member.fullName}`}
        onClick={(e) => {
          // Social icon links inside the card navigate; they must
          // not also open the dialog.
          if ((e.target as HTMLElement).closest('a')) return;
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className="h-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 rounded-2xl"
      >
        {children}
      </div>
      {open && <TeamMemberDialog member={member} onClose={close} />}
    </>
  );
}
