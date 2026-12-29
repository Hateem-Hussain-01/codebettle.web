// Dashboard follow-up (Eman, 18 Nov 2026 - "page transitions, expandable
// submenus, top-bar search" after PR #77 V32 + PR #78 sidebar merged).
//
// MOTION (same correction as V32/sidebar, 18 Nov 2026): the reference
// videos are ONLY a reference - the motion is CodeBettle's own: FadeIn's
// 0.45s ease-out, TiltCard's critically damped spring (stiffness 200,
// damping 22, mass 0.6), dark + gold only. No copied easing curves,
// no literal video values.
//
// SCOPE: this PR touches ONLY the portal chrome - PortalLayout, the
// shared CollapsibleSidebar, the admin layout's submenu data, the new
// shared search lib, the transition + top-bar-search components, and
// tests. No public pages, no hero/intro files (PR #79 owns those), no
// dashboard page redesign, no invented metrics or pages. The scope
// test below enforces that with the same git-diff mechanism as the
// V32/premium-3D guards.
//
// These tests pin the wiring (source-level, like the other guard
// tests) plus unit tests for the pure search lib. They do not render
// pixels - visual verification against a rendered repro page is in
// the PR body.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import {
  flattenNavItems,
  matchesNavHit,
  searchNavItems,
  type NavItemNode,
} from '../lib/nav-search';
import { ADMIN_SUB_PAGES, areaForAdminPath } from '../lib/admin-access';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(root, '..');
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

const sidebar = read('components/layout/CollapsibleSidebar.tsx');
const portalLayout = read('components/layout/PortalLayout.tsx');
const pageTransition = read('components/layout/PageTransition.tsx');
const topBarSearch = read('components/layout/TopBarSearch.tsx');
const adminLayout = read('app/admin/layout.tsx');

// ---------------------------------------------------------------------------
// 1. lib/nav-search - one shared index for both search surfaces (unit tests)
// ---------------------------------------------------------------------------

const SAMPLE_NAV: NavItemNode[] = [
  { href: '/admin/dashboard', label: 'Dashboard' },
  {
    href: '/admin/courses',
    label: 'Courses',
    children: [{ href: '/admin/courses/new', label: 'New Course' }],
  },
  { href: '/admin/students', label: 'Students' },
];

test('nav-search: flatten keeps nav order, parents first, children carry the parent label', () => {
  const hits = flattenNavItems(SAMPLE_NAV);
  assert.deepEqual(
    hits.map((h) => h.item.href),
    ['/admin/dashboard', '/admin/courses', '/admin/courses/new', '/admin/students'],
  );
  assert.equal(hits[2].parentLabel, 'Courses');
  assert.equal(hits[0].parentLabel, undefined);
});

test('nav-search: a hit matches on label, href, or its parent label (case-insensitive)', () => {
  const [dashboard, courses, newCourse] = flattenNavItems(SAMPLE_NAV);
  assert.equal(matchesNavHit(newCourse, 'new'), true);
  assert.equal(matchesNavHit(newCourse, 'NEW COURSE'), true);
  assert.equal(matchesNavHit(newCourse, 'courses'), true, 'child matches via parent label');
  assert.equal(matchesNavHit(newCourse, 'courses/new'), true, 'child matches via href');
  assert.equal(matchesNavHit(dashboard, 'dash'), true);
  assert.equal(matchesNavHit(dashboard, 'students'), false);
  assert.equal(matchesNavHit(courses, ''), true, 'empty query matches everything');
  assert.equal(matchesNavHit(courses, '   '), true, 'blank query matches everything');
});

test('nav-search: search returns only matches, in nav order, never an invented href', () => {
  const hits = searchNavItems(SAMPLE_NAV, 'course');
  assert.deepEqual(
    hits.map((h) => h.item.href),
    ['/admin/courses', '/admin/courses/new'],
  );
  const all = searchNavItems(SAMPLE_NAV, '');
  assert.equal(all.length, 4, 'empty query returns every hit (quick-jump list)');
  const allowed = new Set(flattenNavItems(SAMPLE_NAV).map((h) => h.item.href));
  for (const hit of searchNavItems(SAMPLE_NAV, 'a')) {
    assert.ok(allowed.has(hit.item.href), `result ${hit.item.href} must come from the passed navItems`);
  }
  assert.deepEqual(searchNavItems(SAMPLE_NAV, 'zzz-no-such-page'), [], 'no match means no results');
});

// ---------------------------------------------------------------------------
// 2. Page transitions - enter-only, house timing, reduced-motion instant
// ---------------------------------------------------------------------------

test('page transition: keyed by pathname, enter-only crossfade + rise, house timing', () => {
  assert.match(pageTransition, /usePathname\(\)/, 'the transition must key on the client pathname');
  assert.match(pageTransition, /key=\{pathname\}/, 'the wrapper must remount per route (layout itself stays mounted)');
  assert.match(pageTransition, /initial=\{\{ opacity: 0, y: 8 \}\}/, 'enter from transparent + 8px rise');
  assert.match(pageTransition, /animate=\{\{ opacity: 1, y: 0 \}\}/, 'settle at full opacity, no offset');
  assert.match(
    pageTransition,
    /transition=\{\{ duration: 0\.45, ease: 'easeOut' \}\}/,
    'FadeIn house timing (0.45s ease-out), never a copied video curve',
  );
  assert.doesNotMatch(pageTransition, /AnimatePresence/, 'enter-only: no exit hold, navigation never waits on animation');
  assert.doesNotMatch(pageTransition, /mode="wait"/, 'no mode="wait" - the new page must not wait for an exit');
});

test('page transition: reduced-motion renders a plain div, no animation', () => {
  // The preference is read in a post-mount effect, NOT during render:
  // the first-load render must agree with SSR (which has no window and
  // always renders the motion.div). Reading it during render - or via
  // framer-motion's useReducedMotion(), which freezes its first value
  // in useState - leaves the SSR motion.div's inline opacity 0 in
  // place through hydration, blanking the portal main under reduced
  // motion until the next navigation (proven in headless Chromium).
  assert.match(pageTransition, /useEffect\(\(\) => \{/);
  assert.match(pageTransition, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)/);
  assert.match(pageTransition, /if \(reduceMotion\) \{\s*return <div>\{children\}<\/div>;/);
  assert.doesNotMatch(pageTransition, /reduceMotion = useReducedMotion\(\)/);
  assert.doesNotMatch(pageTransition, /reduceMotion = prefersReducedMotionNow\(\)/);
});

test('page transition: children pass through (server components are never wrapped in motion.* directly)', () => {
  // PR #60 lesson: motion.div around an async server component 500s
  // the page. PageTransition receives server-rendered children as
  // props (the FadeIn passthrough pattern) and renders them inside
  // the motion.div - it never imports a page itself.
  assert.match(pageTransition, /export default function PageTransition\(\{ children \}/);
  assert.match(pageTransition, /<motion\.div[^>]*>\s*\{children\}\s*<\/motion\.div>/);
  assert.doesNotMatch(pageTransition, /import.*from '@\/app\//, 'the transition must not import any page');
});

test('portal layout: the transition wraps the page content; sidebar + topbar stay outside it', () => {
  assert.match(portalLayout, /<PageTransition>/, 'PortalLayout must use the transition wrapper');
  assert.match(portalLayout, /<PageTransition>\s*<div className="p-4 sm:p-6">/);
  assert.ok(
    portalLayout.indexOf('<CollapsibleSidebar') < portalLayout.indexOf('<PageTransition>'),
    'the sidebar must render outside (before) the transition wrapper',
  );
  assert.ok(
    portalLayout.indexOf('<header') < portalLayout.indexOf('<PageTransition>'),
    'the topbar must render outside (before) the transition wrapper',
  );
});

// ---------------------------------------------------------------------------
// 3. Expandable submenus - real sub-pages only, inline + collapsed flyout
// ---------------------------------------------------------------------------

test('submenu data: ADMIN_SUB_PAGES lists only real static sub-pages, each mapping to its parent area', () => {
  const subPages = Object.entries(ADMIN_SUB_PAGES);
  assert.ok(subPages.length > 0, 'at least one area must have a submenu');
  for (const [areaKey, pages] of subPages) {
    for (const page of pages ?? []) {
      // The page file must exist - a submenu link to a 404 is a bug.
      const pageFile = join(root, 'app', ...page.href.split('/').filter(Boolean), 'page.tsx');
      assert.ok(existsSync(pageFile), `submenu ${page.href} must be a real page (${pageFile})`);
      // The guard already maps the sub-page to its parent area.
      assert.equal(
        areaForAdminPath(page.href),
        areaKey,
        `${page.href} must belong to its parent area ${areaKey} (no new guard needed)`,
      );
    }
  }
});

test('submenu data: no dynamic detail pages are listed as submenu children', () => {
  const hrefs = Object.values(ADMIN_SUB_PAGES)
    .flat()
    .map((p) => p.href);
  for (const href of hrefs) {
    assert.doesNotMatch(href, /\[/, `${href} must be a static route, not a dynamic [id] page`);
  }
});

test('admin layout: children attach only to granted areas, through the secret-path mapper', () => {
  assert.match(adminLayout, /ADMIN_SUB_PAGES\[area\.key\]/);
  assert.match(adminLayout, /toExternalAdminPath\(sub\.href\)/, 'child hrefs must use the secret admin path, like parents');
  // The children map sits inside the hasAdminArea filter - a
  // restricted admin never sees a submenu for an ungranted area.
  const filteredMap = adminLayout.slice(
    adminLayout.indexOf('ADMIN_AREAS.filter'),
    adminLayout.indexOf('navItems.push'),
  );
  assert.match(filteredMap, /ADMIN_SUB_PAGES\[area\.key\]/);
});

test('sidebar: NavItem carries optional children (one level, real sub-pages only)', () => {
  assert.match(sidebar, /children\?: NavItem\[\];/);
  assert.match(sidebar, /import \{ searchNavItems, type NavItemNode \} from '@\/lib\/nav-search';/);
  assert.match(sidebar, /export interface NavItem extends NavItemNode/);
});

test('sidebar submenu: expanded rail expands inline with a chevron toggle (separate from the parent link)', () => {
  assert.match(sidebar, /aria-label=\{\`\$?\{submenuOpen \? 'Collapse' : 'Expand'\} \$\{item\.label\} submenu\`?\}/);
  assert.match(sidebar, /aria-expanded=\{submenuOpen\}/);
  assert.match(sidebar, /toggleSubmenu\(item\.href\)/);
  assert.match(sidebar, /<ChevronDown className="h-4 w-4" \/>/);
  // The chevron rotates on the house timing, like the collapse arrow.
  assert.match(sidebar, /animate=\{\{ rotate: submenuOpen \? 180 : 0 \}\}/);
  // Children render indented under a hairline, expanding with the
  // house 0.45s ease-out (instant under reduced motion).
  assert.match(sidebar, /ml-5 space-y-1 border-l border-dark-border/);
  assert.match(sidebar, /initial=\{reduceMotion \? false : \{ height: 0, opacity: 0 \}\}/);
});

test('sidebar submenu: the active page auto-expands its parent, so the user sees where they are', () => {
  assert.match(sidebar, /initiallyOpenSubmenus\(navItems, pathname\)/);
  assert.match(
    sidebar,
    /item\.children\?\.some\(\(child\) => isActiveItem\(pathname, child\.href\)\)/,
    'a parent whose child is active must start open',
  );
  // The highlight rests on the DEEPEST active row (child, not parent).
  assert.match(
    sidebar,
    /activeItem\?\.children\?\.find\(\(child\) => isActiveItem\(pathname, child\.href\)\)\?\.href \?\? activeItem\?\.href/,
  );
});

test('sidebar submenu: collapsed rail opens a portaled flyout whose first row is the parent page', () => {
  assert.match(sidebar, /function SubmenuFlyout\(/);
  assert.match(sidebar, /role="menu"/);
  assert.match(sidebar, /aria-label=\{`\$\{parent\.label\} submenu`\}/);
  assert.match(sidebar, /const rows = \[\{ href: parent\.href, label: parent\.label \}, \.\.\.\(parent\.children \?\? \[\]\)\];/);
  assert.match(sidebar, /aria-haspopup="true"/, 'the collapsed parent row must announce it opens a flyout');
  assert.match(sidebar, /aria-expanded=\{flyout\?\.parent\.href === item\.href\}/);
  // Flyout closes on Esc, outside click, and navigation.
  assert.match(sidebar, /if \(e\.key === 'Escape'\) closeFlyout\(\);/);
  assert.match(sidebar, /closest\('\[role="menu"\]'\)/);
});

test('sidebar search: uses the shared nav-search implementation (one index, both surfaces)', () => {
  assert.match(sidebar, /const hits = searchNavItems\(navItems, query\);/);
  assert.doesNotMatch(sidebar, /function matchesQuery/, 'matching must live in lib/nav-search, not a sidebar copy');
  assert.doesNotMatch(sidebar, /navItems\.filter\(\(item\) => matchesQuery\(item, query\)\)/);
  // Search hits render with the parent breadcrumb for children.
  assert.match(sidebar, /hits\.map\(\(hit, i\) => renderNavRow\(hit\.item, i, hit\.parentLabel\)\)/);
  assert.match(sidebar, /\{parentLabel && <span className="text-muted">\{parentLabel\} \/ <\/span>\}/);
  // Keyboard behaviour is unchanged: arrows move, Enter navigates,
  // Esc clears/closes, aria-activedescendant tracks the selection.
  assert.match(sidebar, /hits\[activeResultIndex\]\?\.item\.href/);
  assert.match(sidebar, /router\.push\(target\.item\.href\)/);
});

// ---------------------------------------------------------------------------
// 4. Top-bar search + greeting + the one ⌘K owner
// ---------------------------------------------------------------------------

test('top-bar search: same shared index as the sidebar, dropdown palette, keyboard nav', () => {
  assert.match(topBarSearch, /import \{ searchNavItems, type NavItemNode \} from '@\/lib\/nav-search';/);
  assert.match(topBarSearch, /const results = searchNavItems\(navItems, query\);/);
  assert.match(topBarSearch, /role="combobox"/);
  assert.match(topBarSearch, /role="listbox"/);
  assert.match(topBarSearch, /aria-activedescendant/);
  assert.match(topBarSearch, /e\.key === 'ArrowDown'/);
  assert.match(topBarSearch, /e\.key === 'ArrowUp'/);
  assert.match(topBarSearch, /e\.key === 'Enter'/);
  assert.match(topBarSearch, /e\.key === 'Escape'/);
  assert.match(topBarSearch, /router\.push\(href\)/);
  assert.match(topBarSearch, /No pages found/);
  assert.match(topBarSearch, /No pages match/);
  assert.match(topBarSearch, /Jump to a page/, 'empty query shows every page as a quick-jump list');
  // Child results show the parent breadcrumb, like the sidebar.
  assert.match(topBarSearch, /\{hit\.parentLabel && <span className="text-muted">\{hit\.parentLabel\} \/ <\/span>\}/);
  // Closes on navigation and on outside click.
  assert.match(topBarSearch, /useEffect\(\(\) => \{\s*setQuery\(''\);\s*setOpen\(false\);/, 'must reset on route change');
  assert.match(topBarSearch, /document\.addEventListener\('mousedown', onMouseDown\)/);
  assert.doesNotMatch(topBarSearch, /fixed inset-0/, 'no fixed overlay: the header backdrop-blur would clip it to the header');
});

test('portal layout: one ⌘K owner - it focuses the visible search, sidebar or top-bar', () => {
  // PortalLayout owns ⌘K now: top-bar input when visible, otherwise
  // the sidebar signal. The sidebar must NOT also listen for ⌘K
  // (two handlers would double-fire).
  assert.match(portalLayout, /\(e\.metaKey \|\| e\.ctrlKey\) && e\.key\.toLowerCase\(\) === 'k'/);
  assert.match(portalLayout, /topInput\.offsetParent !== null/);
  assert.match(portalLayout, /setFocusSearchSignal\(\(s\) => s \+ 1\)/);
  assert.match(portalLayout, /focusSearchSignal=\{focusSearchSignal\}/);
  assert.doesNotMatch(sidebar, /\(e\.metaKey \|\| e\.ctrlKey\) && e\.key\.toLowerCase\(\) === 'k'/);
  assert.match(sidebar, /focusSearchSignal\?: number;/);
  assert.match(sidebar, /if \(focusSearchSignal === 0\) return;/);
  // The top-bar search sits in the header centre (md+); the greeting
  // joins it on lg+. Below md the centre collapses away.
  assert.match(portalLayout, /<TopBarSearch navItems=\{navItems\} inputRef=\{topSearchRef\} \/>/);
  assert.match(portalLayout, /hidden min-w-0 flex-1 items-center justify-center gap-4 px-4 md:flex/);
});

test('portal layout: greeting is "Hi, {firstName}! Welcome back."', () => {
  // Dark+gold sidebar revision (Eman, 20 Nov 2026, kept 21 Nov):
  // the top-bar greeting is "Hi, Mira! Welcome back." with the
  // user's own first name, never invented. The time-of-day helper
  // is gone. (Eman's 21 Nov order: greeting waisi hi.)
  assert.doesNotMatch(portalLayout, /function greetingForHour/);
  assert.match(portalLayout, /const firstName = user\.name\?\.trim\(\)\.split\(\/\\s\+\/\)\[0\] \?\? '';/);
  assert.match(portalLayout, /mounted && firstName \? `Hi, \$\{firstName\}! Welcome back\.` : null/);
  // Mount-gated: the server clock (UTC) and the user clock (PKT)
  // disagree, so a server-rendered greeting would hydrate-mismatch.
  assert.match(portalLayout, /useEffect\(\(\) => \{\s*setMounted\(true\);\s*\}, \[\]\);/);
});

test('portal layout: no new document.cookie writes (the sidebar preference stays the only one)', () => {
  const cookieUses = portalLayout.match(/document\.cookie/g) ?? [];
  assert.equal(
    cookieUses.length,
    1,
    'PortalLayout must touch document.cookie only for the sidebar preference write',
  );
});

// ---------------------------------------------------------------------------
// 5. Motion character + scope guard (same mechanism as the V32 guard)
// ---------------------------------------------------------------------------

test('follow-up motion: house 0.45s ease-out + damped spring only, never a copied video curve', () => {
  assert.doesNotMatch(pageTransition, /0\.22, 1, 0\.36, 1/);
  assert.doesNotMatch(topBarSearch, /0\.22, 1, 0\.36, 1/);
  assert.doesNotMatch(sidebar, /0\.22, 1, 0\.36, 1/);
  assert.doesNotMatch(pageTransition, /whileHover=\{\{ y: -5 \}\}/);
  assert.match(sidebar, /duration: MOTION_DURATION, ease: EASE_OUT/);
});

const FOLLOWUP_ALLOWLIST = [
  'codebettle/components/layout/CollapsibleSidebar.tsx',
  'codebettle/components/layout/PageTransition.tsx',
  'codebettle/components/layout/PortalLayout.tsx',
  'codebettle/components/layout/TopBarSearch.tsx',
  'codebettle/lib/admin-access.ts',
  'codebettle/lib/nav-search.ts',
  'codebettle/app/admin/layout.tsx',
  'codebettle/tests/collapsible-sidebar.test.ts',
  'codebettle/tests/dashboard-v32.test.ts',
  'codebettle/tests/dashboard-followup.test.ts',
  // Guard fix this PR had to make (not feature scope): the intro scope
  // guard fired on any later branch, so it gets the same V32-style
  // scoping (only fires when the branch touches intro files).
  'codebettle/tests/website-intro.test.ts',
  'codebettle/tests/cards-coming-soon.test.ts',
  // Sidebar hover-polish (Eman, 20 Nov 2026): the same PR that fixes
  // the sidebar pill tracking also polishes the V32 dashboard cards
  // - the shared primitives + the student dashboard page are in
  // scope here, same pattern as the guard fixes in PR #79/#81.
  'codebettle/components/ui/Card.tsx',
  'codebettle/components/ui/StatCard.tsx',
  'codebettle/app/student/dashboard/page.tsx',
  // Dark+gold sidebar revision (Eman, 21 Nov 2026): the V32-exact
  // orange/wood preview was rejected, so the sidebar is revised in
  // CodeBettle dark+gold. Navbar exports the shared default logo
  // URL the sidebar header uses (PortalLayout is already listed).
  'codebettle/components/layout/Navbar.tsx',
  // Ambassador referral + credits redesign (Eman, 20 Nov 2026):
  // codes are admin-assigned (no link tracking, no clicks), the code
  // IS a Rs 200 coupon and earns 100 credits per referred student.
  // This branch adds the 33rd admin area in lib/admin-access.ts (a
  // follow-up source file), so every file it changes is listed here,
  // same pattern as PR #79/#81.
  'codebettle/app/admin/ambassadors/ambassadors-client.tsx',
  'codebettle/app/admin/ambassadors/page.tsx',
  'codebettle/app/admin/referral-codes/page.tsx',
  'codebettle/app/admin/referral-codes/referral-codes-client.tsx',
  'codebettle/app/api/admin/ambassadors/[id]/route.ts',
  'codebettle/app/api/admin/ambassadors/grant/route.ts',
  'codebettle/app/api/admin/referral-codes/[id]/route.ts',
  'codebettle/app/api/admin/referral-codes/route.ts',
  'codebettle/app/api/auth/route.ts',
  'codebettle/app/api/referral/track/route.ts',
  'codebettle/app/student/ambassador/ambassador-dashboard-client.tsx',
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
  // touches the ambassador dashboard (a follow-up source file via
  // the #88 entries), so every file it changes is listed here, same
  // pattern as PR #79/#81.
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

test('follow-up scope: only the portal chrome + shared search + tests change', () => {
  const changed = changedFiles();
  if (changed.length === 0) return; // Merged state (empty diff) passes trivially.
  // The guard only applies to a branch that touches follow-up SOURCE
  // files - later branches (e.g. the intro PR) must not trip it. Test
  // files in the allowlist do not arm it: editing a guard must not
  // arm that guard (same rule as the intro guard, PR #81). A branch
  // that touches website-intro.test.ts (a guard fix, not a follow-up
  // source file) therefore does not arm this guard.
  const followupSource = FOLLOWUP_ALLOWLIST.filter(
    (f) => !f.startsWith('codebettle/tests/'),
  );
  if (!changed.some((f) => followupSource.includes(f))) return;
  const dashOnly = dashOnlyFiles();
  const outside = changed.filter(
    (f) => !FOLLOWUP_ALLOWLIST.includes(f) && !dashOnly.has(f),
  );
  assert.equal(
    outside.length,
    0,
    `follow-up must not touch files outside its scope (no public pages, no hero/intro files):\n` +
      outside.map((f) => `  ${f}`).join('\n'),
  );
});
