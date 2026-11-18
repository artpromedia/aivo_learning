import { redirect } from "next/navigation";
import { STORE_ENV_VARS } from "@aivo/mobile-store-contract";
import { getCurrentUser } from "@/lib/auth/session";
import { FocusCenterView } from "@/components/parent/views/FocusCenterView";
import { FocusRolloutProvider } from "@/components/parent/focus/FocusRolloutContext";
import { resolveFocusTenantRollout } from "@/server/services/focus/rollout";

/**
 * /parent/focus — the AIVO Focus Center (design board 1c). Deep link
 * `?learner=` selects the learner (validated client-side against the
 * parent's authorized list); `?purchase=success|canceled` are the EXACT
 * return params the add-on Stripe checkout route sets
 * (app/api/billing/checkout/session — addonCheckout success/cancel URLs).
 * The success state re-reads the server entitlement before claiming
 * anything — the redirect itself never activates.
 */
export default async function ParentFocusPage({
  searchParams,
}: {
  searchParams: Promise<{ learner?: string; purchase?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  const { learner, purchase } = await searchParams;
  const tenantId = user.tenantId ?? "family";
  const rollout = await resolveFocusTenantRollout(tenantId);
  const checkoutConfigured = Boolean((process.env[STORE_ENV_VARS.stripePriceFocus] || "").trim());
  const checkoutReturn = purchase === "success" ? "success" : purchase === "canceled" ? "canceled" : null;
  return (
    <FocusRolloutProvider
      value={{
        focusSessions: rollout.focusSessions,
        focusSessionV2Protocol: rollout.focusSessionV2Protocol,
        focusIosShields: rollout.focusIosShields,
        focusAndroidPinning: rollout.focusAndroidPinning,
        focusManagedAndroid: rollout.focusManagedAndroid,
        checkoutConfigured,
      }}
    >
      <FocusCenterView
        tenantId={tenantId}
        initialLearnerId={learner}
        checkoutReturn={checkoutReturn}
      />
    </FocusRolloutProvider>
  );
}
