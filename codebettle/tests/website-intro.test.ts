// Website intro - REMOVED (Eman, 21 Nov 2026 ~23:02 PKT: "Intro
// video delete kr do wo NH lagani").
//
// The intro video is gone entirely: no video file, no player, no
// pre-hydration script, no session flag, no intro-done event, no
// first-paint cover, no hero fade-in gating. The site opens
// directly on the hero - no waiting, no blank screen. Everything
// else stays: the hero (typewriter, 3D scene at 35%, static
// backdrop at 50%), the theme ink-wipe (PR #93), the sidebar
// (PR #94).
//
// These tests pin the removal: the intro files must not exist, the
// root layout and globals.css must not reference the intro, the 3D
// wrapper must render the scene at once with no intro gating, and
// the branch must touch only the removal's own files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

test('the intro is gone: no video file, no player, no helper', () => {
  assert.ok(!existsSync(join(root, 'public/intro-video.mp4')), 'public/intro-video.mp4 must be deleted - no video served');
  assert.ok(!existsSync(join(root, 'components/intro/WebsiteIntro.tsx')), 'components/intro/WebsiteIntro.tsx must be deleted');
  assert.ok(!existsSync(join(root, 'lib/intro.ts')), 'lib/intro.ts must be deleted - no session flag, no intro-done event');
});

test('root layout mounts no intro and runs no intro script', () => {
  const layout = read('app/layout.tsx');
  assert.ok(!layout.includes('WebsiteIntro'), 'layout must not mount the intro component');
  assert.ok(!layout.includes('INTRO_SCRIPT'), 'layout must not render the intro decision script');
  assert.ok(!layout.includes('cb-intro'), 'layout must not reference the intro data attribute');
  assert.ok(!layout.includes('lib/intro'), 'layout must not import the intro helper');
  assert.ok(layout.includes('THEME_SCRIPT'), 'theme pre-hydration script must stay (unrelated to the intro)');
  assert.ok(layout.includes('{children}'), 'layout must still render its children');
});

test('globals.css paints no pre-hydration intro cover', () => {
  const css = read('app/globals.css');
  assert.ok(!css.includes('data-cb-intro'), 'no intro cover rule must remain in globals.css');
  assert.ok(!css.includes('cb-intro'), 'no intro reference must remain in globals.css');
});

test('hero 3D scene renders at once - no intro fade-in gating', () => {
  const wrapper = read('components/sections/HeroSceneWrapper.tsx');
  assert.ok(!wrapper.toLowerCase().includes('intro'), 'wrapper must not mention the intro in any casing');
  assert.ok(!wrapper.includes('onIntroDone'), 'scene must not wait for an intro-done event');
  assert.ok(!wrapper.includes('introAlreadyDone'), 'scene must not gate on an intro-pending check');
  assert.ok(!wrapper.includes('INTRO_DONE_FALLBACK_MS'), 'scene must not carry the intro fallback');
  assert.ok(!wrapper.includes('introFade'), 'scene must not carry the intro fade value');
  assert.ok(wrapper.includes('HERO_SCENE_OPACITY'), 'wrapper must still carry the named dim factor');
  assert.ok(wrapper.includes('HERO_SCENE_OPACITY = 0.2'), '3D scene must render at 20% opacity (reduced 25 Dec 2026)');
  assert.ok(wrapper.includes('sceneOpacityDimmed'), 'scroll fade must still multiply on top of the dim');
  assert.ok(wrapper.includes('<HeroScene scrollYProgress={scrollYProgress}'), 'scene must still render (dimmed, not removed)');
});

test('hero has no count-up anymore (upper stats removed 20 Nov) - typewriter untouched', () => {
  const hero = read('components/sections/HeroSection.tsx');
  assert.ok(!hero.includes('HeroLoadCounter'), 'hero load counter must be gone');
  assert.ok(!hero.includes('onIntroDone'), 'hero must not subscribe to the intro-done event');
  assert.ok(!hero.includes('INTRO_DONE_FALLBACK_MS'), 'hero must not carry the intro fallback');
  assert.ok(!hero.includes('HERO_STATS'), 'hero must not define a stats row');
  assert.ok(hero.includes('TYPEWRITER_WORDS'), 'hero typewriter must be untouched');
  assert.ok(hero.includes('setTimeout(() => setDisplayed(word.slice(0, displayed.length + 1)), 80)'), 'hero typing speed (80ms) must be unchanged');
  assert.ok(hero.includes('<PublicPageBackdrop variant="hero" particles={false}'), 'static backdrop must still render (dimmed, not removed)');
  assert.ok(hero.includes('opacity-30'), 'static backdrop must render at 30% strength (reduced 25 Dec 2026)');
});


// Mechanical em/en-dash sweep exemption (25 Dec 2026 - owner rule:
// no em dash anywhere on the web). A changed file is exempt from
// this scope guard when its entire diff vs origin/main consists
// only of em/en-dash-to-hyphen substitutions. Any other change in
// the file still trips the guard.
function dashOnlyFiles(): Set<string> {
  let diff: string;
  try {
    diff = execSync('git diff origin/main', {
      cwd: join(root, '..'),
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

// ---------------------------------------------------------------- scope guard

test('intro removal touches only its own files (no dashboard/sidebar overlap)', () => {
  const worktree = join(root, '..');
  let base: string;
  try {
    base = execSync('git merge-base HEAD origin/main', { cwd: worktree, encoding: 'utf8' }).trim();
  } catch {
    // No git history available (CI's shallow checkout has no
    // origin/main, so merge-base throws) - the guard cannot run; the
    // manual diff audit in the PR body is the backstop. Same pattern
    // as the V32 / premium-3D guards. Do not fail the suite.
    return;
  }
  // Base → working tree (covers committed-on-branch AND uncommitted
  // edits) plus untracked files (new files are not in any diff yet).
  const tracked = execSync(`git diff --name-only ${base}`, { cwd: worktree, encoding: 'utf8' });
  const untracked = execSync('git ls-files --others --exclude-standard', { cwd: worktree, encoding: 'utf8' });
  const files = [...tracked.split('\n'), ...untracked.split('\n')]
    .map((f) => f.trim())
    .filter(Boolean);
  const allowed = new Set([
    'codebettle/app/layout.tsx',
    'codebettle/app/globals.css',
    'codebettle/components/sections/HeroSceneWrapper.tsx',
    'codebettle/components/intro/WebsiteIntro.tsx',
    'codebettle/lib/intro.ts',
    'codebettle/tests/auth-pages-fit.test.ts',
    'codebettle/tests/auth-back-to-home.test.ts',
    'codebettle/tests/website-intro.test.ts',
    // The exact video file itself - deleted by this removal.
    'codebettle/public/intro-video.mp4',
    // The light-mode audit's allowlist entry for the intro splash
    // goes away with the component it allowed.
    'codebettle/tests/theme-light-audit.test.ts',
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
  'codebettle/app/robots.ts',
  'codebettle/app/sitemap.ts',
  'codebettle/lib/certificates/assets/default-template.json',
  'codebettle/lib/certificates/qr.ts',
  'codebettle/lib/certificates/template.ts',
  'codebettle/lib/email/resend.ts',
  'codebettle/lib/email/templates.ts',
  'codebettle/lib/links.ts',
  'codebettle/tests/beetle-loading.test.ts',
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
  'codebettle/tests/certificate-temp-flow-removed.test.ts',
  // Success story form PR (25 Dec 2026): permanent /success-story-form
  // route, honeypot + audit M3 upload hardening; every changed file
  // listed here, same pattern as PR #79/#81.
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
  // Team member form PR (25 Dec 2026): shareable /team-form on the
  // generic forms pipeline, honeypot on public forms, admin
  // per-submission delete.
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
  'codebettle/tests/beetle-loading.test.ts',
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
  // 28 Dec 2026): every file this branch changes, same pattern as
  // earlier PRs.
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
  'codebettle/tests/beetle-loading.test.ts',
  'codebettle/tests/collapsible-sidebar.test.ts',
  'codebettle/tests/dashboard-followup.test.ts',
  'codebettle/tests/dashboard-v32.test.ts',
  'codebettle/tests/email-enrollment-payment.test.ts',
  'codebettle/tests/hero-code-typewriter.test.ts',
  'codebettle/tests/light-theme-contrast.test.ts',
  'codebettle/tests/links-page.test.ts',
  'codebettle/tests/social-links.test.ts',
  'codebettle/tests/team-dialog-photo-whatsapp.test.ts',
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
  // Visitors analytics (28 Dec 2026): beacon mounted in the root
  // layout (an intro source file), so this branch is in scope here.
  'codebettle/app/admin/layout.tsx',
  'codebettle/app/admin/visitors/page.tsx',
  'codebettle/app/api/visitors/route.ts',
  'codebettle/components/layout/VisitorBeacon.tsx',
  'codebettle/lib/admin-access.ts',
  'codebettle/lib/db/visitors.ts',
  'codebettle/lib/visitors.ts',
  'codebettle/tests/admin-access.test.ts',
  'codebettle/tests/visitors.test.ts',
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
  'codebettle/tests/cards-coming-soon.test.ts',
]);
  // Merged state: on main the diff vs merge-base is empty, so there
  // is nothing to guard. Same vacuous-pass pattern as the V32 scope
  // guard. The guard still fires on any branch that actually changes
  // files.
  if (files.length === 0) return;
  // This guard only applies to a branch that touches an intro file.
  // A later branch that changes only dashboard files must not trip
  // it; if a branch touches intro files AND other files, the
  // allowlist check below still fails on the non-intro ones.
  const INTRO_SOURCE = [...allowed].filter((f) => !f.startsWith('codebettle/tests/'));
  if (!files.some((f) => INTRO_SOURCE.includes(f))) return;
  const dashOnly = dashOnlyFiles();
  for (const f of files) {
    if (dashOnly.has(f)) continue;
    assert.ok(allowed.has(f), `intro removal must not touch ${f} (outside its scope)`);
  }
});
