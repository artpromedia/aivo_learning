import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { PreparationWorkspace } from "@/components/prelearner/PreparationWorkspace";
export const dynamic = "force-dynamic";
export default async function DiscoveryPreparationPage({
  params,
  searchParams,
}: {
  params: Promise<{ learnerId: string }>;
  searchParams: Promise<{ source?: string }>;
}) {
  const { learnerId } = await params,
    { source } = await searchParams;
  const selected = source === "family" || source === "district" ? source : null;
  const here =
    "/discovery-preparation/" +
    encodeURIComponent(learnerId) +
    (selected ? "?source=" + selected : "");
  const session = await getSession();
  if (!session) redirect("/signin?returnTo=" + encodeURIComponent(here));
  const homeHref = roleHome(session.role);
  if (
    !session.tenantId ||
    !["parent", "teacher", "learner"].includes(session.role) ||
    (session.role === "learner" && session.userId !== learnerId)
  )
    redirect(homeHref);
  return (
    <PreparationWorkspace
      principal={{
        userId: session.userId,
        tenantId: session.tenantId,
        role: session.role,
        homeHref,
      }}
      entry={{
        kind: session.role === "learner" ? "learner" : "coordinator",
        learnerId,
        source: selected,
      }}
    />
  );
}
