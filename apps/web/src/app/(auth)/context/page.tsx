import { AccessStep } from "@/components/auth/AccessStep";
import { oneProductAccessEnabled } from "@/lib/one-product/area-flags";
import { safeSameSitePath } from "@/lib/auth/signed-return";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { clerkWebEnabled } from "@/lib/auth/provider-mode";
import {
  exchangeClerkToken,
  roleFromExchange,
  type ClerkExchangeSuccess,
} from "@/lib/auth/clerk-session";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import {
  ContextChooser,
  type ChooserWorkspace,
} from "@/components/auth/clerk/ContextChooser";

/**
 * G — role & context chooser. Fed EXCLUSIVELY by a fresh server-side exchange
 * against identity-svc (the live Clerk token re-proves identity here); nothing
 * on this screen trusts client input. One unambiguous context auto-continues
 * to the role home; zero roles renders access-pending.
 */
export default async function ContextPage({searchParams}: {searchParams?: Promise<{continue?: string}>} = {}) {
  const preferred = safeSameSitePath((await searchParams)?.continue);
  const session = await getSession();
  if (!session) redirect("/signin");
  if (!clerkWebEnabled() || session.provider !== "clerk") {
    // Legacy sessions have exactly the context their token carries.
    redirect(roleHome(session.role));
  }

  const baseUrl = process.env.IDENTITY_SVC_URL;
  let data: ClerkExchangeSuccess | null = null;
  if (baseUrl) {
    try {
      const { auth } = await import("@clerk/nextjs/server");
      const state = await auth();
      const clerkToken = state.userId ? await state.getToken() : null;
      if (clerkToken) {
        const result = await exchangeClerkToken(baseUrl, clerkToken);
        if (result.ok) data = result.data;
      }
    } catch {
      data = null;
    }
  }
  // Exchange unavailable → continue with what the session already proves
  // rather than stranding a signed-in adult on a chooser with no data.
  if (!data) redirect(roleHome(session.role));

  const availableRoles = data.availableRoles ?? [];
  const accessPending = availableRoles.length === 0;
  const workspaces: ChooserWorkspace[] = (data.contexts.workspaces ?? []).map((ws) => ({
    tenantId: ws.tenantId,
    tenantName: ws.tenantName ?? "",
    role: roleFromExchange(ws.role),
    current: Boolean(ws.current),
  }));
  const learners = data.contexts.learners ?? [];
  const schools = data.contexts.schools ?? [];

  const ambiguous =
    accessPending ||
    availableRoles.length > 1 ||
    workspaces.length > 1 ||
    learners.length > 1 ||
    schools.length > 1;
  if (!ambiguous) redirect(roleHome(roleFromExchange(data.user.role)));

  const oneProduct = oneProductAccessEnabled();
  const chooser = (
    <ContextChooser
      oneProduct={oneProduct}
      accessV2={accessEntryEnabled()}
      preferred={preferred}
      workspaces={workspaces}
      learners={learners}
      accessPending={accessPending}
      schools={schools}
      adultUserId={data.user.id}
      activeTenantId={data.user.tenantId ?? null}
    />
  );
  return (
    <AuthScreenShell oneProduct={oneProduct}>
      {oneProduct ? <AccessStep step="context">{chooser}</AccessStep> : chooser}
    </AuthScreenShell>
  );
}
