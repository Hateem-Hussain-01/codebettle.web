'use client';

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import TeamPhoto from './TeamPhoto';
import { Globe, X } from 'lucide-react';
import { GithubIcon, LinkedInIcon } from '@/components/auth/BrandIcons';
import type { TeamMember } from '@/lib/db/types';
import { resolveTeamSocials, teamLinkedInUrl, type TeamSocialPlatform } from '@/lib/management';

/**
 * Full-details dialog for one team member (Hateem, 25 Dec 2026):
 * photo, name, designation, complete bio (no truncation) and social
 * links. Accessible: role dialog, aria-modal, Escape and backdrop
 * click close it, focus moves to the close button on open and
 * returns to the card on close.
 */
export default function TeamMemberDialog({
  member,
  onClose,
}: {
  member: TeamMember;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // LinkedIn renders once, beside the name; keep it out of the
  // bottom socials row so the dialog never shows it twice.
  const socials = resolveTeamSocials(member).filter(
    ({ platform }) => platform !== 'linkedin',
  );
  const linkedinUrl = teamLinkedInUrl(member);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  // Portal to <body>: the card sits inside TiltCard, whose transform
  // makes it the containing block for fixed descendants, so an
  // in-place fixed dialog was trapped inside the card (overlapping
  // the grid) while body scroll stayed locked (Hateem, 28 Dec 2026).
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Theme audit: dark scrim behind the dialog - stays dark in both themes. */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${member.fullName} - ${member.designation}`}
        className="relative w-full max-w-lg bg-dark-card border border-dark-border rounded-2xl elev-3 flex flex-col max-h-[90vh] overflow-hidden"
      >
        <button
          ref={closeRef}
          onClick={onClose}
          aria-label="Close details"
          className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-dark-border bg-dark-card/85 text-foreground backdrop-blur-sm transition-colors hover:bg-dark-card cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <TeamPhoto
          photoUrl={member.photoUrl}
          fullName={member.fullName}
          className="w-full aspect-[16/10] object-cover object-[center_12%]"
          initialClassName="text-7xl"
          sizes="(max-width: 640px) 100vw, 512px"
        />
        <div className="overflow-y-auto p-6">
          <h3 className="text-2xl font-bold text-foreground leading-tight flex items-center gap-2">
            <span className="min-w-0">{member.fullName}</span>
            {linkedinUrl && (
              <a
                href={linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${member.fullName} on LinkedIn`}
                className="shrink-0 text-muted hover:text-primary-text transition-colors"
              >
                <LinkedInIcon className="w-5 h-5" />
              </a>
            )}
          </h3>
          <p className="text-sm text-primary-text font-medium mt-1">{member.designation}</p>
          {member.bio && (
            <p className="text-sm text-muted leading-relaxed mt-4 whitespace-pre-line">{member.bio}</p>
          )}
          {socials.length > 0 && (
            <div className="mt-6 flex items-center gap-3 border-t border-dark-border pt-4">
              {socials.map(({ platform, url }) => (
                <DialogSocialLink key={platform} platform={platform} url={url} fullName={member.fullName} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function DialogSocialLink({
  platform,
  url,
  fullName,
}: {
  platform: TeamSocialPlatform;
  url: string;
  fullName: string;
}) {
  const label =
    platform === 'x'
      ? `${fullName} on X`
      : platform === 'github'
        ? `${fullName} on GitHub`
        : `${fullName}'s website`;
  if (platform === 'x') {
    return (
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} className="text-muted hover:text-foreground font-black text-base leading-none">X</a>
    );
  }
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={label} className="text-muted hover:text-foreground">
      {platform === 'github' ? (
        <GithubIcon className="w-5 h-5" />
      ) : (
        <Globe className="w-5 h-5" />
      )}
    </a>
  );
}
