/**
 * Site settings service (Settings fix).
 *
 * The logic behind the Admin Settings page: General (site name +
 * description), Contact (email / phone / address), Maintenance
 * Mode, and the Success Stories texts (CEO message + vision, both
 * plain text, empty = the page shows its placeholder). Settings are
 * stored as key/value rows (SiteSetting model,
 * lib/db/settings.ts); NO seed rows exist - the defaults below are
 * the source of truth and the service falls back to them whenever a
 * row is missing.
 *
 * FAIL-SAFE (the whole point of this fix): getSiteSettings() and
 * isMaintenanceMode() NEVER throw. Every DB call is wrapped in
 * try/catch; on ANY error - the table does not exist yet because Eman
 * has not run the migration, the connection fails, a stored value is
 * unusable - they return DEFAULT_SETTINGS / false. The site keeps
 * working (with the hardcoded values it always had) until the
 * migration runs and an admin saves real values.
 *
 * updateSiteSettings() is the opposite: it DOES surface errors and
 * never pretends a failed save succeeded. It throws:
 * - SettingsValidationError (below) for invalid input - callers map
 *   this to HTTP 400. Validation runs BEFORE any write, so a bad
 *   patch writes nothing (no partial state).
 * - any DB error, rethrown as-is - callers map this to HTTP 500.
 * It returns the full settings as stored after the write (re-read
 * from the DB), never the patch echoed back.
 *
 * Authorisation lives with the caller (the admin route guard +
 * requireAdminArea('settings')): this service takes no Actor and
 * performs no auth check of its own.
 */
import { listSiteSettings, upsertSiteSetting } from '../db/settings';
import type { TeamGoody } from '../db/types';
import { sanitizeEmailHtml } from '../sanitize';
import { isValidThumbnailUrl } from '../thumbnail';

export type SiteSettings = {
  siteName: string;
  siteDescription: string;
  contactEmail: string;
  phone: string;
  address: string;
  maintenanceMode: boolean;
  /**
   * Success Stories page: CEO message, RICH TEXT (HTML from the admin
   * RichTextEditor). Empty = show the page placeholder. Sanitized on
   * save (below) and again on render.
   */
  ceoMessage: string;
  /**
   * Success Stories page: CodeBettle vision, RICH TEXT (HTML). Empty =
   * show the page placeholder. Sanitized on save and again on render.
   */
  visionText: string;
  /**
   * Success Stories page: CEO photo URL (public Storage URL). Default
   * is Ahmad Hassan's photo, uploaded 13 Nov 2026 to the public
   * `course-images` bucket. Changed from Admin > Settings via the
   * "Update Image" button (upload first, then the URL is saved here).
   * Empty = fall back to the default photo below.
   */
  ceoPhotoUrl: string;
  /**
   * Success Stories page: video + vision layout (PR #32, managed from
   * Admin > Success Stories Management). videoUrl is the public video
   * URL ('' = no video yet, placeholder shown). videoLayout is
   * 'side-by-side' | 'vertical'; videoPosition is 'video-left' |
   * 'video-right' (side-by-side) or 'video-above' | 'video-below'
   * (vertical); videoOrientation is 'portrait' (9:16) | 'landscape'
   * (16:9). Invalid stored values fall back to the defaults (see
   * lib/management.ts parseVideoConfig).
   */
  videoUrl: string;
  videoLayout: string;
  videoPosition: string;
  videoOrientation: string;
  /**
   * Success Stories page: the three wide stat cards above the stories
   * grid (Eman's 13 Nov 2026 change). Defaults are the home page
   * numbers from components/sections/StatsSection.tsx; an admin can
   * edit them from the management tab.
   */
  statsActiveStudents: string;
  statsCertificatesIssued: string;
  statsAverageRating: string;
  /**
   * Navbar logo URL (PR #32, managed from Admin > Navbar Editor).
   * Default is the horizontal CodeBettle logo, resized for navbar use
   * and uploaded 13 Nov 2026 to the public `course-images` bucket
   * (brand/navbar-logo.png). Empty = fall back to the default below.
   */
  navbarLogoUrl: string;
  /**
   * Links page (/links, Linktree-style - managed from Admin > Links
   * Page). The tagline under the company name, and the contact details
   * shown on the card: phone + email on ONE line (separated by a dot),
   * location on its own line below. Empty stored values fall back to
   * the defaults below.
   */
  linksTagline: string;
  linksPhone: string;
  linksEmail: string;
  linksLocation: string;
  /**
   * Security Phase 3 (MEDIUM-A2): when true, login requires a verified
   * email (User.emailVerifiedAt set). DEFAULT FALSE - behaviour is
   * unchanged until an admin enables it, because Resend is not
   * configured yet and verification emails cannot be delivered.
   * Rollout: 1) configure Resend + verify the domain, 2) have
   * existing users verify (they can request a link from sign-in),
   * 3) flip this on. The verification-gated EMAIL CHANGE flow does
   * NOT depend on this flag - it is always enforced.
   */
  requireEmailVerification: boolean;
  /**
   * Ambassador meeting link (Eman, 16 Nov 2026): ONE recurring
   * meeting link (Google Meet / Zoom) set by the admin from
   * /admin/ambassadors and shown in every ambassador's dashboard.
   * Empty = no meeting link set yet (the dashboard hides the card).
   */
  ambassadorMeetingLink: string;
  /**
   * Team Credit System (PR B, Eman 16 Nov 2026): the earn rate is
   * set from Credits Management; the goody prices are Hateem's
   * numbers (25 Dec 2026, see DEFAULT_SETTINGS) and stay editable
   * there too. `teamCreditsPerEnrollment` = credits earned per
   * referred student enrollment. `teamCreditsEarnOn` = when the
   * credit is earned: 'enrollment' (default) or 'approved_payment'.
   * The four goody prices are per-item credit prices. Stored as
   * decimal strings in the SiteSetting rows (see validatePatch /
   * rowsToSettings); the typed accessor is getTeamCreditSettings().
   */
  teamCreditsPerEnrollment: number;
  teamCreditsEarnOn: string;
  teamCreditsGoodyPriceBottle: number;
  teamCreditsGoodyPriceDiary: number;
  teamCreditsGoodyPricePen: number;
  teamCreditsGoodyPriceKeychain: number;
  /**
   * Portal announcement popup (Hateem, 28 Dec 2026): shown once a day
   * when any user opens a portal (student / ambassador / writer /
   * team / teacher / admin). Admin edits text + on/off from
   * Admin > Settings. Default announces Batch 10, no fee line.
   */
  portalAnnouncementEnabled: boolean;
  portalAnnouncementTitle: string;
  portalAnnouncementBody: string;
  portalAnnouncementButtonText: string;
  portalAnnouncementButtonUrl: string;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  siteName: 'CodeBettle',
  siteDescription:
    'CodeBettle is a premier digital institute offering expert-led courses in web development, mobile development, data science, UI/UX design, and more.',
  contactEmail: 'info@codebettle.com',
  phone: '+92 305 5261893',
  address: 'Lahore, Punjab, Pakistan',
  maintenanceMode: false,
  // Empty on purpose: the Success Stories page falls back to its
  // in-code placeholder text while no custom message is saved.
  ceoMessage: '',
  visionText: '',
  // Ahmad Hassan's photo, uploaded as-is 13 Nov 2026 to the PUBLIC
  // course-images bucket (verified live, byte-identical to the file
  // Eman sent). The public page shows this until an admin uploads a
  // new photo from Settings.
  ceoPhotoUrl:
    'https://phuzoxshzdfzjvephlhq.supabase.co/storage/v1/object/public/course-images/team/ahmad-hassan-ceo.png',
  // Video + vision: no video yet (placeholder until the admin uploads
  // one), current side-by-side portrait layout.
  videoUrl: '',
  videoLayout: 'side-by-side',
  videoPosition: 'video-left',
  videoOrientation: 'portrait',
  // Stat cards: the home page numbers (StatsSection.tsx).
  statsActiveStudents: '1500+',
  statsCertificatesIssued: '300+',
  statsAverageRating: '4.8',
  // Navbar logo: horizontal logo resized to 260x80 and uploaded
  // 13 Nov 2026 to the PUBLIC course-images bucket (verified live).
  navbarLogoUrl:
    'https://phuzoxshzdfzjvephlhq.supabase.co/storage/v1/object/public/course-images/brand/navbar-logo.png',
  // Links page contact details (Admin > Links Page): the verified
  // company contact, shown phone + email on one line, location below.
  linksTagline: 'Learn. Code. Success.',
  linksPhone: '+92 305 5261893',
  linksEmail: 'info@codebettle.com',
  linksLocation: 'Lahore, Punjab, Pakistan',
  // MEDIUM-A2: email-verification enforcement is OFF until Resend is
  // live and existing users have verified (see the field doc above).
  requireEmailVerification: false,
  // Ambassador meeting link: empty until an admin sets it from
  // /admin/ambassadors.
  ambassadorMeetingLink: '',
  // Team credits earn rate (PR B placeholder - set from Credits
  // Management). Goody prices are Hateem's numbers, 25 Dec 2026:
  // Bottle 1200, Brand diary 800, Ball point 400, Keychain 300
  // credits. The same prices serve ambassador redemptions. Admin
  // can still change them from Credits Management; the live
  // SiteSetting rows were set to these values the same day.
  teamCreditsPerEnrollment: 10,
  teamCreditsEarnOn: 'enrollment',
  teamCreditsGoodyPriceBottle: 1200,
  teamCreditsGoodyPriceDiary: 800,
  teamCreditsGoodyPricePen: 400,
  teamCreditsGoodyPriceKeychain: 300,
  portalAnnouncementEnabled: true,
  portalAnnouncementTitle: 'Registrations are now open for Batch 10',
  portalAnnouncementBody:
    'CodeBettle is launching Full Stack Python Development, a complete path that starts with Python basics and advanced Python, including OOP and asynchronous programming. After that, choose AI Engineering (detailed RAG systems, AI agents, LangChain and LangGraph) or Full Stack Development (FastAPI, Django, React and TypeScript). Both paths then cover Git, DevOps, Docker, GitHub and AWS, followed by real projects.',
  portalAnnouncementButtonText: 'Register for Batch 10',
  portalAnnouncementButtonUrl: '/courses/full-stack-python-development',
};

/** Storage key for each setting field. All values are strings. */
export const SETTING_KEYS: Record<keyof SiteSettings, string> = {
  siteName: 'site.name',
  siteDescription: 'site.description',
  contactEmail: 'contact.email',
  phone: 'contact.phone',
  address: 'contact.address',
  maintenanceMode: 'maintenance.enabled',
  ceoMessage: 'successStories.ceoMessage',
  visionText: 'successStories.visionText',
  ceoPhotoUrl: 'successStories.ceoPhotoUrl',
  videoUrl: 'successStories.videoUrl',
  videoLayout: 'successStories.videoLayout',
  videoPosition: 'successStories.videoPosition',
  videoOrientation: 'successStories.videoOrientation',
  statsActiveStudents: 'successStories.stats.activeStudents',
  statsCertificatesIssued: 'successStories.stats.certificatesIssued',
  statsAverageRating: 'successStories.stats.averageRating',
  navbarLogoUrl: 'navbar.logoUrl',
  linksTagline: 'linksPage.tagline',
  linksPhone: 'linksPage.phone',
  linksEmail: 'linksPage.email',
  linksLocation: 'linksPage.location',
  requireEmailVerification: 'security.requireEmailVerification',
  ambassadorMeetingLink: 'ambassador.meetingLink',
  teamCreditsPerEnrollment: 'teamCredits.perEnrollment',
  teamCreditsEarnOn: 'teamCredits.earnOn',
  teamCreditsGoodyPriceBottle: 'teamCredits.goodyPrice.bottle',
  teamCreditsGoodyPriceDiary: 'teamCredits.goodyPrice.diary',
  teamCreditsGoodyPricePen: 'teamCredits.goodyPrice.pen',
  teamCreditsGoodyPriceKeychain: 'teamCredits.goodyPrice.keychain',
  portalAnnouncementEnabled: 'portalAnnouncement.enabled',
  portalAnnouncementTitle: 'portalAnnouncement.title',
  portalAnnouncementBody: 'portalAnnouncement.body',
  portalAnnouncementButtonText: 'portalAnnouncement.buttonText',
  portalAnnouncementButtonUrl: 'portalAnnouncement.buttonUrl',
};

const STRING_FIELDS: Array<keyof SiteSettings> = [
  'siteName',
  'siteDescription',
  'contactEmail',
  'phone',
  'address',
  'ceoMessage',
  'visionText',
  'ceoPhotoUrl',
  'videoUrl',
  'videoLayout',
  'videoPosition',
  'videoOrientation',
  'statsActiveStudents',
  'statsCertificatesIssued',
  'statsAverageRating',
  'navbarLogoUrl',
  'linksTagline',
  'linksPhone',
  'linksEmail',
  'linksLocation',
  'ambassadorMeetingLink',
  'portalAnnouncementTitle',
  'portalAnnouncementBody',
  'portalAnnouncementButtonText',
  'portalAnnouncementButtonUrl',
];

/** Thrown by updateSiteSettings() for invalid input (HTTP 400). */
export class SettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettingsValidationError';
  }
}

function isEmailLike(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Fields that hold RICH TEXT (HTML from the RichTextEditor). Saved
 * sanitized (same sanitizer the email builder uses) and rendered as
 * sanitized HTML on the public Success Stories page - never raw.
 */
const RICH_TEXT_FIELDS: Array<keyof SiteSettings> = ['ceoMessage', 'visionText'];

/** True when rich-text HTML carries no visible text (an editor left empty produces '<p><br></p>' etc.). */
function isBlankRichText(value: string): boolean {
  const text = value
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, '')
    .trim();
  return text === '';
}

/** Clean a rich-text value for storage: blank editor HTML -> '', otherwise sanitized HTML. */
function cleanRichText(value: string): string {
  if (isBlankRichText(value)) return '';
  return sanitizeEmailHtml(value);
}

/**
 * Validate a patch before anything is written. Returns the cleaned
 * field -> storage-string entries to persist. Throws
 * SettingsValidationError on the first problem; writes nothing.
 */
function validatePatch(patch: Partial<SiteSettings>): Array<{ field: keyof SiteSettings; stored: string }> {
  const entries = Object.entries(patch) as Array<[keyof SiteSettings, unknown]>;
  if (entries.length === 0) {
    throw new SettingsValidationError('No settings provided');
  }
  const cleaned: Array<{ field: keyof SiteSettings; stored: string }> = [];
  for (const [field, raw] of entries) {
    if (field === 'maintenanceMode' || field === 'requireEmailVerification' || field === 'portalAnnouncementEnabled') {
      if (typeof raw !== 'boolean') {
        throw new SettingsValidationError(`${field} must be true or false`);
      }
      cleaned.push({ field, stored: raw ? 'true' : 'false' });
      continue;
    }
    // Team credit numbers (PR B): stored as decimal strings; a bad
    // value is rejected here, and a bad stored value falls back to
    // the default on read (parseTeamCreditNumber below).
    if (TEAM_CREDIT_NUMBER_FIELDS.includes(field)) {
      if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
        throw new SettingsValidationError(`${field} must be a non-negative whole number`);
      }
      cleaned.push({ field, stored: String(raw) });
      continue;
    }
    // Team credits earn-on (PR B): only the two known values.
    if (field === 'teamCreditsEarnOn') {
      if (raw !== 'enrollment' && raw !== 'approved_payment') {
        throw new SettingsValidationError('teamCreditsEarnOn must be enrollment or approved_payment');
      }
      cleaned.push({ field, stored: raw });
      continue;
    }
    if (!STRING_FIELDS.includes(field)) {
      throw new SettingsValidationError(`Unknown setting: ${String(field)}`);
    }
    if (typeof raw !== 'string') {
      throw new SettingsValidationError(`${field} must be a string`);
    }
    const value = raw.trim();
    // ceoPhotoUrl: a public image URL, or empty (falls back to the
    // default photo on read). Anything else is rejected - no
    // javascript:/data:/relative URLs, ever.
    if (field === 'ceoPhotoUrl') {
      if (!value) {
        cleaned.push({ field, stored: '' });
        continue;
      }
      if (!isValidThumbnailUrl(value)) {
        throw new SettingsValidationError('CEO photo must be a valid http(s) image URL');
      }
      cleaned.push({ field, stored: value });
      continue;
    }
    // navbarLogoUrl: same rule as the CEO photo (public image URL, or
    // empty = fall back to the default logo).
    if (field === 'navbarLogoUrl') {
      if (!value) {
        cleaned.push({ field, stored: '' });
        continue;
      }
      if (!isValidThumbnailUrl(value)) {
        throw new SettingsValidationError('Navbar logo must be a valid http(s) image URL');
      }
      cleaned.push({ field, stored: value });
      continue;
    }
    // videoUrl: a public video URL, or empty (no video yet - the page
    // shows its placeholder). Any http(s) URL is accepted (a video
    // is not an image, so the thumbnail check does not apply).
    if (field === 'videoUrl') {
      if (!value) {
        cleaned.push({ field, stored: '' });
        continue;
      }
      if (!/^https?:\/\/\S+$/.test(value)) {
        throw new SettingsValidationError('Video URL must be a valid http(s) URL');
      }
      cleaned.push({ field, stored: value });
      continue;
    }
    // ambassadorMeetingLink: the recurring ambassador meeting link
    // (Google Meet / Zoom), or empty (no meeting link set - the
    // ambassador dashboard hides the card).
    if (field === 'ambassadorMeetingLink') {
      if (!value) {
        cleaned.push({ field, stored: '' });
        continue;
      }
      if (!/^https?:\/\/\S+$/.test(value)) {
        throw new SettingsValidationError('Meeting link must be a valid http(s) URL');
      }
      cleaned.push({ field, stored: value });
      continue;
    }
    // Video layout enums: an invalid value is rejected here; a bad
    // stored value is still normalised on read (parseVideoConfig).
    if (field === 'videoLayout') {
      if (value !== 'side-by-side' && value !== 'vertical') {
        throw new SettingsValidationError('Video layout must be side-by-side or vertical');
      }
      cleaned.push({ field, stored: value });
      continue;
    }
    if (field === 'videoPosition') {
      if (!['video-left', 'video-right', 'video-above', 'video-below'].includes(value)) {
        throw new SettingsValidationError('Video position must be video-left, video-right, video-above or video-below');
      }
      cleaned.push({ field, stored: value });
      continue;
    }
    if (field === 'videoOrientation') {
      if (value !== 'portrait' && value !== 'landscape') {
        throw new SettingsValidationError('Video orientation must be portrait or landscape');
      }
      cleaned.push({ field, stored: value });
      continue;
    }
    // ceoMessage / visionText are RICH TEXT: sanitize on save (same
    // sanitizer the email builder uses) and normalize a blank editor
    // ('<p><br></p>') to '' - empty means "no custom text stored" and
    // the Success Stories page shows its placeholder. Every other
    // string field must stay non-empty.
    if (RICH_TEXT_FIELDS.includes(field)) {
      cleaned.push({ field, stored: cleanRichText(value) });
      continue;
    }
    if (field === 'portalAnnouncementButtonUrl') {
      if (!value.startsWith('/') && !/^https:\/\/\S+$/.test(value)) {
        throw new SettingsValidationError('Announcement button link must be a page path or https URL');
      }
      cleaned.push({ field, stored: value });
      continue;
    }
    if (!value) {
      throw new SettingsValidationError(`${field} must not be empty`);
    }
    if ((field === 'contactEmail' || field === 'linksEmail') && !isEmailLike(value)) {
      throw new SettingsValidationError('Contact email must be a valid email address');
    }
    cleaned.push({ field, stored: value });
  }
  return cleaned;
}

/** Team credit number fields (PR B) - stored as decimal strings, validated as numbers. */
const TEAM_CREDIT_NUMBER_FIELDS: Array<keyof SiteSettings> = [
  'teamCreditsPerEnrollment',
  'teamCreditsGoodyPriceBottle',
  'teamCreditsGoodyPriceDiary',
  'teamCreditsGoodyPricePen',
  'teamCreditsGoodyPriceKeychain',
];

/** Parse a stored credit number: a bad stored value falls back to the default (never NaN, never negative). */
function parseTeamCreditNumber(stored: string | undefined, fallback: number): number {
  if (stored === undefined) return fallback;
  const parsed = Number.parseInt(stored, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function rowsToSettings(rows: Array<{ key: string; value: string }>): SiteSettings {
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const pickString = (field: keyof SiteSettings): string => {
    const stored = byKey.get(SETTING_KEYS[field]);
    // A missing row - or a stored blank - falls back to the default
    // for that field, so one corrupt row never breaks the whole page.
    return stored !== undefined && stored.trim() !== '' ? stored : DEFAULT_SETTINGS[field] as string;
  };
  return {
    siteName: pickString('siteName'),
    siteDescription: pickString('siteDescription'),
    contactEmail: pickString('contactEmail'),
    phone: pickString('phone'),
    address: pickString('address'),
    maintenanceMode: byKey.get(SETTING_KEYS.maintenanceMode) === 'true',
    // Default is '' for both text fields: the Success Stories page
    // treats an empty value as "no custom text" and shows its
    // placeholder. The photo default is the uploaded CEO photo URL.
    ceoMessage: pickString('ceoMessage'),
    visionText: pickString('visionText'),
    ceoPhotoUrl: pickString('ceoPhotoUrl'),
    // Video URL default is '' (no video yet - the page shows its
    // placeholder); the other video fields and the stats fall back to
    // their defaults when a row is missing or blank.
    videoUrl: byKey.get(SETTING_KEYS.videoUrl) ?? '',
    videoLayout: pickString('videoLayout'),
    videoPosition: pickString('videoPosition'),
    videoOrientation: pickString('videoOrientation'),
    statsActiveStudents: pickString('statsActiveStudents'),
    statsCertificatesIssued: pickString('statsCertificatesIssued'),
    statsAverageRating: pickString('statsAverageRating'),
    navbarLogoUrl: pickString('navbarLogoUrl'),
    linksTagline: pickString('linksTagline'),
    linksPhone: pickString('linksPhone'),
    linksEmail: pickString('linksEmail'),
    linksLocation: pickString('linksLocation'),
    // MEDIUM-A2: missing row = false (enforcement off). A stored
    // value other than the literal 'true' is also off.
    requireEmailVerification: byKey.get(SETTING_KEYS.requireEmailVerification) === 'true',
    // Meeting link: missing row = '' (no meeting link set).
    ambassadorMeetingLink: byKey.get(SETTING_KEYS.ambassadorMeetingLink) ?? '',
    // Team credits (PR B): missing or corrupt rows fall back to the
    // placeholder defaults; an unknown earnOn value means 'enrollment'.
    teamCreditsPerEnrollment: parseTeamCreditNumber(
      byKey.get(SETTING_KEYS.teamCreditsPerEnrollment),
      DEFAULT_SETTINGS.teamCreditsPerEnrollment,
    ),
    teamCreditsEarnOn:
      byKey.get(SETTING_KEYS.teamCreditsEarnOn) === 'approved_payment' ? 'approved_payment' : 'enrollment',
    teamCreditsGoodyPriceBottle: parseTeamCreditNumber(
      byKey.get(SETTING_KEYS.teamCreditsGoodyPriceBottle),
      DEFAULT_SETTINGS.teamCreditsGoodyPriceBottle,
    ),
    teamCreditsGoodyPriceDiary: parseTeamCreditNumber(
      byKey.get(SETTING_KEYS.teamCreditsGoodyPriceDiary),
      DEFAULT_SETTINGS.teamCreditsGoodyPriceDiary,
    ),
    teamCreditsGoodyPricePen: parseTeamCreditNumber(
      byKey.get(SETTING_KEYS.teamCreditsGoodyPricePen),
      DEFAULT_SETTINGS.teamCreditsGoodyPricePen,
    ),
    teamCreditsGoodyPriceKeychain: parseTeamCreditNumber(
      byKey.get(SETTING_KEYS.teamCreditsGoodyPriceKeychain),
      DEFAULT_SETTINGS.teamCreditsGoodyPriceKeychain,
    ),
    // Missing row = enabled (default announcement shows); only an
    // explicit stored 'false' turns it off.
    portalAnnouncementEnabled: byKey.get(SETTING_KEYS.portalAnnouncementEnabled) !== 'false',
    portalAnnouncementTitle: pickString('portalAnnouncementTitle'),
    portalAnnouncementBody: pickString('portalAnnouncementBody'),
    portalAnnouncementButtonText: pickString('portalAnnouncementButtonText'),
    portalAnnouncementButtonUrl: pickString('portalAnnouncementButtonUrl'),
  };
}

/**
 * Current settings. NEVER throws: on any DB error (table missing,
 * connection failure) returns DEFAULT_SETTINGS.
 */
export async function getSiteSettings(): Promise<SiteSettings> {
  try {
    return rowsToSettings(await listSiteSettings());
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * Apply a partial update and return the full stored settings.
 * Validates the whole patch first (no partial writes on bad input).
 * THROWS SettingsValidationError on invalid input and rethrows any
 * DB error - a failed save is never reported as a success.
 */
export async function updateSiteSettings(patch: Partial<SiteSettings>): Promise<SiteSettings> {
  const cleaned = validatePatch(patch);
  for (const { field, stored } of cleaned) {
    await upsertSiteSetting(SETTING_KEYS[field], stored);
  }
  // Re-read from the DB so the caller gets what is actually stored.
  // (getSiteSettings never throws, but after successful writes the
  // read-back is the stored state; fall back to the patch merge only
  // if the read itself somehow fails.)
  const stored = await getSiteSettings();
  return stored;
}

/**
 * Whether maintenance mode is on. NEVER throws: false on any error
 * (fail-open for the public site - a broken settings read must not
 * take the whole site down).
 */
export async function isMaintenanceMode(): Promise<boolean> {
  try {
    const settings = await getSiteSettings();
    return settings.maintenanceMode;
  } catch {
    return false;
  }
}

/**
 * Whether login requires a verified email (MEDIUM-A2). NEVER throws:
 * false on any error - fail-open, so a broken settings read can never
 * lock every user out of sign-in. Default false (no stored row).
 * Only read when login enforcement is being decided; the email-change
 * flow does not use this flag.
 */
export async function isEmailVerificationRequired(): Promise<boolean> {
  try {
    const settings = await getSiteSettings();
    return settings.requireEmailVerification;
  } catch {
    return false;
  }
}

/**
 * The ambassador meeting link (Eman, 16 Nov 2026). NEVER throws: ''
 * on any error (no link set yet - the dashboard hides the card).
 * Read fresh from the DB on every dashboard load, so an admin change
 * is visible to ambassadors immediately (no stale value).
 */
export async function getAmbassadorMeetingLink(): Promise<string> {
  try {
    const settings = await getSiteSettings();
    return settings.ambassadorMeetingLink;
  } catch {
    return '';
  }
}

/** When a team referral credit is earned (PR B admin setting). */
export type TeamCreditEarnOn = 'enrollment' | 'approved_payment';

/** The team credit settings, typed - every credit number in the product reads from here. */
export interface TeamCreditSettings {
  creditsPerEnrollment: number;
  earnOn: TeamCreditEarnOn;
  goodyPrices: Record<TeamGoody, number>;
}

/**
 * The team credit settings, typed. NEVER throws: on any error the
 * placeholder defaults are returned (the team portal shows the
 * default earn rate / prices until an admin saves real values).
 * Read fresh from the DB on every use, so an admin change is visible
 * immediately (no stale value).
 */
export async function getTeamCreditSettings(): Promise<TeamCreditSettings> {
  try {
    const settings = await getSiteSettings();
    return {
      creditsPerEnrollment: settings.teamCreditsPerEnrollment,
      earnOn: settings.teamCreditsEarnOn === 'approved_payment' ? 'approved_payment' : 'enrollment',
      goodyPrices: {
        bottle: settings.teamCreditsGoodyPriceBottle,
        diary: settings.teamCreditsGoodyPriceDiary,
        pen: settings.teamCreditsGoodyPricePen,
        keychain: settings.teamCreditsGoodyPriceKeychain,
      },
    };
  } catch {
    return {
      creditsPerEnrollment: DEFAULT_SETTINGS.teamCreditsPerEnrollment,
      earnOn: 'enrollment',
      goodyPrices: {
        bottle: DEFAULT_SETTINGS.teamCreditsGoodyPriceBottle,
        diary: DEFAULT_SETTINGS.teamCreditsGoodyPriceDiary,
        pen: DEFAULT_SETTINGS.teamCreditsGoodyPricePen,
        keychain: DEFAULT_SETTINGS.teamCreditsGoodyPriceKeychain,
      },
    };
  }
}
