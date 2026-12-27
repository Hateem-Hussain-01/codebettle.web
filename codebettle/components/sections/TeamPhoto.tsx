'use client';

import Image from 'next/image';
import { useState } from 'react';

/**
 * Team member photo with a graceful initials fallback (Hateem,
 * 28 Dec 2026: team images not loading on About).
 *
 * Live photos are Supabase Storage URLs; the raw files are large
 * (the CEO PNG is about 1.3 MB), so a plain <img> left cards blank
 * for seconds on mobile. Supabase-hosted photos now go through
 * next/image (resized + lazy, host already allowed in
 * next.config.ts remotePatterns); any other admin-entered URL keeps
 * a plain lazy <img> so an unconfigured host can never crash the
 * page. If the photo is missing OR fails to load, the initials
 * placeholder shows instead of a broken-image icon.
 */
const SUPABASE_HOST = 'phuzoxshzdfzjvephlhq.supabase.co';

export default function TeamPhoto({
  photoUrl,
  fullName,
  className,
  initialClassName,
  sizes,
}: {
  photoUrl?: string | null;
  fullName: string;
  /** Classes for the photo / placeholder box (aspect + object fit). */
  className: string;
  /** Classes for the initials letter inside the placeholder. */
  initialClassName: string;
  sizes: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!photoUrl || failed) {
    return (
      <div className={`${className} bg-primary/10 flex items-center justify-center`} aria-label={fullName}>
        <span className={`${initialClassName} font-black text-primary-text`}>
          {fullName.charAt(0).toUpperCase()}
        </span>
      </div>
    );
  }
  let isSupabase = false;
  try {
    isSupabase = new URL(photoUrl).hostname === SUPABASE_HOST;
  } catch {
    isSupabase = false;
  }
  if (isSupabase) {
    return (
      <Image
        src={photoUrl}
        alt={fullName}
        width={800}
        height={600}
        sizes={sizes}
        loading="lazy"
        onError={() => setFailed(true)}
        className={className}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl}
      alt={fullName}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
