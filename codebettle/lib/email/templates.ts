/**
 * CodeBettle email templates (auth UX upgrade + email overhaul).
 *
 * HTML emails only - never plain text alone. All templates share one
 * dark/gold layout (background #0A0A0A, card #1C1C1C, gold #F5C518,
 * matching globals.css) and a mobile-friendly single-column layout
 * (max-width 600px, fluid tables, large tap targets).
 *
 * Every template returns { subject, html, text }: the plain-text part
 * is the fallback for clients that cannot render HTML.
 *
 * Self-contained by design: emails reference NO external image URLs.
 * The header is branded text/CSS by default; see
 * EMAIL_HEADER_IMAGE_DATA_URI for the (optional) embedded header
 * image slot.
 */

export interface EmailTemplate {
  subject: string;
  html: string;
  text: string;
}

/**
 * HEADER IMAGE - embedded base64 data URI (see lib/email/assets/header-image.ts).
 *
 * The header banner Eman sent (1200x420 JPEG) is resized to 600x210
 * (email display width) at JPEG quality 80 and embedded here, so every
 * email is self-contained: no external image load, nothing to save or
 * host. To replace the header, re-encode the new image the same way
 * and update lib/email/assets/header-image.ts - every email picks it
 * up automatically.
 */
import { EMAIL_HEADER_IMAGE_DATA_URI } from './assets/header-image';
import { INSTAGRAM_ICON_DATA_URI, WHATSAPP_ICON_DATA_URI } from './assets/social-icons';
import { SOCIAL_PLATFORMS } from '../social';

export { EMAIL_HEADER_IMAGE_DATA_URI };

/** Escape user-controlled text before it is interpolated into HTML. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface LayoutInput {
  preheader: string;
  heading: string;
  bodyHtml: string;
  /** Optional green status badge above the heading (enrollment / payment emails). */
  badge?: string;
  /** Larger heading for the enrollment / payment emails. */
  headingSize?: number;
  /**
   * Navy "Stay Connected" footer (enrollment / payment emails) instead
   * of the shared account footer. `footerNote` is the disclaimer line
   * ("You are receiving this email because ...").
   */
  stayConnectedFooter?: boolean;
  footerNote?: string;
  /** Optional call-to-action button rendered under the body. */
  cta?: { label: string; url: string };
  /** Plain link shown under the button, for clients that strip buttons. */
  fallbackUrl?: string;
  /** Public site URL used for the footer link (defaults to production). */
  siteUrl?: string;
}

const PRODUCTION_SITE_URL = 'https://codebettle.com';

/**
 * Shared shell: dark background, centred gold-accented card, branded
 * header (embedded image when EMAIL_HEADER_IMAGE_DATA_URI is set,
 * otherwise the CodeBettle wordmark + tagline), footer with the site
 * link. `preheader` is the inbox preview line.
 */
export function emailLayout(input: LayoutInput): string {
  const siteUrl = input.siteUrl ?? PRODUCTION_SITE_URL;
  // Header: the embedded banner image (full card width, 600x210)
  // when set; otherwise the branded text wordmark + tagline.
  const headerRow = EMAIL_HEADER_IMAGE_DATA_URI
    ? `<tr>
          <td style="padding: 0; border-bottom: 3px solid #F5C518; font-size: 0; line-height: 0;">
            <img src="${EMAIL_HEADER_IMAGE_DATA_URI}" alt="CodeBettle - Learn. Code. Success." width="600" style="display: block; width: 100%; max-width: 600px; height: auto; border: 0;">
          </td>
        </tr>`
    : `<tr>
          <td class="email-header" style="padding: 28px 32px 0 32px; text-align: center; border-bottom: 3px solid #F5C518;">
            <p style="margin: 0 0 4px 0; font-size: 28px; font-weight: bold; color: #F5C518; letter-spacing: 1px; line-height: 1.2;">CodeBettle</p>
            <p style="margin: 0 0 20px 0; font-size: 12px; letter-spacing: 2.5px; text-transform: uppercase; color: #9CA3AF;">Learn. Build. Ship.</p>
          </td>
        </tr>`;
  const cta = input.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
         <tr>
           <td align="center" style="padding: 24px 0 8px 0;">
             <a href="${input.cta.url}" style="display: inline-block; background-color: #F5C518; color: #0A0A0A; font-family: Arial, Helvetica, sans-serif; font-size: 16px; font-weight: bold; line-height: 1; text-decoration: none; padding: 15px 36px; border-radius: 8px;">${escapeHtml(input.cta.label)}</a>
           </td>
         </tr>
       </table>`
    : '';
  const fallback = input.fallbackUrl
    ? `<p style="margin: 16px 0 0 0; font-size: 13px; line-height: 1.6; color: #9CA3AF; word-break: break-all;">If the button does not work, copy and paste this link into your browser:<br><a href="${input.fallbackUrl}" style="color: #F5C518; text-decoration: underline;">${input.fallbackUrl}</a></p>`
    : '';
  const year = new Date().getFullYear();
  const badge = input.badge
    ? `<p style="margin: 0 0 20px 0;"><span style="display: inline-block; background-color: #14532D; color: #4ADE80; font-size: 13px; font-weight: bold; letter-spacing: 1px; padding: 8px 18px; border-radius: 999px;">&#10003; ${escapeHtml(input.badge)}</span></p>`
    : '';
  const headingSize = input.headingSize ?? 22;
  // ONE SHARED FOOTER - every email (system + custom builder
  // templates) gets this same footer through emailLayout. No template
  // defines its own footer. Branding, contact, the preferences note
  // and copyright live here and only here.
  const instagramUrl =
    SOCIAL_PLATFORMS.find((platform) => platform.key === 'instagram')?.defaultUrl.split('?')[0] ??
    'https://www.instagram.com/codebettle';
  const whatsappUrl =
    SOCIAL_PLATFORMS.find((platform) => platform.key === 'whatsapp')?.defaultUrl ??
    'https://wa.me/923055261893';
  const stayConnectedFooter = `<tr>
          <td style="padding: 28px 32px; background-color: #0B1F3A; text-align: center;">
            <p style="margin: 0 0 6px 0; font-size: 18px; font-weight: bold; color: #FFFFFF;">Stay Connected With CodeBettle</p>
            <p style="margin: 0 0 18px 0; font-size: 13px; line-height: 1.6; color: #C7D2E0;">Follow us and join our learning community.</p>
            <p style="margin: 0 0 18px 0;">
              <a href="${instagramUrl}" style="text-decoration: none;"><img src="${INSTAGRAM_ICON_DATA_URI}" alt="Instagram" width="40" height="40" style="display: inline-block; border: 0; border-radius: 8px;"></a>
              <span style="display: inline-block; width: 16px;"></span>
              <a href="${whatsappUrl}" style="text-decoration: none;"><img src="${WHATSAPP_ICON_DATA_URI}" alt="WhatsApp" width="40" height="40" style="display: inline-block; border: 0; border-radius: 8px;"></a>
            </p>
            <p style="margin: 0 0 18px 0; font-size: 14px;"><a href="${siteUrl}" style="color: #F5C518; font-weight: bold; text-decoration: none;">www.codebettle.com</a></p>
            <p style="margin: 0 0 8px 0; padding-top: 16px; border-top: 1px solid #1E3A5F; font-size: 12px; line-height: 1.6; color: #93A7C0;">${escapeHtml(input.footerNote ?? 'You are receiving this email because you enrolled in a CodeBettle course.')}</p>
            <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #93A7C0;">&copy; ${year} CodeBettle. All rights reserved.</p>
          </td>
        </tr>`;
  const footer = input.stayConnectedFooter ? stayConnectedFooter : `<tr>
          <td style="padding: 20px 32px 28px 32px; border-top: 1px solid #333333; text-align: center;">
            <p style="margin: 0 0 8px 0; font-size: 14px; font-weight: bold; color: #F5C518; letter-spacing: 0.5px;">CodeBettle</p>
            <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.6; color: #9CA3AF;">Learn. Build. Ship. - <a href="${siteUrl}" style="color: #F5C518; text-decoration: none;">codebettle.com</a></p>
            <p style="margin: 0 0 8px 0; font-size: 12px; line-height: 1.6; color: #6B7280;">You received this email because you have a CodeBettle account. These are account emails about your courses and activity - you can turn email notifications off from your portal&apos;s notification preferences. If you did not ask for this email, you can safely ignore it.</p>
            <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #4B5563;">&copy; ${year} CodeBettle. All rights reserved.</p>
          </td>
        </tr>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${escapeHtml(input.heading)}</title>
<style>
  @media only screen and (max-width: 600px) {
    .email-card { width: 100% !important; }
    .email-body { padding: 24px 20px !important; }
    .email-header { padding: 24px 20px 0 20px !important; }
  }
</style>
</head>
<body style="margin: 0; padding: 0; background-color: #0A0A0A; font-family: Arial, Helvetica, sans-serif;">
<span style="display: none; max-height: 0; overflow: hidden; opacity: 0;">${escapeHtml(input.preheader)}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color: #0A0A0A;">
  <tr>
    <td align="center" style="padding: 32px 16px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="email-card" style="width: 600px; max-width: 600px; background-color: #1C1C1C; border-radius: 12px; overflow: hidden;">
        ${headerRow}
        <tr>
          <td class="email-body" style="padding: 32px;">
            ${badge}
            <h1 style="margin: 0 0 16px 0; font-size: ${headingSize}px; line-height: 1.3; color: #FFFFFF;">${escapeHtml(input.heading)}</h1>
            ${input.bodyHtml}
            ${cta}
            ${fallback}
          </td>
        </tr>
        ${footer}
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function bodyParagraph(text: string): string {
  return `<p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.7; color: #E5E7EB;">${text}</p>`;
}

/** Origin (scheme + host) of a full URL, for the footer link. Falls back to production. */
function originOf(url: string): string {
  try {
    return new URL(url).origin;
  } catch {
    return PRODUCTION_SITE_URL;
  }
}

// ---------------------------------------------------------------------------
// Signup verification email (Part 2)
// ---------------------------------------------------------------------------

export interface VerificationEmailInput {
  name: string;
  verifyUrl: string;
}

/** Sent on every student signup. Link expires after 24 hours. */
export function verificationEmail(input: VerificationEmailInput): EmailTemplate {
  const name = escapeHtml(input.name || 'there');
  const html = emailLayout({
    preheader: 'Confirm your CodeBettle email address to finish setting up your account.',
    heading: 'Verify your email',
    bodyHtml:
      bodyParagraph(`Hi ${name},`) +
      bodyParagraph(
        'Welcome to CodeBettle! Please confirm your email address to finish setting up your account. ' +
          'This link expires in 24 hours.',
      ),
    cta: { label: 'Verify your email', url: input.verifyUrl },
    fallbackUrl: input.verifyUrl,
    siteUrl: originOf(input.verifyUrl),
  });
  const text = [
    `Hi ${input.name || 'there'},`,
    '',
    'Welcome to CodeBettle! Please confirm your email address to finish setting up your account. This link expires in 24 hours.',
    '',
    `Verify your email: ${input.verifyUrl}`,
    '',
    'If you did not create a CodeBettle account, you can safely ignore this email.',
  ].join('\n');
  return { subject: 'Verify your CodeBettle email', html, text };
}

// ---------------------------------------------------------------------------
// Password-reset email (Part 1)
// ---------------------------------------------------------------------------

export interface PasswordResetEmailInput {
  name: string;
  resetUrl: string;
}

/** Reset link expires after 60 minutes (see password-reset-service). */
export function passwordResetEmail(input: PasswordResetEmailInput): EmailTemplate {
  const name = escapeHtml(input.name || 'there');
  const html = emailLayout({
    preheader: 'Reset your CodeBettle password - this link expires in 60 minutes.',
    heading: 'Reset your password',
    bodyHtml:
      bodyParagraph(`Hi ${name},`) +
      bodyParagraph(
        'We received a request to reset your CodeBettle password. Click the button below to choose a new one. ' +
          'This link expires in 60 minutes and can only be used once.',
      ) +
      bodyParagraph('If you did not request a password reset, you can safely ignore this email - your password will not change.'),
    cta: { label: 'Reset your password', url: input.resetUrl },
    fallbackUrl: input.resetUrl,
    siteUrl: originOf(input.resetUrl),
  });
  const text = [
    `Hi ${input.name || 'there'},`,
    '',
    'We received a request to reset your CodeBettle password. Use the link below to choose a new one. This link expires in 60 minutes and can only be used once.',
    '',
    `Reset your password: ${input.resetUrl}`,
    '',
    'If you did not request a password reset, you can safely ignore this email - your password will not change.',
  ].join('\n');
  return { subject: 'Reset your CodeBettle password', html, text };
}

export interface AdminInvitationEmailInput {
  name: string;
  inviteUrl: string;
  /** Whole days the link stays valid (see INVITATION_TTL_DAYS in lib/services/invitation-service.ts). */
  expiresInDays: number;
  /**
   * The secret admin sign-in page URL (PR #33). When present, the
   * email also carries the portal link + a "save this link" note +
   * a download link, because the admin area is not linked anywhere
   * on the public site and cannot be found by searching. Only ever
   * sent to the invited admin, never to a public recipient.
   */
  portalUrl?: string;
}

/**
 * Admin invitation email (Phase 2, Module 18). The invited person sets
 * their OWN password from the link - no password is ever sent in email,
 * and no admin ever chooses it for them.
 */
export function adminInvitationEmail(input: AdminInvitationEmailInput): EmailTemplate {
  const name = escapeHtml(input.name || 'there');
  const days = input.expiresInDays;
  // Secret admin portal link (PR #33): the admin area lives at a
  // private URL that is not linked anywhere public, so the invitee
  // must save it now. The download link is best-effort in email
  // (some clients strip data: links); the accept-invitation page
  // also shows the link with a working download button.
  const portalSection = input.portalUrl
    ? bodyParagraph(
        'Your admin sign-in page is a private link - it is not on the public website and cannot be found by searching. Save this link now; it is the only way to reach the admin sign-in page.',
      ) +
      `<p style="margin: 0 0 8px 0; font-size: 14px; line-height: 1.6; color: #E5E7EB; word-break: break-all;"><a href="${input.portalUrl}" style="color: #F5C518; text-decoration: underline;">${input.portalUrl}</a></p>` +
      `<p style="margin: 0 0 16px 0; font-size: 14px; line-height: 1.6;"><a href="data:text/plain;charset=utf-8,${encodeURIComponent(`CodeBettle admin sign-in link\n${input.portalUrl}\n\nSave this link - you cannot find it by searching.\n`)}" download="codebettle-admin-link.txt" style="color: #F5C518;">Download the link (.txt)</a></p>`
    : '';
  const html = emailLayout({
    preheader: 'You have been invited to join CodeBettle as an administrator.',
    heading: 'You are invited to join CodeBettle',
    bodyHtml:
      bodyParagraph(`Hi ${name},`) +
      bodyParagraph(
        'You have been invited to join CodeBettle as an administrator. ' +
          'Click the button below to set your own password and activate your account.',
      ) +
      bodyParagraph(
        `This link expires in ${days} day${days === 1 ? '' : 's'} and can only be used once. ` +
          'Your password is yours alone - nobody at CodeBettle sets it for you.',
      ) +
      portalSection +
      bodyParagraph('If you were not expecting this invitation, you can safely ignore this email.'),
    cta: { label: 'Set your password and join', url: input.inviteUrl },
    fallbackUrl: input.inviteUrl,
    siteUrl: originOf(input.inviteUrl),
  });
  const text = [
    `Hi ${input.name || 'there'},`,
    '',
    'You have been invited to join CodeBettle as an administrator. Use the link below to set your own password and activate your account.',
    '',
    `Join CodeBettle: ${input.inviteUrl}`,
    '',
    `This link expires in ${days} day${days === 1 ? '' : 's'} and can only be used once. Your password is yours alone - nobody at CodeBettle sets it for you.`,
    '',
    ...(input.portalUrl
      ? [
          'Your admin sign-in page is a private link - it is not on the public website and cannot be found by searching. Save this link now; it is the only way to reach the admin sign-in page.',
          '',
          `Admin sign-in: ${input.portalUrl}`,
          '',
        ]
      : []),
    'If you were not expecting this invitation, you can safely ignore this email.',
  ].join('\n');
  return { subject: 'You are invited to join CodeBettle as an admin', html, text };
}

// ---------------------------------------------------------------------------
// Book-a-call email (PR #33)
// ---------------------------------------------------------------------------

export interface BookACallEmailInput {
  fullName: string;
  email: string;
  phone?: string;
  currentStatus: string;
  courseInterest?: string;
  guidanceNeeded: string;
  preferredContact?: string;
  /** URL of the admin Book a Call section (the secret admin base path), for the CTA. */
  adminUrl?: string;
  siteUrl: string;
}

/**
 * Book-a-call notification (PR #33). Sent to the 3 recipients Eman
 * confirmed (Ahmad Hassan, Zohad Ijaz, Eman) when someone books a
 * free career-guidance call from /book-a-call. Student questions
 * only - no budget/fee is ever mentioned (the call is free). Best
 * effort like the other senders: when Resend is not configured the
 * booking is still saved and listed in admin; the email is skipped.
 */
export function bookACallEmail(input: BookACallEmailInput): EmailTemplate {
  const rows: Array<[string, string | undefined]> = [
    ['Name', input.fullName],
    ['Email', input.email],
    ['Phone', input.phone],
    ['Current status', input.currentStatus],
    ['Course / topic of interest', input.courseInterest],
    ['What guidance they need', input.guidanceNeeded],
    ['Preferred contact time / mode', input.preferredContact],
  ];
  const detailRows = rows
    .filter(([, value]) => value && value.trim().length > 0)
    .map(
      ([label, value]) =>
        `<tr><td style="padding: 6px 12px 6px 0; font-size: 14px; color: #9CA3AF; vertical-align: top; white-space: nowrap;">${escapeHtml(label)}</td><td style="padding: 6px 0; font-size: 14px; color: #E5E7EB; vertical-align: top;">${escapeHtml(value ?? '')}</td></tr>`,
    )
    .join('');
  const html = emailLayout({
    preheader: `New book-a-call request from ${input.fullName}.`,
    heading: 'New book-a-call request',
    bodyHtml:
      bodyParagraph(
        `${escapeHtml(input.fullName)} asked to book a free career-guidance call. The request is saved in the admin panel.`,
      ) +
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin: 8px 0 16px 0;">${detailRows}</table>` +
      bodyParagraph('Reply to them directly, or mark the request as contacted in the admin panel once you have reached out.'),
    cta: input.adminUrl ? { label: 'Open the request in admin', url: input.adminUrl } : undefined,
    fallbackUrl: input.adminUrl,
    siteUrl: input.siteUrl,
  });
  const text = [
    `${input.fullName} asked to book a free career-guidance call. The request is saved in the admin panel.`,
    '',
    ...rows
      .filter(([, value]) => value && value.trim().length > 0)
      .map(([label, value]) => `${label}: ${value}`),
    '',
    'Reply to them directly, or mark the request as contacted in the admin panel once you have reached out.',
    ...(input.adminUrl ? ['', `Open the request: ${input.adminUrl}`] : []),
  ].join('\n');
  return { subject: `New book-a-call request from ${input.fullName}`, html, text };
}

// ---------------------------------------------------------------------------
// Notification email (Part 1)
// ---------------------------------------------------------------------------

export interface NotificationEmailInput {
  title: string;
  body: string;
  siteUrl: string;
}

/** In-app notification mirrored by email (subject = notification title). */
export function notificationEmail(input: NotificationEmailInput): EmailTemplate {
  const html = emailLayout({
    preheader: input.title,
    heading: input.title,
    bodyHtml: bodyParagraph(escapeHtml(input.body)),
    cta: { label: 'Open CodeBettle', url: input.siteUrl },
    fallbackUrl: input.siteUrl,
    siteUrl: input.siteUrl,
  });
  const text = [`${input.title}`, '', input.body, '', `Open CodeBettle: ${input.siteUrl}`].join('\n');
  return { subject: input.title, html, text };
}

// ---------------------------------------------------------------------------
// Enrollment received + payment verified emails (25 Dec 2026 rebuild)
// ---------------------------------------------------------------------------
//
// Dedicated templates reproducing the designs Hateem sent (header
// banner, green status badge, summary card, note boxes, green
// WhatsApp buttons, navy Stay Connected footer). Palette stays dark
// + gold: gold replaces the screenshots' blue accents; green is kept
// only for the status badge and the WhatsApp buttons. Support and
// social links come from lib/social.ts (the verified profiles), so
// they can never drift from the website footer.

/** Verified support WhatsApp link (lib/social.ts), overridable for tests. */
function supportWhatsappUrl(override?: string): string {
  if (override) return override;
  return (
    SOCIAL_PLATFORMS.find((platform) => platform.key === 'whatsapp')?.defaultUrl ??
    'https://wa.me/923055261893'
  );
}

/** Green WhatsApp call-to-action button, centred. */
function whatsappButton(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
         <tr>
           <td align="center" style="padding: 8px 0 24px 0;">
             <a href="${url}" style="display: inline-block; background-color: #22C55E; color: #FFFFFF; font-family: Arial, Helvetica, sans-serif; font-size: 16px; font-weight: bold; line-height: 1; text-decoration: none; padding: 16px 36px; border-radius: 8px;">${escapeHtml(label)} &#8594;</a>
           </td>
         </tr>
       </table>`;
}

/** Section heading inside the email body. */
function sectionHeading(text: string): string {
  return `<h2 style="margin: 8px 0 12px 0; font-size: 20px; line-height: 1.3; color: #FFFFFF;">${escapeHtml(text)}</h2>`;
}

/**
 * Bordered summary card: title row, then label/value rows. A row
 * value may carry `gold` (course name) or `green` (verified status)
 * emphasis; plain values render white, labels grey.
 */
function summaryCard(
  title: string,
  rows: Array<{ label: string; value: string; emphasis?: 'gold' | 'green' | 'bold' }>,
): string {
  const rowHtml = rows
    .map((row, index) => {
      const border = index === 0 ? '' : 'border-top: 1px solid #333333;';
      const valueStyle =
        row.emphasis === 'gold'
          ? 'color: #F5C518; font-weight: bold; font-size: 16px;'
          : row.emphasis === 'green'
            ? 'color: #4ADE80; font-weight: bold; text-align: right;'
            : row.emphasis === 'bold'
              ? 'color: #FFFFFF; font-weight: bold;'
              : 'color: #FFFFFF;';
      return `<tr>
              <td style="padding: 14px 20px; ${border} font-size: 13px; color: #9CA3AF; vertical-align: top; width: 40%;">${escapeHtml(row.label)}</td>
              <td style="padding: 14px 20px; ${border} font-size: 15px; line-height: 1.5; vertical-align: top; ${valueStyle}">${escapeHtml(row.value)}</td>
            </tr>`;
    })
    .join('');
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 8px 0 24px 0; background-color: #141414; border: 1px solid #333333; border-radius: 12px;">
          <tr>
            <td colspan="2" style="padding: 18px 20px; border-bottom: 1px solid #333333; font-size: 17px; font-weight: bold; color: #FFFFFF;">${escapeHtml(title)}</td>
          </tr>
          ${rowHtml}
        </table>`;
}

/** Dark note box with a gold left border and gold title. */
function noteBox(title: string, bodyHtml: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin: 8px 0 24px 0; background-color: #1F1A08; border-left: 4px solid #F5C518; border-radius: 8px;">
          <tr>
            <td style="padding: 20px 24px;">
              <p style="margin: 0 0 10px 0; font-size: 16px; font-weight: bold; color: #F5C518;">${escapeHtml(title)}</p>
              ${bodyHtml}
            </td>
          </tr>
        </table>`;
}

function noteParagraph(html: string): string {
  return `<p style="margin: 0 0 12px 0; font-size: 14px; line-height: 1.7; color: #E5E7EB;">${html}</p>`;
}

/** "Kind regards, Team CodeBettle" sign-off block. */
function signOff(): string {
  return `<p style="margin: 24px 0 4px 0; font-size: 15px; line-height: 1.7; color: #E5E7EB;">Kind regards,</p>
            <p style="margin: 0 0 4px 0; font-size: 16px; font-weight: bold; color: #FFFFFF;">Team CodeBettle</p>
            <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #9CA3AF;">Education That Fits in Your Pocket.</p>`;
}

export interface EnrollmentReceivedEmailInput {
  studentName: string;
  studentEmail: string;
  studentPhone?: string;
  courseTitle: string;
  /** Support WhatsApp link override (defaults to the verified profile). */
  supportWhatsappUrl?: string;
}

/**
 * Sent when a student submits an enrollment: confirms the form was
 * received, summarises the submitted details, and sets the 48-hour
 * confirmation expectation. Phone row is omitted when no phone is on
 * record (fail safe, never a blank row).
 */
export function enrollmentReceivedEmail(input: EnrollmentReceivedEmailInput): EmailTemplate {
  const name = input.studentName || 'there';
  const support = supportWhatsappUrl(input.supportWhatsappUrl);
  const rows: Array<{ label: string; value: string; emphasis?: 'gold' | 'green' | 'bold' }> = [
    { label: 'Full Name', value: name, emphasis: 'bold' },
    { label: 'Email Address', value: input.studentEmail },
  ];
  if (input.studentPhone) rows.push({ label: 'Phone Number', value: input.studentPhone });
  rows.push({ label: 'Course Enrolled', value: input.courseTitle, emphasis: 'gold' });

  const html = emailLayout({
    preheader: `We have received your enrollment for ${input.courseTitle}.`,
    badge: 'ENROLLMENT RECEIVED',
    heading: `Hello ${name},`,
    headingSize: 28,
    stayConnectedFooter: true,
    footerNote: 'You are receiving this email because you submitted an enrollment form at CodeBettle.',
    bodyHtml:
      bodyParagraph(
        'Thank you for choosing <strong style="color: #F5C518;">CodeBettle!</strong> We have successfully ' +
          'received your enrollment form, and your details have been recorded in our system.',
      ) +
      bodyParagraph(
        'We appreciate your interest in learning with us. Here is a summary of the information you submitted:',
      ) +
      summaryCard('Enrollment Summary', rows) +
      sectionHeading('What Happens Next?') +
      bodyParagraph(
        'Our team is now reviewing your enrollment submission and payment details. Once everything has ' +
          'been verified, you will receive a <strong style="color: #FFFFFF;">confirmation email</strong> ' +
          'containing your course group access link.',
      ) +
      noteBox(
        'Please Note',
        noteParagraph(
          'Please wait for your confirmation email. If you do not receive it within ' +
            '<strong style="color: #FFFFFF;">48 hours</strong>, kindly contact our support team on WhatsApp.',
        ),
      ) +
      whatsappButton('Contact Us on WhatsApp', support) +
      bodyParagraph(
        'If any of the details mentioned above are incorrect, please let us know so we can update your information.',
      ) +
      bodyParagraph(
        'Thank you for choosing CodeBettle. We look forward to having you with us and being part of your learning journey!',
      ) +
      signOff(),
  });
  const text = [
    `Hello ${name},`,
    '',
    'Thank you for choosing CodeBettle! We have successfully received your enrollment form, and your details have been recorded in our system.',
    '',
    'We appreciate your interest in learning with us. Here is a summary of the information you submitted:',
    '',
    'Enrollment Summary',
    `Full Name: ${name}`,
    `Email Address: ${input.studentEmail}`,
    ...(input.studentPhone ? [`Phone Number: ${input.studentPhone}`] : []),
    `Course Enrolled: ${input.courseTitle}`,
    '',
    'What Happens Next?',
    'Our team is now reviewing your enrollment submission and payment details. Once everything has been verified, you will receive a confirmation email containing your course group access link.',
    '',
    'Please Note: Please wait for your confirmation email. If you do not receive it within 48 hours, kindly contact our support team on WhatsApp.',
    '',
    `Contact Us on WhatsApp: ${support}`,
    '',
    'If any of the details mentioned above are incorrect, please let us know so we can update your information.',
    '',
    'Thank you for choosing CodeBettle. We look forward to having you with us and being part of your learning journey!',
    '',
    'Kind regards,',
    'Team CodeBettle',
    'Education That Fits in Your Pocket.',
    '',
    'www.codebettle.com',
  ].join('\n');
  return { subject: 'Enrollment Received - CodeBettle', html, text };
}

export interface PaymentVerifiedEmailInput {
  studentName: string;
  courseTitle: string;
  studentPhone?: string;
  /**
   * Official WhatsApp group invite link for the student's batch
   * (Batch.whatsappGroupUrl). When absent, the join section and the
   * personal-use reminder are omitted and the student is pointed at
   * WhatsApp support instead - never a guessed link.
   */
  whatsappGroupUrl?: string;
  /** Support WhatsApp link override (defaults to the verified profile). */
  supportWhatsappUrl?: string;
}

/**
 * Sent when an admin verifies a student's payment: confirms the
 * enrollment and carries the course WhatsApp group invite.
 */
export function paymentVerifiedEmail(input: PaymentVerifiedEmailInput): EmailTemplate {
  const name = input.studentName || 'there';
  const support = supportWhatsappUrl(input.supportWhatsappUrl);
  const groupUrl = input.whatsappGroupUrl?.trim() ? input.whatsappGroupUrl.trim() : undefined;

  const joinSection = groupUrl
    ? sectionHeading('Join Your Course WhatsApp Group') +
      bodyParagraph(
        "Click the button below to join your course's official WhatsApp group. After joining, please wait for admin approval.",
      ) +
      whatsappButton('Join Course WhatsApp Group', groupUrl)
    : '';

  const phoneLine = input.studentPhone
    ? `<br><strong style="color: #FFFFFF; font-size: 16px;">${escapeHtml(input.studentPhone)}</strong>`
    : '';

  const reminderSection = groupUrl
    ? sectionHeading('A Quick Reminder') +
      bodyParagraph(
        'Please note that this WhatsApp group invitation link is for your ' +
          '<strong style="color: #FFFFFF;">personal use only</strong>. Do not share it with anyone else.',
      )
    : '';

  const html = emailLayout({
    preheader: `Your payment for ${input.courseTitle} has been verified.`,
    badge: 'PAYMENT VERIFIED',
    heading: `Congratulations, ${name}`,
    headingSize: 28,
    stayConnectedFooter: true,
    footerNote: 'You are receiving this email because you enrolled in a CodeBettle course.',
    bodyHtml:
      bodyParagraph(
        'We are pleased to inform you that your payment has been ' +
          '<strong style="color: #4ADE80;">successfully verified</strong>, and your enrollment in ' +
          `<strong style="color: #F5C518;">${escapeHtml(input.courseTitle)}</strong> is now officially confirmed!`,
      ) +
      bodyParagraph(
        groupUrl
          ? "Welcome to CodeBettle! We are delighted to have you on board. You can now join your course's official WhatsApp group using the invitation link below."
          : 'Welcome to CodeBettle! We are delighted to have you on board. Our support team will share your course group access on WhatsApp shortly.',
      ) +
      summaryCard('Enrollment Confirmation', [
        { label: 'ENROLLED COURSE', value: input.courseTitle, emphasis: 'gold' },
        { label: 'Payment Status', value: '✓ Verified', emphasis: 'green' },
        { label: 'Enrollment Status', value: '✓ Confirmed', emphasis: 'green' },
      ]) +
      joinSection +
      noteBox(
        'Important Instructions',
        noteParagraph(
          `&bull; Join the group using the same phone number you provided in your enrollment form:${phoneLine}`,
        ) +
          noteParagraph(
            '&bull; Keep your WhatsApp profile name the same as the name you provided in the enrollment form.',
          ) +
          noteParagraph(
            '&bull; If your WhatsApp name or number is different, please inform us on WhatsApp so we can verify your enrollment without any delay.',
          ),
      ) +
      reminderSection +
      bodyParagraph(
        'If you face any issues joining the group, feel free to contact our support team. We will be happy to assist you.',
      ) +
      whatsappButton('Contact WhatsApp Support', support) +
      bodyParagraph(
        'Welcome to CodeBettle! We look forward to supporting you throughout your course and helping you achieve your learning goals.',
      ) +
      signOff() +
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
         <tr>
           <td align="center" style="padding: 24px 0 8px 0;">
             <a href="${PRODUCTION_SITE_URL}" style="display: inline-block; background-color: #262626; color: #F5C518; font-family: Arial, Helvetica, sans-serif; font-size: 15px; font-weight: bold; line-height: 1; text-decoration: none; padding: 14px 32px; border-radius: 8px;">Visit Our Website &#8594;</a>
           </td>
         </tr>
       </table>`,
  });
  const text = [
    `Congratulations, ${name}`,
    '',
    `We are pleased to inform you that your payment has been successfully verified, and your enrollment in ${input.courseTitle} is now officially confirmed!`,
    '',
    groupUrl
      ? "Welcome to CodeBettle! We are delighted to have you on board. You can now join your course's official WhatsApp group using the invitation link below."
      : 'Welcome to CodeBettle! We are delighted to have you on board. Our support team will share your course group access on WhatsApp shortly.',
    '',
    'Enrollment Confirmation',
    `Enrolled Course: ${input.courseTitle}`,
    'Payment Status: Verified',
    'Enrollment Status: Confirmed',
    '',
    ...(groupUrl
      ? [
          'Join Your Course WhatsApp Group',
          "Click the link below to join your course's official WhatsApp group. After joining, please wait for admin approval.",
          `Join Course WhatsApp Group: ${groupUrl}`,
          '',
        ]
      : []),
    'Important Instructions',
    `- Join the group using the same phone number you provided in your enrollment form.${input.studentPhone ? ` ${input.studentPhone}` : ''}`,
    '- Keep your WhatsApp profile name the same as the name you provided in the enrollment form.',
    '- If your WhatsApp name or number is different, please inform us on WhatsApp so we can verify your enrollment without any delay.',
    '',
    ...(groupUrl
      ? [
          'A Quick Reminder',
          'Please note that this WhatsApp group invitation link is for your personal use only. Do not share it with anyone else.',
          '',
        ]
      : []),
    'If you face any issues joining the group, feel free to contact our support team. We will be happy to assist you.',
    '',
    `Contact WhatsApp Support: ${support}`,
    '',
    'Welcome to CodeBettle! We look forward to supporting you throughout your course and helping you achieve your learning goals.',
    '',
    'Kind regards,',
    'Team CodeBettle',
    'Education That Fits in Your Pocket.',
    '',
    `Visit Our Website: ${PRODUCTION_SITE_URL}`,
  ].join('\n');
  return { subject: 'Payment Verified - CodeBettle', html, text };
}
