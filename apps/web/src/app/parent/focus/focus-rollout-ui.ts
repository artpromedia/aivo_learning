import { STORE_ENV_VARS } from "@aivo/mobile-store-contract";
import type { FocusRolloutUiState } from "@/components/parent/focus/FocusRolloutContext";
import { resolveFocusTenantRollout } from "@/server/services/focus/rollout";

/** Server-side: the tenant's resolved Focus rollout as the parent UI consumes it. */
export async function resolveFocusRolloutUiState(
  tenantId: string,
  env: Record<string, string | undefined> = process.env as Record<string, string | undefined>,
): Promise<FocusRolloutUiState> {
  const rollout = await resolveFocusTenantRollout(tenantId, env);
  return {
    focusSessions: rollout.focusSessions,
    focusSessionV2Protocol: rollout.focusSessionV2Protocol,
    focusIosShields: rollout.focusIosShields,
    focusAndroidPinning: rollout.focusAndroidPinning,
    focusManagedAndroid: rollout.focusManagedAndroid,
    checkoutConfigured: Boolean((env[STORE_ENV_VARS.stripePriceFocus] || "").trim()),
  };
}
