import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/session';
import { roleHome } from '@/lib/auth/roles';
import { SchoolStaffChooser } from '@/components/adult-workspace/SchoolStaffChooser';
import { AdultWorkspace } from '@/components/adult-workspace/AdultWorkspace';
import { readWorkspaceRoute, workspaceHref } from '@/components/adult-workspace/route';
import { webAdultSession } from '@/components/adult-workspace/session';

export const dynamic = 'force-dynamic';

export default async function AdultWorkspacePage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const route = readWorkspaceRoute(params);
  const schoolId = typeof params.schoolMembership === "string" && params.schoolMembership.length <= 256 ? params.schoolMembership : undefined;
  const session = await getSession();
  if (!session) {
    if (route.screen === 'A1') return <AdultWorkspace initial={route} session={null} homeHref="/signin"/>;
    redirect('/signin?returnTo=' + encodeURIComponent(workspaceHref(route) + (schoolId ? '&schoolMembership=' + encodeURIComponent(schoolId) : '')));
  }
  if ((route.screen === 'AC1' && route.subview === 'school-staff' || schoolId) && session.role !== 'learner') {
    return <SchoolStaffChooser key={session.userId+':'+(schoolId||'')} initial={route} principalId={session.userId}
      identityRole={String(session.role)} displayName={session.name ?? 'School account'} provider={session.provider} tenantId={session.tenantId} selectedId={schoolId}/>;
  }
  const adult = await webAdultSession(session);
  if (!adult) redirect(roleHome(session.role));
  return <AdultWorkspace key={workspaceHref(route)} initial={route} session={adult} homeHref={roleHome(session.role)}/>;
}
