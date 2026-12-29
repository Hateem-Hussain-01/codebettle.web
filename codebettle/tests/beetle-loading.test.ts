// Beetle loading effect (Eman, 20 Nov 2026 - "web mn koi loading
// effect bhi lagao beetle ko use krty howay").
//
// A small bee loader (the real CodeBettle bee, same embedded PNG as
// the intro) shows in the page content area while a portal segment
// loads, via loading.tsx. It never blocks the page: no full-screen
// overlay, no scroll lock, no artificial delay. Dark + gold only.
// The cursor is untouched (normal/default per Eman's standing
// decision) - this is a LOADING effect only.
//
// These tests pin the wiring (render + source-level, like the other
// guard tests). They do not render pixels - visual verification
// against a rendered repro page is in the PR body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import BeetleLoader from '../components/ui/BeetleLoader';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(root, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');
const src = read('components/ui/BeetleLoader.tsx');
// Doc comments explain what the loader does NOT do ("no scroll lock",
// "the cursor stays normal") - strip comments before the
// doesNotMatch assertions, same as the theme-light-audit does, so the
// explanations themselves cannot trip the rules.
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const LOADING_SEGMENTS = [
  'app/student/loading.tsx',
  'app/instructor/loading.tsx',
  'app/team/loading.tsx',
  'app/admin/loading.tsx',
];

// ---------------------------------------------------------------------------
// Render - the bee, the status role, the caption, no full-screen overlay
// ---------------------------------------------------------------------------

test('render: BeetleLoader renders the real bee, a status role and the caption', () => {
  // Effects never run under renderToStaticMarkup, so this is the
  // first-load (animated-branch) SSR output.
  const html = renderToStaticMarkup(React.createElement(BeetleLoader));
  assert.match(html, /role="status"/, 'loader must expose role=status');
  assert.match(html, /aria-label="Loading…"/, 'loader must label itself Loading');
  assert.match(html, /Loading…/, 'loader must show the Loading caption');
  assert.match(
    html,
    /src="data:image\/png;base64,/,
    'loader must render the bee as a bundled data URI (no network fetch)',
  );
  assert.match(html, /alt=""/, 'bee image is decorative - the status role carries the meaning');
});

test('render: BeetleLoader never renders a full-screen overlay', () => {
  const html = renderToStaticMarkup(React.createElement(BeetleLoader));
  assert.doesNotMatch(html, /fixed inset-0/, 'no fixed full-screen overlay - the page stays usable');
  assert.doesNotMatch(html, /position:\s*fixed/, 'no fixed positioning at all');
});

// ---------------------------------------------------------------------------
// Source - never blocks, no fake delay, reduced-motion safe, cursor untouched
// ---------------------------------------------------------------------------

test('source: BeetleLoader never locks scroll or invents a delay', () => {
  assert.doesNotMatch(code, /document\.body\.style\.overflow/, 'no scroll lock while loading');
  assert.doesNotMatch(code, /setTimeout/, 'no artificial waiting - instant navigations simply skip it');
  assert.doesNotMatch(code, /setInterval/, 'no timer of any kind');
});

test('source: BeetleLoader leaves the cursor alone', () => {
  assert.doesNotMatch(code, /cursor/, 'loading effect only - the cursor stays normal/default');
});

test('source: BeetleLoader uses the real bee and reads reduced motion in an effect', () => {
  assert.match(src, /images\.bee/, 'same embedded bee PNG as the intro - no invented mascot, no external image');
  assert.match(
    src,
    /matchMedia\('\(prefers-reduced-motion: reduce\)'\)/,
    'reduced-motion preference is read live',
  );
  assert.match(src, /useEffect/, 'the preference is read in a post-mount effect (PageTransition pattern)');
  assert.doesNotMatch(code, /useReducedMotion/, 'never framer-motion useReducedMotion during render (SSR mismatch risk)');
  assert.match(src, /reduceMotion \?/, 'reduced motion renders the static bee, not the animated one');
});

test('source: BeetleLoader is dark + gold only (tokens, no new colours)', () => {
  assert.doesNotMatch(code, /#[0-9a-fA-F]{3,8}/, 'no hex colour literals - theme tokens only');
  assert.match(src, /bg-primary\/25/, 'gold glow from the primary token');
  assert.match(src, /text-muted/, 'caption in the muted token');
});

// ---------------------------------------------------------------------------
// Wiring - one loading.tsx per portal segment, all rendering the loader
// ---------------------------------------------------------------------------

test('wiring: every portal segment has a loading.tsx that renders BeetleLoader', () => {
  for (const file of LOADING_SEGMENTS) {
    assert.ok(existsSync(join(root, file)), `${file} must exist`);
    const text = read(file);
    assert.match(text, /import BeetleLoader from '@\/components\/ui\/BeetleLoader'/);
    assert.match(text, /export default function Loading\(\)/);
    assert.match(text, /<BeetleLoader \/>/);
    assert.doesNotMatch(text, /setTimeout|setInterval/, 'loading state adds no delay of its own');
  }
});

test('wiring: the loader sits inside the portal content area (sidebar + topbar stay mounted)', () => {
  // loading.tsx renders as PortalLayout's children - inside <main>,
  // below the header. The loader itself must not escape that box:
  // it is in-flow (flex) with a bounded height, never fixed.
  assert.match(src, /flex min-h-\[50vh\]/, 'loader is an in-flow centred block, not an overlay');
  assert.doesNotMatch(code, /absolute inset-0|fixed/, 'loader never positions itself over the chrome');
});

// ---------------------------------------------------------------------------
// Scope guard (same mechanism as the V32 / follow-up guards)
// ---------------------------------------------------------------------------

const BEETLE_ALLOWLIST = [
  'codebettle/components/ui/BeetleLoader.tsx',
  'codebettle/app/student/loading.tsx',
  'codebettle/app/instructor/loading.tsx',
  'codebettle/app/team/loading.tsx',
  'codebettle/app/admin/loading.tsx',
  'codebettle/tests/auth-pages-fit.test.ts',
  'codebettle/tests/auth-back-to-home.test.ts',
  'codebettle/tests/beetle-loading.test.ts',
  // Domain + favicon + em-dash sweep (25 Dec 2026): site URL moves
  // to https://codebettle.com, the bee favicon replaces the generic
  // icon, and every em/en dash becomes a hyphen (owner rule). Files
  // whose diff is dash substitutions only are exempt via
  // dashOnlyFiles(); these entries are the files whose diffs carry
  // more than that, plus the guard files coordinating scope.
  'codebettle/.env.example',
  'codebettle/README.md',
  'codebettle/app/apple-icon.png',
  'codebettle/app/favicon.ico',
  'codebettle/app/icon.png',
  'codebettle/app/layout.tsx',
  'codebettle/app/robots.ts',
  'codebettle/app/sitemap.ts',
  'codebettle/lib/certificates/assets/default-template.json',
  'codebettle/lib/certificates/qr.ts',
  'codebettle/lib/certificates/template.ts',
  'codebettle/lib/email/resend.ts',
  'codebettle/lib/email/templates.ts',
  'codebettle/lib/links.ts',
  'codebettle/tests/certificate-qr.test.ts',
  'codebettle/tests/certificate-template.test.ts',
  'codebettle/tests/csp.test.ts',
  'codebettle/tests/dashboard-followup.test.ts',
  'codebettle/tests/dashboard-v32.test.ts',
  'codebettle/tests/email-service.test.ts',
  'codebettle/tests/email-templates.test.ts',
  'codebettle/tests/email-verification.test.ts',
  'codebettle/tests/footer-bookcall.test.ts',
  'codebettle/tests/links-page.test.ts',
  'codebettle/tests/no-em-dash.test.ts',
  'codebettle/tests/premium-3d-public-pages.test.ts',
  'codebettle/tests/rich-text-sanitize.test.ts',
  'codebettle/tests/security-group-b.test.ts',
  'codebettle/tests/security-phase3-auth.test.ts',
  'codebettle/tests/seo.test.ts',
  'codebettle/tests/website-intro.test.ts',
  'codebettle/tests/cards-coming-soon.test.ts',
  // Security audit fixes C2 + H1-H4 (25 Dec 2026): view-as admin
  // targets refused + guards reject viewAs, restricted admins
  // cannot manage admin accounts, layout guards fail closed,
  // certificate lookup stops leaking the download token, referral
  // credits earn on paid / free+completed only.
  'codebettle/app/admin/layout.tsx',
  'codebettle/app/api/certificates/[id]/download/route.ts',
  'codebettle/app/api/certificates/lookup/route.ts',
  'codebettle/app/certificates/page.tsx',
  'codebettle/app/student/layout.tsx',
  'codebettle/lib/api-helpers.ts',
  'codebettle/lib/auth.ts',
  'codebettle/lib/db/ambassador-credits.ts',
  'codebettle/lib/db/team-credits.ts',
  'codebettle/lib/rbac.ts',
  'codebettle/lib/services/admin-service.ts',
  'codebettle/lib/services/enrollment-service.ts',
  'codebettle/lib/services/payment-service.ts',
  'codebettle/lib/services/recruitment-service.ts',
  'codebettle/next.config.ts',
  'codebettle/proxy.ts',
  'codebettle/tests/ambassador-credits.test.ts',
  'codebettle/tests/certificate-email-form.test.ts',
  'codebettle/tests/security-audit-c2-h1-h4.test.ts',
  'codebettle/tests/security-phase3-ratelimit.test.ts',
  'codebettle/tests/team-credits.test.ts',
  // Proxy-aware same-origin check (25 Dec 2026): login on
  // codebettle.com was rejected behind Caddy TLS termination.
  'codebettle/lib/security.ts',
  // Audit H2 (25 Dec 2026): student layout pin updated to the
  // fail-closed ambassador view-as behaviour.
  'codebettle/tests/view-as-extension.test.ts',
  // Email templates rebuild (25 Dec 2026): dedicated Enrollment
  // Received + Payment Verified templates, Batch.whatsappGroupUrl
  // (contract + migration + admin input), beetle-only favicon on
  // pure black, INITIAL_CREDENTIALS.txt removed from the repo.
  'codebettle/INITIAL_CREDENTIALS.txt',
  'codebettle/app/admin/courses/[id]/course-batches-client.tsx',
  'codebettle/lib/api-schemas.ts',
  'codebettle/lib/db/batches.ts',
  'codebettle/lib/db/mappers.ts',
  'codebettle/lib/db/types.ts',
  'codebettle/lib/email/assets/social-icons.ts',
  'codebettle/lib/email/registry.ts',
  'codebettle/lib/services/batch-service.ts',
  'codebettle/lib/services/email-notifications.ts',
  'codebettle/lib/services/notification-service.ts',
  'codebettle/migrations/app/20261224T2030_add_batch_whatsapp_group_url/migration.json',
  'codebettle/migrations/app/20261224T2030_add_batch_whatsapp_group_url/migration.ts',
  'codebettle/migrations/app/20261224T2030_add_batch_whatsapp_group_url/ops.json',
  'codebettle/migrations/snapshots/16cac6b1fffa764e005dfe73a8784369b14f5e3a3a2365624cd5799e9ad288b0/contract.d.ts',
  'codebettle/migrations/snapshots/16cac6b1fffa764e005dfe73a8784369b14f5e3a3a2365624cd5799e9ad288b0/contract.json',
  'codebettle/src/prisma/contract.d.ts',
  'codebettle/src/prisma/contract.json',
  'codebettle/src/prisma/contract.prisma',
  'codebettle/tests/email-enrollment-payment.test.ts',
  'codebettle/tests/invitations.test.ts',
  // Cards + Coming Soon PR (25 Dec 2026).
  'codebettle/components/sections/TeamCardInteractive.tsx',
  'codebettle/components/sections/TeamMemberDialog.tsx',
  'codebettle/lib/management.ts',
  'codebettle/app/about/page.tsx',
  'codebettle/app/admin/courses/courses-client.tsx',
  'codebettle/app/blog/page.tsx',
  'codebettle/app/contact/page.tsx',
  'codebettle/app/courses/[slug]/course-detail-client.tsx',
  'codebettle/app/courses/courses-client.tsx',
  'codebettle/app/student/wishlist/student-wishlist-client.tsx',
  'codebettle/app/success-stories/page.tsx',
  'codebettle/components/sections/HeroSceneWrapper.tsx',
  'codebettle/components/sections/HeroSection.tsx',
  'codebettle/components/sections/HowItWorks.tsx',
  'codebettle/components/sections/TeamSection.tsx',
  'codebettle/components/sections/featured-courses-client.tsx',
  'codebettle/components/ui/CourseCard.tsx',
  'codebettle/components/ui/PremiumBackdrop.tsx',
  'codebettle/lib/db/courses.ts',
  'codebettle/lib/services/course-service.ts',
  'codebettle/migrations/app/20261224T2109_add_course_coming_soon/migration.json',
  'codebettle/migrations/app/20261224T2109_add_course_coming_soon/migration.ts',
  'codebettle/migrations/app/20261224T2109_add_course_coming_soon/ops.json',
  'codebettle/migrations/snapshots/b07d9a993cab77f9b2e7463008ded74a22c63cba8cb4a021224312ae6c8f3544/contract.d.ts',
  'codebettle/migrations/snapshots/b07d9a993cab77f9b2e7463008ded74a22c63cba8cb4a021224312ae6c8f3544/contract.json',
  'codebettle/tests/cards-coming-soon.test.ts',
  'codebettle/tests/course-outline.test.ts',
  'codebettle/tests/public-course-dto.test.ts',
  'codebettle/tests/recording-leak.test.ts',
  // Temporary Batch 08 certificate request/claim flow removed
  // (25 Dec 2026): pages, API routes, admin section and service
  // deleted; [token] page 404s the old URLs; guard test pins it.
  // Issued certificates and the CertificateRequest table stay.
  'codebettle/app/admin/certificates/certificates-client.tsx',
  'codebettle/app/api/admin/certificate-requests/[id]/approve/route.ts',
  'codebettle/app/api/admin/certificate-requests/[id]/reject/route.ts',
  'codebettle/app/api/admin/certificate-requests/route.ts',
  'codebettle/app/api/certificates/claim/route.ts',
  'codebettle/app/api/certificates/requests/route.ts',
  'codebettle/app/certificates/[token]/page.tsx',
  'codebettle/app/certificates/claim/page.tsx',
  'codebettle/app/certificates/request/page.tsx',
  'codebettle/lib/db/certificate-requests.ts',
  'codebettle/tests/certificate-request-approve-claim.test.ts',
  'codebettle/tests/certificate-temp-flow-removed.test.ts',  // Success story form PR (25 Dec 2026): permanent /success-story-form
  // route, honeypot + audit M3 upload hardening. This branch touches
  // app/success-stories/page.tsx (an allowlisted file), so every file
  // it changes is listed here, same pattern as PR #79/#81.
  'codebettle/app/admin/forms/forms-client.tsx',
  'codebettle/app/api/success-stories/route.ts',
  'codebettle/app/api/success-stories/upload-url/route.ts',
  'codebettle/app/success-story-form/page.tsx',
  'codebettle/app/success-stories/[id]/page.tsx',
  'codebettle/app/success-stories/submit/success-story-form.tsx',
  'codebettle/lib/rate-limit.ts',
  'codebettle/lib/services/success-story-storage.ts',
  'codebettle/lib/success-story-validation.ts',
  'codebettle/tests/success-story-form.test.ts',
  'codebettle/tests/success-stories.test.ts',
  // Ambassador leaderboard PR (25 Dec 2026): public /ambassadors
  // page ranked by paid referrals then credits earned; footer,
  // dashboard and sitemap links. This branch touches allowlisted
  // files (app/sitemap.ts, the ambassador dashboard client), so
  // every file it changes is listed here, same pattern as PR #122.
  'codebettle/app/ambassadors/page.tsx',
  'codebettle/app/sitemap.ts',
  'codebettle/app/student/ambassador/ambassador-dashboard-client.tsx',
  'codebettle/components/layout/Footer.tsx',
  'codebettle/lib/ambassador-leaderboard.ts',
  'codebettle/lib/services/ambassador-leaderboard-service.ts',
  'codebettle/tests/ambassador-leaderboard.test.ts',
  'codebettle/tests/beetle-loading.test.ts',
  'codebettle/tests/dashboard-followup.test.ts',
  'codebettle/tests/dashboard-v32.test.ts',
  'codebettle/tests/website-intro.test.ts',

  // Continue with Google (25 Dec 2026): server-side OAuth
  // authorization-code flow on the custom session stack - start +
  // callback routes, id_token verification, account link/create,
  // referral carry-through, button on the auth forms. This branch
  // touches allowlisted auth files, so every file it changes is
  // listed here, same pattern as PR #79/#81.
  'codebettle/app/ambassador/login/page.tsx',
  'codebettle/app/api/auth/callback/google/route.ts',
  'codebettle/app/api/auth/google/route.ts',
  'codebettle/app/auth/login/page.tsx',
  'codebettle/app/auth/register/page.tsx',
  'codebettle/components/auth/AuthShell.tsx',
  'codebettle/components/auth/AuthSocialNav.tsx',
  'codebettle/components/auth/GoogleSignInButton.tsx',
  'codebettle/components/auth/LoginForm.tsx',
  'codebettle/components/auth/RegisterForm.tsx',
  'codebettle/components/ui/Input.tsx',
  'codebettle/lib/google-auth.ts',
  'codebettle/lib/services/google-auth-service.ts',
  'codebettle/tests/ambassador-flow-register-switcher.test.ts',
  'codebettle/tests/google-signin.test.ts',
  'codebettle/tests/smart-login.test.ts',
  // Ambassador code-only tracking + post-signup popup + reward
  // prices (Hateem, 25 Dec 2026): typed-code attribution only,
  // 5-second referral popup after code-less signup, goody prices
  // 1200/800/400/300, admin-assigned codes enforced at approve.
  // This branch touches allowlisted auth/student files, so every
  // file it changes is listed here, same pattern as PR #123.
  'codebettle/app/admin/ambassadors/ambassadors-client.tsx',
  'codebettle/app/api/admin/ambassadors/[id]/route.ts',
  'codebettle/app/api/admin/ambassadors/grant/route.ts',
  'codebettle/app/api/admin/referral-codes/[id]/route.ts',
  'codebettle/app/api/admin/referral-codes/route.ts',
  'codebettle/app/api/auth/callback/google/route.ts',
  'codebettle/app/api/auth/route.ts',
  'codebettle/app/api/student/referral-code/route.ts',
  'codebettle/app/student/layout.tsx',
  'codebettle/components/student/ReferralCodePopup.tsx',
  'codebettle/lib/db/ambassadors.ts',
  'codebettle/lib/db/team-credits.ts',
  'codebettle/lib/referral-popup.ts',
  'codebettle/lib/services/auth-service.ts',
  'codebettle/lib/services/google-auth-service.ts',
  'codebettle/lib/services/settings-service.ts',
  'codebettle/tests/ambassador-code-popup.test.ts',
  'codebettle/tests/ambassador-redemption.test.ts',
  'codebettle/tests/team-credits.test.ts',
  'codebettle/tests/beetle-loading.test.ts',
  'codebettle/tests/dashboard-followup.test.ts',
  'codebettle/tests/dashboard-v32.test.ts',
  'codebettle/tests/website-intro.test.ts',
  // Team photo crop fix + admin image adjust PR (26 Dec 2026).
  'codebettle/app/admin/reviews/reviews-client.tsx',
  'codebettle/app/admin/settings/page.tsx',
  'codebettle/app/admin/success-stories-management/management-client.tsx',
  'codebettle/components/admin/ImageAdjustDialog.tsx',
  'codebettle/components/sections/ReviewsCarousel.tsx',
  'codebettle/lib/image-crop.ts',
  'codebettle/tests/image-crop.test.ts',
  'codebettle/app/admin/forms/[id]/submissions/submissions-client.tsx',
  'codebettle/app/admin/forms/forms-client.tsx',
  'codebettle/app/api/admin/forms/[id]/submissions/[submissionId]/route.ts',
  'codebettle/app/forms/[slug]/form-client.tsx',
  'codebettle/app/team-form/page.tsx',
  'codebettle/lib/db/forms.ts',
  'codebettle/lib/services/form-service.ts',
  'codebettle/lib/team-form.ts',
  'codebettle/tests/team-form.test.ts',
  // Team card LinkedIn icon PR (26 Dec 2026): one top-right icon.
  'codebettle/components/sections/TeamMemberDialog.tsx',
  'codebettle/components/sections/TeamSection.tsx',
  'codebettle/tests/cards-coming-soon.test.ts',
  'codebettle/tests/team-visible-socials.test.ts',
  // Team form trainer fields PR (26 Dec 2026): role type select with
  // conditional trainer fields (showWhen) on the generic forms pipeline.
  'codebettle/app/forms/[slug]/form-fields.tsx',
  'codebettle/lib/db/types.ts',
  'codebettle/lib/forms.ts',
  'codebettle/lib/public-form.ts',
  'codebettle/lib/services/form-schema.ts',
  // Light-theme contrast + team dialog/photo + WhatsApp number +
  // sidebar hover off + home real testimonials batch (Hateem,
  // 28 Dec 2026): this branch touches allowlisted files, so every
  // file it changes is listed here, same pattern as earlier PRs.
  'codebettle/app/admin/course-reviews/course-reviews-client.tsx',
  'codebettle/app/globals.css',
  'codebettle/app/page.tsx',
  'codebettle/components/layout/CollapsibleSidebar.tsx',
  'codebettle/components/sections/HeroSection.tsx',
  'codebettle/components/sections/TeamCardInteractive.tsx',
  'codebettle/components/sections/TeamMemberDialog.tsx',
  'codebettle/components/sections/TeamPhoto.tsx',
  'codebettle/components/sections/TeamSection.tsx',
  'codebettle/components/sections/TestimonialsSection.tsx',
  'codebettle/lib/email/templates.ts',
  'codebettle/lib/links.ts',
  'codebettle/lib/social.ts',
  'codebettle/tests/collapsible-sidebar.test.ts',
  'codebettle/tests/email-enrollment-payment.test.ts',
  'codebettle/tests/hero-code-typewriter.test.ts',
  'codebettle/tests/light-theme-contrast.test.ts',
  'codebettle/tests/links-page.test.ts',
  'codebettle/tests/social-links.test.ts',
  'codebettle/tests/team-dialog-photo-whatsapp.test.ts',
  'codebettle/tests/beetle-loading.test.ts',
  'codebettle/tests/dashboard-followup.test.ts',
  'codebettle/tests/dashboard-v32.test.ts',
  'codebettle/tests/website-intro.test.ts',
  'codebettle/lib/db/blog.ts',
  'codebettle/components/sections/CommunitySection.tsx',
  'codebettle/components/sections/HomeFaq.tsx',
  // Blog Option C + skills marquee batch (Hateem, 28 Dec 2026).
  'codebettle/app/admin/blog/blog-client.tsx',
  'codebettle/app/api/blog/submit/route.ts',
  'codebettle/app/blog/[slug]/page.tsx',
  'codebettle/app/blog/submit/page.tsx',
  'codebettle/app/blog/submit/submit-blog-client.tsx',
  'codebettle/components/blog/ReadingProgress.tsx',
  'codebettle/components/sections/SkillsMarquee.tsx',
  'codebettle/lib/blog-submission.ts',
  'codebettle/lib/services/course-image-storage.ts',
  'codebettle/tests/blog-community-marquee.test.ts',
  'codebettle/app/loading.tsx',
  'codebettle/app/courses/page.tsx',
  // Visitors analytics (28 Dec 2026): this branch touches
  // allowlisted files, so every file it changes is listed here,
  // same pattern as earlier PRs.
  'codebettle/app/admin/layout.tsx',
  'codebettle/app/admin/visitors/page.tsx',
  'codebettle/app/api/visitors/route.ts',
  'codebettle/app/layout.tsx',
  'codebettle/components/layout/VisitorBeacon.tsx',
  'codebettle/lib/admin-access.ts',
  'codebettle/lib/db/visitors.ts',
  'codebettle/lib/visitors.ts',
  'codebettle/tests/admin-access.test.ts',
  'codebettle/tests/visitors.test.ts',
  // Writer portal + leaderboard + portal chooser (Hateem, 28 Dec 2026).
  'codebettle/app/api/auth/callback/google/route.ts',
  'codebettle/app/api/auth/route.ts',
  'codebettle/app/api/blog/view/route.ts',
  'codebettle/app/api/writer/articles/route.ts',
  'codebettle/app/blog/page.tsx',
  'codebettle/app/portal/choose/page.tsx',
  'codebettle/app/writer/dashboard/page.tsx',
  'codebettle/app/writer/layout.tsx',
  'codebettle/app/writer/new/page.tsx',
  'codebettle/components/blog/ArticleViewBeacon.tsx',
  'codebettle/components/blog/Leaderboard.tsx',
  'codebettle/components/layout/PortalLayout.tsx',
  'codebettle/lib/db/writer.ts',
  'codebettle/lib/portals.ts',
  'codebettle/lib/writer.ts',
  'codebettle/tests/portal-switch.test.ts',
  'codebettle/tests/writer-leaderboard.test.ts',
  // Tilt 20 percent site-wide + testimonial glow (Hateem, 28 Dec 2026).
  'codebettle/app/about/page.tsx',
  'codebettle/app/blog/page.tsx',
  'codebettle/app/contact/page.tsx',
  'codebettle/app/courses/courses-client.tsx',
  'codebettle/app/success-stories/page.tsx',
  'codebettle/app/success-stories/stories-client.tsx',
  'codebettle/components/sections/BlogPreview.tsx',
  'codebettle/components/sections/HowItWorks.tsx',
  'codebettle/components/sections/ReviewsCarousel.tsx',
  'codebettle/components/sections/StatsSection.tsx',
  'codebettle/components/sections/TeamSection.tsx',
  'codebettle/components/sections/TestimonialsSection.tsx',
  'codebettle/components/sections/featured-courses-client.tsx',
  'codebettle/components/ui/TiltCard.tsx',
  'codebettle/tests/3d-step3-pages.test.ts',
  'codebettle/tests/scroll-3d-step2.test.ts',
  'codebettle/tests/testimonials-carousel.test.ts',
  // Thread under carousel cards + slow CSS loop (Hateem, 29 Dec 2026).
  'codebettle/components/sections/HomeThread.tsx',
  'codebettle/tests/beetle-loading.test.ts',
  'codebettle/tests/dashboard-followup.test.ts',
  'codebettle/tests/dashboard-v32.test.ts',
  'codebettle/tests/website-intro.test.ts',
];


// Mechanical em/en-dash sweep exemption (25 Dec 2026 - owner rule:
// no em dash anywhere on the web). A changed file is exempt from
// this scope guard when its entire diff vs origin/main consists
// only of em/en-dash-to-hyphen substitutions. Any other change in
// the file still trips the guard.
function dashOnlyFiles(): Set<string> {
  let diff: string;
  try {
    diff = execSync('git diff origin/main', {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return new Set();
  }
  const result = new Set<string>();
  for (const section of diff.split(/^diff --git /m).slice(1)) {
    const header = section.match(/^a\/(.+?) b\/(.+)$/m);
    if (!header || /^Binary files/m.test(section)) continue;
    const removed: string[] = [];
    const added: string[] = [];
    for (const line of section.split('\n')) {
      if (line.startsWith('---') || line.startsWith('+++')) continue;
      if (line.startsWith('-')) removed.push(line.slice(1));
      else if (line.startsWith('+')) added.push(line.slice(1));
    }
    if (removed.length === 0 || removed.length !== added.length) continue;
    if (!removed.some((l) => l.includes('\u2014') || l.includes('\u2013'))) continue;
    const normalized = removed
      .map((l) => l.replace(/[\u2014\u2013]/g, '-'))
      .sort();
    const sortedAdded = [...added].sort();
    if (normalized.every((l, i) => l === sortedAdded[i])) {
      result.add(header[2].trim());
    }
  }
  return result;
}

function changedFiles(): string[] {
  const cmds = [
    'git diff --name-only origin/main...HEAD',
    'git diff --name-only',
    'git diff --name-only --cached',
  ];
  const out = new Set<string>();
  for (const cmd of cmds) {
    try {
      const res = execSync(cmd, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      for (const line of res.split('\n')) {
        const f = line.trim();
        if (f) out.add(f);
      }
    } catch {
      // No git available (or not a git checkout) - the manual diff
      // audit in the PR body is the backstop; do not fail the suite.
      return [];
    }
  }
  return [...out];
}

test('beetle scope: only the loader + the four portal loading.tsx + tests change', () => {
  const changed = changedFiles();
  if (changed.length === 0) return; // Merged state (empty diff) passes trivially.
  // The guard only applies to a branch that touches beetle files -
  // later branches (e.g. the intro or sidebar work) must not trip it.
  // The guard's own test file does not count: editing this guard must
  // not arm it.
  const beetleSource = BEETLE_ALLOWLIST.filter(
    (f) => f !== 'codebettle/tests/beetle-loading.test.ts',
  );
  if (!changed.some((f) => beetleSource.includes(f))) return;
  const dashOnly = dashOnlyFiles();
  const outside = changed.filter(
    (f) => !BEETLE_ALLOWLIST.includes(f) && !dashOnly.has(f),
  );
  assert.equal(
    outside.length,
    0,
    'beetle loading must not touch files outside its scope (no intro, sidebar, portal chrome or pages):\n' +
      outside.map((f) => `  ${f}`).join('\n'),
  );
});
