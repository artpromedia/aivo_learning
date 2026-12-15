import "server-only";
import { cache } from "react";
import { resolveEnterpriseFlags, type EnterpriseFeatureFlags } from "@aivo/feature-flags";
import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { getSession } from "@/lib/auth/session";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";

/**
 * D15 "one product" rollout gates, one per area. Each is off by default
 * (`"false"` in infra/k8s/web/base/feature-flags-configmap.yaml) and each has
 * a kill switch that turns it off everywhere without a deploy:
 *
 *   area                  flag                                   kill switch
 *   access frame          AIVO_FEATURE_ONE_PRODUCT_ACCESS        AIVO_KILL_ONE_PRODUCT_ACCESS
 *   family workspace      AIVO_FEATURE_ONE_PRODUCT_FAMILY        AIVO_KILL_ONE_PRODUCT_FAMILY
 *   educator workspace    AIVO_FEATURE_ONE_PRODUCT_EDUCATOR      AIVO_KILL_ONE_PRODUCT_EDUCATOR
 *   IEP and assessments   AIVO_FEATURE_ONE_PRODUCT_IEP           AIVO_KILL_ONE_PRODUCT_IEP
 *   public site           AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE   AIVO_KILL_ONE_PRODUCT_PUBLIC_SITE
 *
 * Each function answers one question: is the rebuilt surface of that area
 * switched on. None decides who may open a page. That stays with the check a
 * layout or page makes today, so a page asks here only after that check has
 * passed. With a gate off, the current files render as before.
 *
 * Every reader fails closed: an unset or unreadable value, a failed read, or
 * anything other than `true` gives `false`. No reader looks at a query
 * parameter, a cookie, a header or anything else the client selects.
 *
 * Read a gate only where a layout or page chooses between the current and the
 * rebuilt surface, and pass the answer down as a prop.
 */

/**
 * Each reader names its flag in full (`flags.oneProductFamily`), not through a
 * computed key, so the web flag gate (scripts/ci/check-web-feature-flags.mjs)
 * sees the read and keeps the ConfigMap line in step with it.
 */
type PickFlag = (flags: EnterpriseFeatureFlags) => unknown;

/**
 * Signed-in areas resolve for the signed-in person's tenant, through the
 * tenant flag resolver the web app already uses, so an area can be switched
 * on for one organisation at a time. No session or no tenant gives `false`
 * and reads no flag.
 */
async function signedInAreaEnabled(pick: PickFlag): Promise<boolean> {
  const session = await getSession();
  const tenantId = typeof session?.tenantId === "string" ? session.tenantId.trim() : "";
  if (!tenantId) return false;
  try {
    const flags = await resolveWebTenantFlags(tenantId);
    return pick(flags) === true;
  } catch {
    return false;
  }
}

/**
 * Areas drawn before anyone signs in have no tenant to resolve for, so they
 * read the web pod's own environment through the base resolver, which applies
 * the kill switch. They are the same for every visitor of a deployment.
 */
function publicAreaEnabled(pick: PickFlag): boolean {
  try {
    const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
    return pick(flags) === true;
  } catch {
    return false;
  }
}

/**
 * The rebuilt access frame: sign-in, account entry, recovery, invitations,
 * status pages and onboarding.
 *
 * It is built on the V2 access entry, so it is on only where that entry is
 * already on (`accessEntryEnabled()`: AIVO_AUTH_ENTRY_V2 with the web
 * identity provider enabled). With AIVO_AUTH_ENTRY_V2 off the legacy sign-in
 * renders whatever this gate says, which keeps that variable working as the
 * way back to the legacy path. This gate never switches the V2 entry on.
 */
export function oneProductAccessEnabled(): boolean {
  if (!publicAreaEnabled((flags) => flags.oneProductAccess)) return false;
  try {
    return accessEntryEnabled() === true;
  } catch {
    return false;
  }
}

/** The rebuilt public site shell and pages, for every locale. */
export function oneProductPublicSiteEnabled(): boolean {
  return publicAreaEnabled((flags) => flags.oneProductPublicSite);
}

/**
 * The rebuilt family workspace (parent, caregiver, family). It moves
 * independently of adultExperienceV2.
 */
export const oneProductFamilyEnabled = cache(
  (): Promise<boolean> => signedInAreaEnabled((flags) => flags.oneProductFamily),
);

/** The rebuilt educator workspace and the shared learner record. */
export const oneProductEducatorEnabled = cache(
  (): Promise<boolean> => signedInAreaEnabled((flags) => flags.oneProductEducator),
);

/**
 * The rebuilt IEP interface and adult assessment screens. It chooses the
 * interface only: iepCanonicalCutover still chooses the data plane, and
 * neither flag switches the other on.
 */
export const oneProductIepEnabled = cache(
  (): Promise<boolean> => signedInAreaEnabled((flags) => flags.oneProductIep),
);
