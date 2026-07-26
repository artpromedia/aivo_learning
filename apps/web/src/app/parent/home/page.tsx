import { redirect } from "next/navigation";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { getSession, type SessionData } from "@/lib/auth/session";
import { fetchIdentityMe } from "@/lib/auth/identity";
import { mintServiceToken } from "@/lib/services/auth";
import { ParentHomeView } from "@/components/parent/ParentHomeView";
import { ParentHomeV2 } from "@/components/parent/ParentHomeV2";

/**
 * Resolve the parent's display name for the greeting. Sessions minted since
 * login carried `name` have it directly; legacy sessions (pre-name) resolve it
 * once from identity-svc. We NEVER greet with a raw email address — if no name
 * can be resolved, fall back to the email's local part.
 */
async function resolveFirstName(session: SessionData): Promise<string> {
  let name = (session.name ?? "").trim();
  if (!name) {
    const baseUrl = process.env.IDENTITY_SVC_URL;
    if (baseUrl) {
      const token = (await mintServiceToken(session)) ?? session.accessToken;
      if (token) {
        const me = await fetchIdentityMe(baseUrl, token);
        if (me?.name) name = me.name.trim();
      }
    }
  }
  if (!name) name = (session.email ?? "").split("@")[0] ?? "";
  return name.split(/\s+/)[0] || "there";
}

export default async function ParentHomePage() {
  const session = await getSession();
  if (!session) redirect("/signin");
  const firstName = await resolveFirstName(session);
  // Role Home Framework W2 (design_handoff_home_experience): the recomposed
  // parent home ships behind the wave flag; rollback = flag off.
  if (resolveEnterpriseFlags().homeFrameworkW2) {
    return <ParentHomeV2 parentName={firstName} />;
  }
  return <ParentHomeView parentName={firstName} />;
}
