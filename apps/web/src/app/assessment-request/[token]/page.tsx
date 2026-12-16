import { privateRequestPath } from "@/lib/prelearner/request-link";
import { notFound } from "next/navigation";
import { oneProductIepEnabled } from "@/lib/one-product/area-flags";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import {
  PreparationWorkspace,
  PreparationUnavailable,
} from "@/components/prelearner/PreparationWorkspace";
export const dynamic = "force-dynamic";
export const metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};
export default async function AssessmentRequestPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!privateRequestPath(token)) notFound();
  const session = await getSession();
  if (session && !session.tenantId)
    return <PreparationUnavailable homeHref={roleHome(session.role)} />;
  const principal = session?.tenantId
    ? {
        userId: session.userId,
        tenantId: session.tenantId,
        role: session.role,
        homeHref: roleHome(session.role),
      }
    : null;
  // Anonymous, learner and missing-workspace links retain their current surfaces.
  const adultFlow = !!principal && principal.role !== "learner" && await oneProductIepEnabled();
  return (
    <PreparationWorkspace
      adultFlow={adultFlow}
      entry={{ kind: "link", token }}
      principal={principal}
    />
  );
}
