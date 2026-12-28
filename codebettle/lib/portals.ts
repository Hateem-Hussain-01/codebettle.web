/**
 * Multi-role portals (Hateem, 28 Dec 2026): one email, one account,
 * many roles. Every login with 2 or more portals asks
 * "Which portal would you like to open?" - the chooser at /portal/choose.
 * One portal goes straight there.
 */
import { hasAdminCapability, hasTeacherCapability } from './rbac';
import type { UserRole } from './db/types';
import { adminUrl } from './admin-url';
import { hasTeamAccess } from './db/team';
import { getAmbassadorByUserId } from './db/ambassadors';
import { isWriter } from './db/writer';

export interface PortalOption { id: string; label: string; description: string; href: string; }

export async function portalsForUser(user: {
  id: string; email: string; role: UserRole; isAdmin?: boolean; isTeacher?: boolean;
}): Promise<PortalOption[]> {
  const portals: PortalOption[] = [];
  if (hasAdminCapability(user)) portals.push({ id: 'admin', label: 'Admin Panel', description: 'Manage CodeBettle', href: adminUrl('/dashboard') });
  if (hasTeacherCapability(user)) portals.push({ id: 'instructor', label: 'Teacher Portal', description: 'Your courses and students', href: '/instructor/dashboard' });
  const [team, ambassador, writer] = await Promise.all([
    hasTeamAccess(user).catch(() => false),
    getAmbassadorByUserId(user.id).catch(() => null),
    isWriter(user.id).catch(() => false),
  ]);
  if (team) portals.push({ id: 'team', label: 'Team Portal', description: 'Tasks, meetings and files', href: '/team/dashboard' });
  if (ambassador && ambassador.status === 'active') portals.push({ id: 'ambassador', label: 'Ambassador Dashboard', description: 'Referrals and credits', href: '/student/ambassador' });
  if (writer) portals.push({ id: 'writer', label: 'Writer Portal', description: 'Your articles and impressions', href: '/writer/dashboard' });
  if (user.role === 'student') portals.push({ id: 'student', label: 'Student Portal', description: 'Your courses and certificates', href: '/student/dashboard' });
  return portals;
}

/** Landing after login: chooser when 2+ portals, else the only portal. */
export async function loginLandingUrl(user: {
  id: string; email: string; role: UserRole; isAdmin?: boolean; isTeacher?: boolean;
}, fallback: string): Promise<string> {
  try {
    const portals = await portalsForUser(user);
    if (portals.length >= 2) return '/portal/choose';
    if (portals.length === 1) return portals[0].href;
  } catch { /* fall through to the old priority landing */ }
  return fallback;
}
