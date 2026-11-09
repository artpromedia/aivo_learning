import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/roles";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { ProviderHome } from "@/components/staff-iep/ProviderHome";

/**
 * `/staff/provider` — W4 §4.3 provider role home
 * (docs/design-implementation/specs/w4-spec.md, route table §3.1).
 *
 * Gating: same narrowing rule as the existing `/providers/me/services`
 * workspace — the `therapist` technical role is what every
 * SLP/OT/PT/APE/behavioral-specialist provider carries
 * (design_handoff_iep_agent 02-roles-and-permissions.md). A teacher
 * passing the `(staff)/staff` layout gate but landing here gets the honest
 * permission screen (§7.6 grammar), never a blank.
 *
 * Data: `ProviderHome` composes `ProviderWorkspace`'s canonical read
 * (`getProviderServices`, server-scoped to `providerId = claims.sub`)
 * under the W4 home layout grammar; the session-logging form stays on the
 * untouched `/providers/me/services` route, which this home links to.
 */
export default async function StaffProviderHomePage() {
  const user = await getCurrentUser();
  if (!user || user.role !== "therapist") {
    const t = await getTranslations("staffIep.homes.provider");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title={t("deniedTitle")}
          body={t("deniedBody")}
          actionLabel={t("deniedAction")}
          actionHref={user ? roleHome(user.role) : "/signin"}
        />
      </div>
    );
  }
  return <ProviderHome />;
}
