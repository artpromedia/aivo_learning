import { GuardianPinReset } from "@/components/auth/GuardianPinReset";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { getTranslations } from "next-intl/server";
import { AdultWorkspaceEntry } from "@/components/adult-workspace/Entry";
import { PreparationInvites } from "@/components/prelearner/PreparationInvites";
import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getSession, type SessionData } from "@/lib/auth/session";
import { fetchIdentityMe } from "@/lib/auth/identity";
import { mintServiceToken } from "@/lib/services/auth";
import { displayNameFor } from "@aivo/identity-display";
import { ParentHomeV2 } from "@/components/parent/ParentHomeV2";
import { ContextRestoredNote } from "@/components/auth/clerk/ContextRestoredNote";

/**
 * Resolve the parent's display name for the greeting. Sessions minted since
 * login carried `name` have it directly; legacy sessions (pre-name) resolve it
 * once from identity-svc. An unresolved identity remains nameless; the
 * localized greeting handles that state without exposing an account id.
 */
async function resolveFirstName(session: SessionData): Promise<string | null> {
  let identityName = session.name;
  if (!displayNameFor({ name: identityName, email: session.email, userId: session.userId })) {
    const baseUrl = process.env.IDENTITY_SVC_URL;
    if (baseUrl) {
      const token = (await mintServiceToken(session)) ?? session.accessToken;
      if (token) {
        const me = await fetchIdentityMe(baseUrl, token);
        if (me?.name) identityName = me.name;
      }
    }
  }
  const displayName = displayNameFor({
    name: identityName,
    email: session.email,
    userId: session.userId,
  });
  return displayName?.split(/\s+/)[0] ?? null;
}

export default async function ParentHomePage({ searchParams }: { searchParams?: Promise<{ pinReset?: string }> } = {}) {
  const session = await getSession();
  if (!session) redirect("/signin");
  if (session.role === "parent" && accessEntryEnabled() && (await searchParams)?.pinReset === "1") {
    return <GuardianPinReset />;
  }
  const [firstName, tWorkspace] = await Promise.all([
    resolveFirstName(session),
    getTranslations("adultWorkspace.entry"),
  ]);
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  // Role Home Framework (design_handoff_home_experience): the recomposed
  // parent home is the only composition — the legacy KPI-grid home is gone.
  return (
    <>
      {/* One-shot arrival note after a last-learner restore (contract 05). */}
      <ContextRestoredNote adultUserId={session.userId} />
      <AdultWorkspaceEntry route={{ screen: "AC1" }} prominent={flags.adultExperienceV2}>
        {tWorkspace("chooseLearner")}
      </AdultWorkspaceEntry>
      <PreparationInvites />
      <ParentHomeV2 parentName={firstName} learningExperienceFlags={flags} />
    </>
  );
}
