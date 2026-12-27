import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { getSession } from '@/lib/auth';
import { parseSidebarCollapsed, SIDEBAR_COLLAPSED_COOKIE } from '@/lib/sidebar';
import { getAdminBasePath } from '@/lib/admin-url';
import { grantWriterRole } from '@/lib/db/writer';
import PortalLayout from '@/components/layout/PortalLayout';
import { LayoutDashboard, PenLine, Newspaper, Trophy } from 'lucide-react';

export const metadata = { robots: { index: false, follow: false } };

const NAV_ITEMS = [
  { href: '/writer/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-5 h-5" /> },
  { href: '/writer/new', label: 'Write Article', icon: <PenLine className="w-5 h-5" /> },
  { href: '/blog', label: 'Blog', icon: <Newspaper className="w-5 h-5" /> },
  { href: '/blog#leaderboard', label: 'Leaderboard', icon: <Trophy className="w-5 h-5" /> },
];

/** Writer portal: any signed-in user may join; joining grants the writer role on the same account. */
export default async function WriterLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/auth/login');
  if (session.viewAs) redirect('/auth/login');
  try { await grantWriterRole(session.id); } catch { /* portal still opens */ }
  const defaultCollapsed = parseSidebarCollapsed((await cookies()).get(SIDEBAR_COLLAPSED_COOKIE)?.value);
  return (
    <PortalLayout user={session} navItems={NAV_ITEMS} portalName="Writer Portal" adminBasePath={getAdminBasePath()} defaultCollapsed={defaultCollapsed}>
      {children}
    </PortalLayout>
  );
}
