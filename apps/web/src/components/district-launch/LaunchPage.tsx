import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { LaunchFrame } from "./LaunchFrame";
import { DistrictSetup } from "./DistrictSetup";
import { TeacherSetup } from "./TeacherSetup";
import { Provisioning } from "./Provisioning";
import { Insights } from "./Insights";
import { resolveLaunchScreen, type LaunchArea, type LaunchScreen } from "./launch-routes";

export interface LaunchPageProps {
  params: Promise<{ screen: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function single(value: string | string[] | undefined) {
  return typeof value === "string" && value.length > 0 && value.length <= 200 ? value : undefined;
}

function screenContent(screen: LaunchScreen, scopeId: string, schoolId: string | undefined,
  classId: string | undefined, learnerId: string | undefined, snapshotId: string | undefined) {
  switch (screen) {
    case "DA1": case "DA2": case "DA3": case "DA7":
      return <DistrictSetup screen={screen} />;
    case "DA4": case "DA5": case "SA2": case "SA3":
      return <Provisioning screen={screen} scopeId={scopeId} />;
    case "DA6": case "DA8": case "SA4":
      return <Insights screen={screen} scopeId={scopeId} snapshotId={snapshotId} />;
    case "SA1": case "T1": case "T2": case "T3":
      return <TeacherSetup screen={screen} schoolId={schoolId} classId={classId} learnerId={learnerId} />;
  }
}

export async function LaunchPage({ area, params, searchParams }: LaunchPageProps & { area: LaunchArea }) {
  const [route, query, session] = await Promise.all([params, searchParams, getSession()]);
  const screen = resolveLaunchScreen(area, route.screen);
  if (!screen) notFound();
  if (!session) redirect("/signin");
  const allowedRole = {district: "district_admin", school: "school_admin", teacher: "teacher"}[area];
  if (session.role !== allowedRole || !session.tenantId) {
    return <section role="status"><h1>Workspace unavailable</h1><p>Your current role or organization does not have access to this workspace.</p></section>;
  }

  // A campus query is a preference. The existing scope resolver checks durable assignments.
  // The downstream services independently validate all teacher class and learner identifiers.
  const scope = area === "school" ? await resolveSchoolPageScope(query) : null;
  if (area === "school" && (!scope?.schoolId || scope.denial || scope.tenantId !== session.tenantId ||
      scope.session?.userId !== session.userId)) {
    return <section role="status"><h1>School access unavailable</h1><p>Choose a school assigned to your account to continue.</p></section>;
  }
  const school = scope?.schoolId ?? undefined;
  const classId = area === "teacher" ? single(query.classId) : undefined;
  const learnerId = screen === "T3" ? single(query.learnerId) : undefined;
  const snapshotId = screen === "DA8" ? single(query.snapshot) : undefined;
  const scopeId = school ?? session.tenantId;
  return (
    <LaunchFrame screen={screen} school={school} classId={classId} learnerId={learnerId} actorName={session.name}
      key={JSON.stringify([session.userId, session.role, session.tenantId, scopeId, screen, classId, learnerId, snapshotId])}>
      {screenContent(screen, scopeId, school, classId, learnerId, snapshotId)}
    </LaunchFrame>
  );
}
