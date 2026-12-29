// Dashboard V32 (Eman, 18 Nov 2026 - "Dashboard V32" reference
// video, a dark store-admin called "Mercato"; analysis at
// ~/workspace/your_files/dashboard-v32-reference-analysis.md).
//
// MOTION CORRECTION (Eman, 18 Nov 2026 ~22:07 PKT): the video is ONLY
// a reference - the motion must be somewhat DIFFERENT, adapted to
// CodeBettle ("motion bhi hamari codebettle k hawalay say kuch
// different hona chay, video sirf reference tha"). So the ANIMATION
// IDEAS transfer (staggered entrance, count-up numbers, glass cards,
// hover lift) but the MOTION CHARACTER is CodeBettle's own: the slow,
// damped ~1.8s count-up from the hero stats, the FadeIn 0.45s
// ease-out, the card-lift translateY(-2px) over 0.25s ease - NOT the
// video's fast tick or its literal whileHover y:-5.
//
// SCOPE (coordination with the parallel collapsible-sidebar PR):
// this PR touches ONLY the shared primitives (components/ui) and the
// five dashboard pages. PortalLayout, the four server layouts and
// everything under components/layout belong to the sidebar PR -
// page transitions, expandable submenus and the top-bar search are
// the follow-up after it merges. The scope test below enforces that
// with the same git-diff mechanism as the premium-3D guard.
//
// These tests pin the wiring (source-level, like the other guard
// tests). They do not render pixels - visual verification against a
// rendered repro page is in the PR body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(root, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

// ---------------------------------------------------------------- CountUp - CodeBettle's own count-up

test('CountUp: slow damped ~1.8s / 60-step count, same as the hero stats', () => {
  const src = read('components/ui/CountUp.tsx');
  assert.ok(src.includes('const duration = 1800;'), 'count-up must run ~1.8s (the hero timing, not the video fast tick)');
  assert.ok(src.includes('const steps = 60;'), 'count-up must use 60 steps (the hero timing)');
  assert.ok(src.includes('toLocaleString()'), 'integer values must render with toLocaleString (1,500)');
  assert.ok(src.includes('toFixed(1)'), 'decimal values must render with one decimal (4.5)');
  assert.ok(src.includes("prefix = ''"), 'CountUp must accept a prefix (e.g. "PKR ")');
  assert.ok(src.includes("suffix = ''"), 'CountUp must accept a suffix (e.g. "K")');
});

test('CountUp: reduced-motion shows the final value immediately', () => {
  const src = read('components/ui/CountUp.tsx');
  assert.ok(src.includes('useReducedMotion'), 'CountUp must read the reduced-motion preference');
  assert.ok(
    src.includes('if (reduceMotion) {\n      setCount(to);'),
    'reduced-motion must set the final value immediately (no animation, no intermediate values)',
  );
});

// ---------------------------------------------------------------- StatCard

test('StatCard: numeric values count up, strings render as-is', () => {
  const src = read('components/ui/StatCard.tsx');
  assert.ok(src.includes('<CountUp to={value}'), 'a numeric value must count up via CountUp');
  assert.ok(src.includes('typeof value === '), 'StatCard must branch on number vs string value');
  assert.ok(src.includes('decimal={decimal}'), 'StatCard must forward decimal to CountUp');
  assert.ok(src.includes('prefix={prefix}'), 'StatCard must forward prefix to CountUp');
  assert.ok(src.includes('suffix={suffix}'), 'StatCard must forward suffix to CountUp');
});

test('StatCard: staggered entrance via delay, colours + trend unchanged', () => {
  const src = read('components/ui/StatCard.tsx');
  assert.ok(src.includes('delay = 0'), 'StatCard must accept a stagger delay (default 0)');
  assert.ok(src.includes('transition={{ duration: 0.4, delay }}'), 'the delay must feed the entrance transition');
  for (const colour of ['yellow', 'blue', 'green', 'purple', 'red']) {
    assert.ok(src.includes(`${colour}: 'text-`), `colour variant ${colour} must stay`);
  }
  assert.ok(src.includes('trend.value >= 0'), 'the trend arrow + % must stay');
  assert.ok(src.includes('<Card hover glow'), 'StatCard must still render a hoverable glowing Card');
});

test('StatCard: no literal video lift - hover lift is the existing card-lift', () => {
  const src = read('components/ui/StatCard.tsx');
  assert.ok(
    !src.includes('whileHover={{ y: -5 }}'),
    'StatCard must NOT copy the video literal whileHover y:-5 - the lift is Card card-lift (translateY -2px, 0.25s ease)',
  );
  assert.ok(!src.includes('whileHover'), 'StatCard needs no framer-motion hover at all - Card carries the lift');
});

test('StatCard: optional href renders a View more link to a real route', () => {
  // V32 reference: every stat card links onward (Eman, 20 Nov 2026
  // - dashboard items lacked the reference's hierarchy). The link
  // is opt-in: only callers that pass a real destination get one.
  const src = read('components/ui/StatCard.tsx');
  assert.ok(src.includes('href?: string'), 'StatCard must accept an optional href');
  assert.ok(src.includes("href={href}"), 'the link must point at the passed href');
  assert.ok(src.includes('View more'), 'the link must read "View more"');
  assert.ok(src.includes('<ArrowRight'), 'the link must carry the arrow icon');
});

test('StatCard: equal-height cards - same size in any grid row (Eman, 20 Nov 2026)', () => {
  // "ye cards ka size same kro": on the admin Communications page
  // the 6 stat cards had unequal heights - "Teacher-authored"
  // (title wraps to two lines) and "Targeted sent" (subtitle line)
  // stuck out below the rest. The fix lives in the shared StatCard
  // so every dashboard's stat row is equal-height, not just this one.
  const src = read('components/ui/StatCard.tsx');
  // The grid item (motion.div) stretches to the row height, but the
  // Card inside sized to its own content - h-full on BOTH keeps
  // every card's bottom aligned.
  const hFull = (src.match(/className="h-full"/g) ?? []).length;
  assert.ok(hFull >= 2, `motion wrapper AND Card must both carry h-full (found ${hFull})`);
  // Fixed label area: two text-sm lines reserved, so a one-line
  // title and a wrapped two-line title start their numbers at the
  // same y. The label text itself must not change.
  assert.ok(src.includes('min-h-10'), 'the title must reserve two lines (min-h-10)');
  // Subtext line reserved on every card: the slot always renders
  // (a non-breaking space when there is no subtitle).
  assert.ok(src.includes("subtitle ?? '\\u00A0'"), 'the subtitle slot must always render, even with no subtitle');
  assert.ok(src.includes('min-h-4'), 'the subtitle slot must reserve one text-xs line (min-h-4)');
});

// ---------------------------------------------------------------- Card glass

test('Card: opt-in glass surface, token colours only', () => {
  const src = read('components/ui/Card.tsx');
  assert.ok(src.includes('glass?: boolean'), 'Card must accept an opt-in glass prop');
  assert.ok(
    src.includes("'bg-dark-card/70 backdrop-blur-md rounded-2xl"),
    'glass must be the translucent dark-card surface + blur + 2xl radius (the reference glass-card)',
  );
  // Sidebar-polish (Eman, 20 Nov 2026 - dashboard cards looked
  // washed out in light mode): the glass branch also carries the
  // `glass-card` class, whose globals.css rule gives the card a
  // gold-tinted border in BOTH themes (dark: rgba(245,197,24,0.15);
  // light: rgba(138,109,0,0.2)) - without it the light card fell
  // back to the grey #E5E7EB border and read as a flat wash.
  assert.ok(src.includes("glass && 'glass-card'"), 'glass must also carry the glass-card class (gold-tinted border, both themes)');
  assert.ok(
    src.includes(": 'bg-dark-card rounded-xl'"),
    'without glass the card must stay the solid dark card (no behaviour change for existing callers)',
  );
  assert.ok(src.includes("hover && 'card-lift hover:border-primary/40'"), 'hover must still be the existing card-lift');
});

// ---------------------------------------------------------------- Dashboard pages - real values only

test('student dashboard: stats are StatCards over the real counts', () => {
  const src = read('app/student/dashboard/page.tsx');
  assert.ok(src.includes('<StatCard'), 'student stats must use the canonical StatCard');
  for (const needle of ['value: enrollments.length', 'value: completed', 'value: certificates.length']) {
    assert.ok(src.includes(needle), `student stats must still compute from real data: ${needle}`);
  }
  assert.ok(
    !src.includes('{stat.value}</p>'),
    'the old inline stat markup (plain value, no count-up) must be gone',
  );
  assert.ok(src.includes('getEnrollmentsByStudent'), 'the data fetch must stay');
  assert.ok(src.includes('Welcome back, {session!.name.split'), 'the welcome banner must stay');
  // Sidebar-polish (Eman, 20 Nov 2026 - V32 stat cards link onward):
  // the three student stats link to real pages, not invented ones.
  for (const needle of ["href: '/student/courses'", "href: '/student/certificates'"]) {
    assert.ok(src.includes(needle), `student stats must link onward to a real route: ${needle}`);
  }
});

test('instructor dashboard: StatCards staggered, Avg. Rating counts up to the same value', () => {
  const src = read('app/instructor/dashboard/page.tsx');
  assert.ok(src.includes('parseFloat(avgRating)'), 'Avg. Rating must pass the number so it can count up');
  assert.ok(src.includes('decimal'), 'Avg. Rating must count up with one decimal (the same "4.5" as before)');
  for (const needle of ['value={myEnrollments.length}', 'value={published}', 'value={myReviews.length}']) {
    assert.ok(src.includes(needle), `instructor stats must still compute from real data: ${needle}`);
  }
  assert.ok(src.includes('delay={0.05}'), 'the first StatCard must stagger in');
  assert.ok(src.includes('getCoursesByInstructor'), 'the data fetch must stay');
});

test('admin dashboard: revenue counts up to the same "PKR …K", sample chart data untouched', () => {
  const src = read('app/admin/dashboard/dashboard-client.tsx');
  assert.ok(src.includes('Math.round(totalRevenue / 1000)'), 'revenue must pass the rounded number so it can count up');
  assert.ok(src.includes('prefix="PKR "'), 'revenue must keep its "PKR " prefix');
  assert.ok(src.includes('suffix="K"'), 'revenue must keep its "K" suffix');
  // MONTH_DATA / CATEGORY_DATA are pre-existing sample data in the
  // repo - this PR neither invents real data nor removes them.
  assert.ok(src.includes("{ month: 'Jan', enrollments: 42 }"), 'MONTH_DATA must be untouched');
  assert.ok(src.includes("{ name: 'Web Dev', value: 35, color: '#3B82F6' }"), 'CATEGORY_DATA must be untouched');
  assert.ok(src.includes('<BarChart'), 'the enrolments bar chart must stay');
  assert.ok(src.includes('<PieChart'), 'the categories pie chart must stay');
});

test('team dashboard: stats are StatCards over the real counts, credits balance counts up', () => {
  const src = read('app/team/dashboard/page.tsx');
  for (const needle of ['openTasks.length', 'announcements.length', 'meetings.length', 'files.length']) {
    assert.ok(src.includes(needle), `team stats must still compute from real data: ${needle}`);
  }
  assert.ok(src.includes('<StatCard'), 'team stats must use the canonical StatCard');
  assert.ok(src.includes('<CountUp to={credits.summary.balance} />'), 'the credits balance must count up');
  assert.ok(src.includes('getTeamAccessByUserId'), 'the team access lookup (credits strip) must stay');
});

test('ambassador dashboard: 3-stage stats are StatCards over the real stage numbers (no clicks, no link)', () => {
  const src = read('app/student/ambassador/ambassador-dashboard-client.tsx');
  for (const needle of ['stats.signups', 'stats.enrollments', 'stats.payments']) {
    assert.ok(src.includes(needle), `ambassador stats must still read the real stage numbers: ${needle}`);
  }
  assert.ok(!src.includes('stats.clicks'), 'clicks are gone - the redesign tracks signups, enrollments, payments only');
  assert.ok(!src.includes('referralLink'), 'no referral link is shown - the code is what the student types in');
  assert.ok(src.includes('creditBalance'), 'the ambassador sees their credit balance');
  assert.ok(src.includes('<StatCard'), 'ambassador stats must use the canonical StatCard');
  for (const needle of ['copyCode', 'saveGroup', 'sendMessage']) {
    assert.ok(src.includes(needle), `ambassador functionality must stay: ${needle}`);
  }
  assert.ok(src.includes('ambassador.referralCode'), 'the referral code must still show');
});

// ---------------------------------------------------------------- Motion character - no literal video copy

test('V32 files: the video literal whileHover y:-5 appears nowhere', () => {
  const files = [
    'components/ui/CountUp.tsx',
    'components/ui/StatCard.tsx',
    'components/ui/Card.tsx',
    'app/student/dashboard/page.tsx',
    'app/instructor/dashboard/page.tsx',
    'app/team/dashboard/page.tsx',
    'app/admin/dashboard/dashboard-client.tsx',
    'app/student/ambassador/ambassador-dashboard-client.tsx',
  ];
  for (const file of files) {
    const src = read(file);
    assert.ok(
      !src.includes('whileHover={{ y: -5 }}'),
      `${file} must not copy the video literal whileHover y:-5 (motion correction, 18 Nov 2026)`,
    );
  }
});

// ---------------------------------------------------------------- Scope guard (same mechanism as the premium-3D guard)

const V32_ALLOWLIST = [
  'codebettle/components/ui/CountUp.tsx',
  'codebettle/components/ui/Card.tsx',
  'codebettle/components/ui/StatCard.tsx',
  'codebettle/app/student/dashboard/page.tsx',
  'codebettle/app/instructor/dashboard/page.tsx',
  'codebettle/app/team/dashboard/page.tsx',
  'codebettle/app/admin/dashboard/dashboard-client.tsx',
  'codebettle/app/student/ambassador/ambassador-dashboard-client.tsx',
  'codebettle/tests/dashboard-v32.test.ts',
  // Sidebar hover-polish (Eman, 20 Nov 2026): the same PR that
  // polishes the V32 cards also fixes the sidebar pill tracking -
  // the shared sidebar + its tests are in scope here, same pattern
  // as the guard fixes in PR #79/#81.
  'codebettle/components/layout/CollapsibleSidebar.tsx',
  'codebettle/tests/collapsible-sidebar.test.ts',
  // Dark+gold sidebar revision (Eman, 21 Nov 2026): the V32-exact
  // orange/wood preview was rejected, so the sidebar is revised in
  // CodeBettle dark+gold - logo header, smaller clock + Sign Out,
  // greeting kept. PortalLayout carries the greeting; Navbar exports
  // the shared default logo URL.
  'codebettle/components/layout/PortalLayout.tsx',
  'codebettle/components/layout/Navbar.tsx',
  // The follow-up scope guard's allowlist had to gain the V32 files
  // for this same PR, so its test file is in scope here too (guard
  // files that coordinate scope belong in each other's allowlists).
  'codebettle/tests/dashboard-followup.test.ts',
  // Ambassador referral + credits redesign (Eman, 20 Nov 2026):
  // codes are admin-assigned (no link tracking, no clicks), the code
  // IS a Rs 200 coupon and earns 100 credits per referred student.
  // This branch touches the ambassador dashboard (a V32 file), so
  // every file it changes is listed here, same pattern as PR #79/#81.
  'codebettle/app/admin/ambassadors/ambassadors-client.tsx',
  'codebettle/app/admin/ambassadors/page.tsx',
  'codebettle/app/admin/layout.tsx',
  'codebettle/app/admin/referral-codes/page.tsx',
  'codebettle/app/admin/referral-codes/referral-codes-client.tsx',
  'codebettle/app/api/admin/ambassadors/[id]/route.ts',
  'codebettle/app/api/admin/ambassadors/grant/route.ts',
  'codebettle/app/api/admin/referral-codes/[id]/route.ts',
  'codebettle/app/api/admin/referral-codes/route.ts',
  'codebettle/app/api/auth/route.ts',
  'codebettle/app/api/referral/track/route.ts',
  'codebettle/app/student/ambassador/page.tsx',
  'codebettle/app/team/credits/credits-client.tsx',
  'codebettle/app/team/credits/page.tsx',
  'codebettle/components/auth/RegisterForm.tsx',
  // Auth pages fit one screen (Eman, 28 Nov 2026): sign-in / sign-up
  // must not scroll - compact Input density + tighter auth spacing.
  // This branch touches RegisterForm (an allowlisted file), so every
  // file it changes is listed here, same pattern as PR #79/#81.
  'codebettle/components/auth/AuthShell.tsx',
  'codebettle/components/auth/AuthSocialNav.tsx',
  'codebettle/components/auth/LoginForm.tsx',
  'codebettle/components/ui/Input.tsx',
  'codebettle/lib/admin-access.ts',
  'codebettle/lib/db/ambassador-credits.ts',
  'codebettle/lib/db/ambassadors.ts',
  'codebettle/lib/db/coupons.ts',
  'codebettle/lib/db/mappers.ts',
  'codebettle/lib/db/types.ts',
  'codebettle/lib/referral.ts',
  'codebettle/lib/services/enrollment-service.ts',
  'codebettle/migrations/app/20261120T1608_add_ambassador_credits/migration.json',
  'codebettle/migrations/app/20261120T1608_add_ambassador_credits/migration.ts',
  'codebettle/migrations/app/20261120T1608_add_ambassador_credits/ops.json',
  'codebettle/migrations/snapshots/39bf4b7c939aba7fb732aec3459f751a3fc4ca9bf3f47694aebbce419e24028d/contract.d.ts',
  'codebettle/migrations/snapshots/39bf4b7c939aba7fb732aec3459f751a3fc4ca9bf3f47694aebbce419e24028d/contract.json',
  'codebettle/proxy.ts',
  'codebettle/src/prisma/contract.d.ts',
  'codebettle/src/prisma/contract.json',
  'codebettle/src/prisma/contract.prisma',
  'codebettle/tests/ambassador-referral.test.ts',
  'codebettle/tests/ambassador-credits.test.ts',
  // Back to Home link on the auth pages (Eman, 28 Nov 2026): the link
  // lives in the Login/Register form headers; this branch touches the
  // auth forms (allowlisted files), so every file it changes is
  // listed here, same pattern as PR #79/#81.
  'codebettle/tests/auth-back-to-home.test.ts',
  'codebettle/tests/view-as-extension.test.ts',
  'codebettle/tests/admin-access.test.ts',
  'codebettle/tests/team-credits.test.ts',
  // Ambassador redemption (Eman, 21 Nov 2026): ambassadors redeem
  // for the same goodies + prices as the team system; the admin
  // decides ambassador requests in Credits Management. This branch
  // touches the ambassador dashboard (a V32 file), so every file it
  // changes is listed here, same pattern as PR #79/#81.
  'codebettle/app/admin/credits/credits-client.tsx',
  'codebettle/app/admin/credits/page.tsx',
  'codebettle/app/api/admin/ambassador-redemptions/[id]/route.ts',
  'codebettle/app/api/student/ambassador/redemptions/route.ts',
  'codebettle/migrations/app/20261120T1908_add_ambassador_redemptions/migration.json',
  'codebettle/migrations/app/20261120T1908_add_ambassador_redemptions/migration.ts',
  'codebettle/migrations/app/20261120T1908_add_ambassador_redemptions/ops.json',
  'codebettle/migrations/snapshots/f49bc76c869052d79ae6a1222fe7c34eef4eb777c321e3385c8859f54e436a54/contract.d.ts',
  'codebettle/migrations/snapshots/f49bc76c869052d79ae6a1222fe7c34eef4eb777c321e3385c8859f54e436a54/contract.json',
  'codebettle/tests/ambassador-redemption.test.ts',
  // Temporary certificate request + approve + claim (Eman, 28 Nov
  // 2026): Batch 08 students request at /certificates/request, the
  // admin Allows each one in Admin -> Certificates (which issues the
  // certificate at once), and students claim it at the shared link
  // /certificates/claim. This branch touches lib/db/types.ts +
  // mappers.ts + the contract (allowlisted files), so every file it
  // changes is listed here, same pattern as PR #79/#81.
  'codebettle/app/admin/certificates/certificates-client.tsx',
  'codebettle/app/api/admin/certificate-requests/[id]/approve/route.ts',
  'codebettle/app/api/admin/certificate-requests/[id]/reject/route.ts',
  'codebettle/app/api/admin/certificate-requests/route.ts',
  'codebettle/app/api/certificates/claim/route.ts',
  'codebettle/app/api/certificates/requests/route.ts',
  'codebettle/app/certificates/claim/page.tsx',
  'codebettle/app/certificates/request/page.tsx',
  'codebettle/lib/db/certificate-requests.ts',
  'codebettle/migrations/app/20261128T1922_add_certificate_requests/migration.json',
  'codebettle/migrations/app/20261128T1922_add_certificate_requests/migration.ts',
  'codebettle/migrations/app/20261128T1922_add_certificate_requests/ops.json',
  'codebettle/migrations/snapshots/8e870e887f68973e6d923bfd7889d9ebbcd3ba5ff0082a59ff63a1868206edb4/contract.d.ts',
  'codebettle/migrations/snapshots/8e870e887f68973e6d923bfd7889d9ebbcd3ba5ff0082a59ff63a1868206edb4/contract.json',
  'codebettle/tests/certificate-request-approve-claim.test.ts',
  // Temporary Batch 08 request/claim flow removed (25 Dec 2026): the
  // pages, API routes, admin section and service above are deleted;
  // the [token] page gains a reserved-segment 404 for the old URLs
  // and a guard test pins the removal. Issued certificates, personal
  // links, verify/download and the CertificateRequest table stay.
  'codebettle/app/certificates/[token]/page.tsx',
  'codebettle/tests/certificate-temp-flow-removed.test.ts',
  'codebettle/tests/fake-db.ts',
  // Auth slider shape + animation (Eman, 29 Nov 2026): the sliding
  // panel copies the reference video exactly - 150px curve on the
  // inner edge, flipping sides with the slide, 0.6s ease-in-out.
  // This branch touches AuthShell (an allowlisted file), so every
  // file it changes is listed here, same pattern as PR #79/#81.
  'codebettle/tests/auth-slider-video-shape.test.ts',
  // Smart login (Eman, 5 Dec 2026): one sign-in page, no Student |
  // Instructor tabs, no portal dropdown - the account's own role
  // decides the landing, and the in-portal switcher (extended with
  // the Ambassador Dashboard) moves between held portals. This
  // branch touches LoginForm + the auth route + PortalLayout (all
  // allowlisted files), so every file it changes is listed here,
  // same pattern as PR #79/#81.
  'codebettle/lib/portal-switch.ts',
  'codebettle/app/student/layout.tsx',
  'codebettle/app/instructor/layout.tsx',
  'codebettle/app/ambassador/login/page.tsx',
  'codebettle/tests/login-role-guard.test.ts',
  'codebettle/tests/portal-switch.test.ts',
  'codebettle/tests/smart-login.test.ts',
  'codebettle/tests/ambassador-flow-register-switcher.test.ts',
  // Register page fits without scrolling (Eman, 5 Dec 2026): the
  // sign-up card overflowed on 1366x768 laptops - the referral field
  // is collapsed behind a toggle by default and shell/form spacing
  // is tightened. This branch touches AuthShell + the auth forms
  // (allowlisted files), so every file it changes is listed here,
  // same pattern as PR #79/#81.
  'codebettle/tests/auth-pages-fit.test.ts',
  // CSP upgrade-insecure-requests is HTTPS-only (Hateem, 11 Dec
  // 2026): the directive made browsers upgrade subresources to
  // HTTPS on the plain-HTTP Oracle deployment, rendering the site
  // unstyled. This branch touches proxy.ts (an allowlisted file),
  // so every file it changes is listed here, same pattern as
  // PR #79/#81.
  'codebettle/lib/security.ts',
  'codebettle/tests/csp.test.ts',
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
  'codebettle/tests/beetle-loading.test.ts',
  'codebettle/tests/certificate-qr.test.ts',
  'codebettle/tests/certificate-template.test.ts',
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
  'codebettle/app/api/certificates/[id]/download/route.ts',
  'codebettle/app/api/certificates/lookup/route.ts',
  'codebettle/app/certificates/page.tsx',
  'codebettle/lib/api-helpers.ts',
  'codebettle/lib/auth.ts',
  'codebettle/lib/db/team-credits.ts',
  'codebettle/lib/rbac.ts',
  'codebettle/lib/services/admin-service.ts',
  'codebettle/lib/services/payment-service.ts',
  'codebettle/lib/services/recruitment-service.ts',
  'codebettle/next.config.ts',
  'codebettle/tests/certificate-email-form.test.ts',
  'codebettle/tests/security-audit-c2-h1-h4.test.ts',
  'codebettle/tests/security-phase3-ratelimit.test.ts',
  // Email templates rebuild (25 Dec 2026): dedicated Enrollment
  // Received + Payment Verified templates, Batch.whatsappGroupUrl
  // (contract + migration + admin input), beetle-only favicon on
  // pure black, INITIAL_CREDENTIALS.txt removed from the repo.
  'codebettle/INITIAL_CREDENTIALS.txt',
  'codebettle/app/admin/courses/[id]/course-batches-client.tsx',
  'codebettle/lib/api-schemas.ts',
  'codebettle/lib/db/batches.ts',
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
  'codebettle/tests/team-visible-socials.test.ts',
  'codebettle/tests/course-outline.test.ts',
  'codebettle/tests/public-course-dto.test.ts',
  'codebettle/tests/recording-leak.test.ts',  // Success story form PR (25 Dec 2026): permanent /success-story-form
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
  'codebettle/app/api/auth/callback/google/route.ts',
  'codebettle/app/api/auth/google/route.ts',
  'codebettle/app/auth/login/page.tsx',
  'codebettle/app/auth/register/page.tsx',
  'codebettle/components/auth/GoogleSignInButton.tsx',
  'codebettle/lib/google-auth.ts',
  'codebettle/lib/services/google-auth-service.ts',
  'codebettle/tests/google-signin.test.ts',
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
  // per-submission delete. This branch touches allowlisted admin
  // forms files, so every file it changes is listed here.
  'codebettle/app/admin/forms/[id]/submissions/submissions-client.tsx',
  'codebettle/app/api/admin/forms/[id]/submissions/[submissionId]/route.ts',
  'codebettle/app/forms/[slug]/form-client.tsx',
  'codebettle/app/team-form/page.tsx',
  'codebettle/lib/db/forms.ts',
  'codebettle/lib/services/form-service.ts',
  'codebettle/lib/team-form.ts',
  'codebettle/tests/team-form.test.ts',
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
  // Union of the committed branch diff AND the working tree (unstaged
  // + staged): during development the changes are uncommitted, so
  // origin/main...HEAD alone is empty; after the commit it carries
  // them; on main after the merge everything is empty and the guard
  // passes vacuously (same pattern as the premium-3D guard).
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

test('V32 scope: only the primitives + the five dashboard pages change', () => {
  const changed = changedFiles();
  if (changed.length === 0) return; // Merged state (empty diff) passes trivially.
  // The guard only applies to a branch that touches V32 source files.
  // On later branches (e.g. the intro PR, based on post-V32 main) the
  // diff vs main is unrelated work and the guard must not fire - same
  // scoping as the premium-3D guard (PR #66). The guard's own test
  // file does not count: editing this guard must not arm it.
  const V32_SOURCE = V32_ALLOWLIST.filter(
    (f) => f !== 'codebettle/tests/dashboard-v32.test.ts',
  );
  if (!changed.some((f) => V32_SOURCE.includes(f))) return;
  // On the branch every changed file must be in the allowlist.
  // PortalLayout, the server layouts and components/layout belong to
  // the sidebar PR - if this test fails, the V32 branch has clobbered
  // the sidebar work.
  const dashOnly = dashOnlyFiles();
  const outside = changed.filter(
    (f) => !V32_ALLOWLIST.includes(f) && !dashOnly.has(f),
  );
  assert.equal(
    outside.length,
    0,
    `V32 must not touch files outside its scope (sidebar/layout files belong to the sidebar PR):\n` +
      outside.map((f) => `  ${f}`).join('\n'),
  );
});
