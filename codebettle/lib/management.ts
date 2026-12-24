/**
 * Success Stories Management - pure helpers (PR #32).
 *
 * No DB, no Next.js imports: unit-testable. Used by the public
 * /success-stories page, the home reviews carousel, the admin
 * management tab, the Reviews admin section and the Navbar Editor.
 */
import type { TeamMemberLevel } from './db/types';

export type { TeamMemberLevel } from './db/types';

// ---------------------------------------------------------------------------
// Team levels. Level ('management' | 'department' | 'trainer') is still
// stored per member (the admin form keeps it), but it is NO LONGER
// used for grouping or ordering anywhere - the About page shows one
// flat list in sortOrder (Eman's 14 Nov 2026 change).
// ---------------------------------------------------------------------------

export function isTeamMemberLevel(value: unknown): value is TeamMemberLevel {
  return value === 'management' || value === 'department' || value === 'trainer';
}

/** Group heading for a level: 'Management', the department name, or 'Trainers'. Used in the admin team list only. */
export function teamLevelLabel(level: TeamMemberLevel, department?: string | null): string {
  if (level === 'management') return 'Management';
  if (level === 'trainer') return 'Trainers';
  const name = department?.trim();
  return name ? name : 'Departments';
}

/** Sort team members by global display order, then id (tiebreak). The About page shows one flat list in exactly this order - no hierarchy grouping (Eman's 14 Nov 2026 change). */
export function compareTeamMembers(
  a: { sortOrder: number; id: string },
  b: { sortOrder: number; id: string },
): number {
  return a.sortOrder - b.sortOrder || a.id.localeCompare(b.id);
}

// ---------------------------------------------------------------------------
// Team card social links (Eman, 16 Nov 2026 - only 2 icons on the card,
// bottom-right, chosen per member in admin). Stored on TeamMember as
// `visibleSocials`: a comma-separated list of up to 2 platform keys, in
// display order. Null/empty = fallback: the first 2 filled links in
// GitHub, LinkedIn, X, Website order.
// ---------------------------------------------------------------------------

/** Social platforms a team member can link (X, LinkedIn, GitHub, Website). */
export type TeamSocialPlatform = 'x' | 'linkedin' | 'github' | 'website';

export const TEAM_SOCIAL_PLATFORMS: readonly TeamSocialPlatform[] = ['x', 'linkedin', 'github', 'website'];

/** Display labels for the admin "Show on card" checkboxes. */
export const TEAM_SOCIAL_LABELS: Record<TeamSocialPlatform, string> = {
  x: 'X',
  linkedin: 'LinkedIn',
  github: 'GitHub',
  website: 'Website',
};

/** Fallback display order when no choice is stored: GitHub, LinkedIn, X, Website. */
export const TEAM_SOCIAL_FALLBACK_ORDER: readonly TeamSocialPlatform[] = ['github', 'linkedin', 'x', 'website'];

/** At most this many social icons show on a team card. */
export const MAX_VISIBLE_SOCIALS = 2;

export function isTeamSocialPlatform(value: unknown): value is TeamSocialPlatform {
  return typeof value === 'string' && (TEAM_SOCIAL_PLATFORMS as readonly string[]).includes(value);
}

/**
 * Lenient parse of the stored comma-separated choice: valid keys only,
 * deduped, in order, at most 2. Anything unusable is dropped - a bad
 * stored value must never break the public card (it falls back).
 */
export function parseVisibleSocials(value: string | null | undefined): TeamSocialPlatform[] {
  if (!value) return [];
  const picked: TeamSocialPlatform[] = [];
  for (const part of value.split(',')) {
    const key = part.trim();
    if (isTeamSocialPlatform(key) && !picked.includes(key)) picked.push(key);
    if (picked.length >= MAX_VISIBLE_SOCIALS) break;
  }
  return picked;
}

/**
 * Strict validation for API input (an array from the admin form, or a
 * comma string). Returns the deduped choice, or an error string when an
 * unknown platform is given or more than 2 are picked.
 */
export function normalizeVisibleSocials(value: unknown): {
  socials: TeamSocialPlatform[];
  error: string | null;
} {
  if (value === undefined || value === null) return { socials: [], error: null };
  const raw: unknown[] = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [value];
  const socials: TeamSocialPlatform[] = [];
  for (const item of raw) {
    const key = typeof item === 'string' ? item.trim() : item;
    if (!isTeamSocialPlatform(key)) return { socials: [], error: `Unknown social platform: ${String(item)}` };
    if (!socials.includes(key)) socials.push(key);
  }
  if (socials.length > MAX_VISIBLE_SOCIALS) {
    return { socials: [], error: 'Pick at most 2 social links to show on the card' };
  }
  return { socials, error: null };
}

/** Serialize a validated choice for storage: comma-joined, or null when nothing is picked. */
export function serializeVisibleSocials(socials: TeamSocialPlatform[]): string | null {
  return socials.length === 0 ? null : socials.join(',');
}

export interface TeamSocialLink {
  platform: TeamSocialPlatform;
  url: string;
}

/**
 * Resolve the social links a team card shows, in display order:
 * Eman's stored choice when one exists, else the first 2 filled links
 * in GitHub, LinkedIn, X, Website order. Only filled URLs are
 * returned, so a member with 1 link shows 1 icon and a member with
 * none shows none - the card then renders no icons row at all.
 */
export function resolveTeamSocials(member: {
  visibleSocials?: string | null;
  xUrl?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  websiteUrl?: string | null;
}): TeamSocialLink[] {
  const urls: Record<TeamSocialPlatform, string | null | undefined> = {
    x: member.xUrl,
    linkedin: member.linkedinUrl,
    github: member.githubUrl,
    website: member.websiteUrl,
  };
  const chosen = parseVisibleSocials(member.visibleSocials);
  const order = chosen.length > 0 ? chosen : TEAM_SOCIAL_FALLBACK_ORDER;
  const links: TeamSocialLink[] = [];
  for (const platform of order) {
    const url = urls[platform];
    if (url && url.trim() !== '') links.push({ platform, url: url.trim() });
    if (links.length >= MAX_VISIBLE_SOCIALS) break;
  }
  return links;
}

/**
 * The member's LinkedIn URL for the icon right of the name on the
 * card and in the details dialog (Hateem, 25 Dec 2026). Null when
 * no URL is filled, so the icon appears automatically once the
 * admin adds one - never invented.
 */
export function teamLinkedInUrl(member: { linkedinUrl?: string | null }): string | null {
  const url = member.linkedinUrl?.trim();
  return url ? url : null;
}

// ---------------------------------------------------------------------------
// Video & Vision layout config (stored as SiteSetting keys, read through
// getSiteSettings(); see lib/services/settings-service.ts).
// ---------------------------------------------------------------------------

export type VideoLayout = 'side-by-side' | 'vertical';
export type VideoPosition = 'video-left' | 'video-right' | 'video-above' | 'video-below';
export type VideoOrientation = 'portrait' | 'landscape';

export interface VideoConfig {
  /** Public video URL, or '' when no video has been uploaded yet. */
  videoUrl: string;
  layout: VideoLayout;
  /** Side-by-side: which side the video is on. Vertical: above/below. */
  position: VideoPosition;
  orientation: VideoOrientation;
}

export const DEFAULT_VIDEO_CONFIG: VideoConfig = {
  videoUrl: '',
  layout: 'side-by-side',
  position: 'video-left',
  orientation: 'portrait',
};

export function isVideoLayout(value: unknown): value is VideoLayout {
  return value === 'side-by-side' || value === 'vertical';
}

export function isVideoPosition(value: unknown): value is VideoPosition {
  return (
    value === 'video-left' ||
    value === 'video-right' ||
    value === 'video-above' ||
    value === 'video-below'
  );
}

export function isVideoOrientation(value: unknown): value is VideoOrientation {
  return value === 'portrait' || value === 'landscape';
}

/**
 * Normalise a stored video config (unknown / partial / invalid values
 * fall back to the defaults, so a bad row can never break the public
 * page). The stored `position` is only meaningful for its layout:
 * a side-by-side layout with a vertical position (video-above) is
 * corrected to video-left, and vice versa.
 */
export function parseVideoConfig(
  input: {
    videoUrl?: unknown;
    layout?: unknown;
    position?: unknown;
    orientation?: unknown;
  } | null | undefined,
): VideoConfig {
  const layout = isVideoLayout(input?.layout) ? input.layout : DEFAULT_VIDEO_CONFIG.layout;
  let position = isVideoPosition(input?.position) ? input.position : DEFAULT_VIDEO_CONFIG.position;
  if (layout === 'side-by-side' && (position === 'video-above' || position === 'video-below')) {
    position = 'video-left';
  }
  if (layout === 'vertical' && (position === 'video-left' || position === 'video-right')) {
    position = 'video-above';
  }
  return {
    videoUrl: typeof input?.videoUrl === 'string' ? input.videoUrl.trim() : '',
    layout,
    position,
    orientation: isVideoOrientation(input?.orientation) ? input.orientation : DEFAULT_VIDEO_CONFIG.orientation,
  };
}

/** CSS aspect class for the video frame. */
export function videoAspectClass(orientation: VideoOrientation): string {
  return orientation === 'landscape' ? 'aspect-video' : 'aspect-[9/16]';
}

// ---------------------------------------------------------------------------
// Stats (3 wide cards on /success-stories, above the stories grid).
// Eman's 13 Nov 2026 change: these are the home page numbers from
// components/sections/StatsSection.tsx (the 4th home stat, 8+ Expert
// Courses, is NOT shown here). An admin can edit them from the
// management tab (stored as settings).
// ---------------------------------------------------------------------------

export interface PageStats {
  activeStudents: string;
  certificatesIssued: string;
  averageRating: string;
}

export const DEFAULT_PAGE_STATS: PageStats = {
  activeStudents: '1500+',
  certificatesIssued: '300+',
  averageRating: '4.8',
};

export const PAGE_STAT_LABELS: Record<keyof PageStats, string> = {
  activeStudents: 'Active Students',
  certificatesIssued: 'Certificates Issued',
  averageRating: 'Average Rating',
};

/** Normalise stored stats: a blank stored value falls back to its default. */
export function parsePageStats(
  input: { activeStudents?: unknown; certificatesIssued?: unknown; averageRating?: unknown } | null | undefined,
): PageStats {
  const pick = (key: keyof PageStats): string => {
    const value = input?.[key];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : DEFAULT_PAGE_STATS[key];
  };
  return {
    activeStudents: pick('activeStudents'),
    certificatesIssued: pick('certificatesIssued'),
    averageRating: pick('averageRating'),
  };
}

// ---------------------------------------------------------------------------
// Load More (stories grid + any paged list): how many items are visible
// after `loads` clicks, starting from `initial`.
// ---------------------------------------------------------------------------

export function visibleCount(total: number, initial: number, loads: number, pageSize = 5): number {
  if (total <= 0) return 0;
  return Math.min(total, initial + loads * pageSize);
}

// ---------------------------------------------------------------------------
// Reorder helpers (admin up/down buttons): move one item one step in an
// already-sorted list. Returns the new order of ids, or null when the
// move is impossible (item missing / already at the edge).
// ---------------------------------------------------------------------------

export function moveItem<T extends { id: string }>(
  items: readonly T[],
  id: string,
  direction: 'up' | 'down',
): T[] | null {
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return null;
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= items.length) return null;
  const next = [...items];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

/** Order values to persist after a reorder: 0, 1, 2, … in list order. */
export function orderValuesAfterMove<T extends { id: string }>(
  items: readonly T[],
  id: string,
  direction: 'up' | 'down',
): { id: string; order: number }[] | null {
  const moved = moveItem(items, id, direction);
  if (!moved) return null;
  return moved.map((item, i) => ({ id: item.id, order: i }));
}

// ---------------------------------------------------------------------------
// Validation (admin forms). Returns an error string, or null when valid.
// ---------------------------------------------------------------------------

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateTeamMember(input: {
  fullName: string;
  designation: string;
  bio?: string | null;
  photoUrl?: string | null;
  xUrl?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  websiteUrl?: string | null;
  visibleSocials?: unknown;
  level?: string;
  department?: string | null;
  sortOrder?: number;
}): string | null {
  if (!input.fullName.trim()) return 'Full name is required';
  if (input.fullName.trim().length > 100) return 'Full name must be 100 characters or fewer';
  if (!input.designation.trim()) return 'Designation is required';
  if (input.designation.trim().length > 100) return 'Designation must be 100 characters or fewer';
  if (input.bio && input.bio.length > 500) return 'Bio must be 500 characters or fewer';
  for (const [field, value] of [
    ['Photo URL', input.photoUrl],
    ['X URL', input.xUrl],
    ['LinkedIn URL', input.linkedinUrl],
    ['GitHub URL', input.githubUrl],
    ['Website URL', input.websiteUrl],
  ] as const) {
    if (value && value.trim() !== '' && !isHttpUrl(value.trim())) {
      return `${field} must be a valid http(s) URL`;
    }
  }
  if (input.level !== undefined && !isTeamMemberLevel(input.level)) {
    return 'Level must be Management, Department or Trainer';
  }
  // The "Show on card" choice: at most 2, each one of the 4 platforms.
  if (input.visibleSocials !== undefined) {
    const { error } = normalizeVisibleSocials(input.visibleSocials);
    if (error) return error;
  }
  if (input.level === 'department' && (!input.department || !input.department.trim())) {
    return 'Department name is required for department-level members';
  }
  if (input.department && input.department.trim().length > 50) {
    return 'Department name must be 50 characters or fewer';
  }
  if (input.sortOrder !== undefined && (!Number.isInteger(input.sortOrder) || input.sortOrder < 0)) {
    return 'Order must be a whole number of 0 or more';
  }
  return null;
}

export function validateStudentReview(input: {
  fullName: string;
  role: string;
  reviewText: string;
  rating?: number;
  photoUrl?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  websiteUrl?: string | null;
  order?: number;
}): string | null {
  if (!input.fullName.trim()) return 'Full name is required';
  if (input.fullName.trim().length > 100) return 'Full name must be 100 characters or fewer';
  if (!input.role.trim()) return 'Role is required';
  if (input.role.trim().length > 100) return 'Role must be 100 characters or fewer';
  if (!input.reviewText.trim()) return 'Review text is required';
  if (input.reviewText.trim().length > 2000) return 'Review text must be 2000 characters or fewer';
  if (input.rating !== undefined && (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)) {
    return 'Rating must be a whole number from 1 to 5';
  }
  for (const [field, value] of [
    ['Photo URL', input.photoUrl],
    ['LinkedIn URL', input.linkedinUrl],
    ['GitHub URL', input.githubUrl],
    ['Website URL', input.websiteUrl],
  ] as const) {
    if (value && value.trim() !== '' && !isHttpUrl(value.trim())) {
      return `${field} must be a valid http(s) URL`;
    }
  }
  if (input.order !== undefined && (!Number.isInteger(input.order) || input.order < 0)) {
    return 'Order must be a whole number of 0 or more';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Navbar config (defaults = the current hardcoded navbar, with the
// /success-stories label Eman's decision: 'Spotlight').
// ---------------------------------------------------------------------------

export interface NavItemLike {
  id: string;
  label: string;
  href: string;
  order: number;
  enabled: boolean;
}

/** Pages the Navbar Editor offers as destinations, plus a custom path. */
export const NAV_DESTINATION_OPTIONS: { href: string; label: string }[] = [
  { href: '/', label: 'Home' },
  { href: '/courses', label: 'Courses' },
  { href: '/instructors', label: 'Instructors' },
  { href: '/blog', label: 'Blog' },
  { href: '/success-stories', label: 'Success Stories (Spotlight)' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export const DEFAULT_NAV_ITEMS: { label: string; href: string }[] = [
  { label: 'Courses', href: '/courses' },
  { label: 'Instructors', href: '/instructors' },
  { label: 'Blog', href: '/blog' },
  { label: 'Spotlight', href: '/success-stories' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];

/**
 * The navbar items to render: enabled DB rows in order, or the
 * hardcoded defaults when the table is empty / the migration has not
 * run yet (fail-safe - the nav never breaks). The mobile menu always
 * includes Home first, matching the current hardcoded mobile list.
 */
export function resolveNavItems(dbItems: NavItemLike[] | null | undefined): { label: string; href: string }[] {
  if (!dbItems || dbItems.length === 0) return [...DEFAULT_NAV_ITEMS];
  return dbItems
    .filter((item) => item.enabled)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((item) => ({ label: item.label, href: item.href }));
}

export function validateNavItem(input: { label: string; href: string; order?: number }): string | null {
  if (!input.label.trim()) return 'Label is required';
  if (input.label.trim().length > 50) return 'Label must be 50 characters or fewer';
  const href = input.href.trim();
  if (!href) return 'Destination is required';
  if (href.startsWith('/')) {
    if (href.includes(' ')) return 'Destination path must not contain spaces';
    return null;
  }
  if (!isHttpUrl(href)) return 'Destination must be a site path (starting with /) or a full http(s) URL';
  return null;
}
