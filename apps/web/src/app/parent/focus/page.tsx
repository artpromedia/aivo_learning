import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { FocusCenterView } from "@/components/parent/views/FocusCenterView";
import { FocusPausedView } from "@/components/parent/focus/FocusPausedView";
import { FocusRolloutProvider } from "@/components/parent/focus/FocusRolloutContext";
import { resolveFocusRolloutUiState } from "./focus-rollout-ui";

/**
 * /parent/focus — the AIVO Focus Center (design board 1c). Deep link
 * `?learner=` selects the learner (validated client-side against the
 * parent's authorized list); `?purchase=success|canceled` are the EXACT
 * return params the add-on Stripe checkout route sets
 * (app/api/billing/checkout/session — addonCheckout success/cancel URLs).
 * The success state re-reads the server entitlement before claiming
 * anything — the redirect itself never activates.
 *
 * With Focus off for the tenant the route still answers (notifications and
 * Stripe returns point here) with the paused view: no purchase, pairing or
 * policy, only a running session's release control and the history.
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
  const rollout = await resolveFocusRolloutUiState(tenantId);
  const checkoutReturn = purchase === "success" ? "success" : purchase === "canceled" ? "canceled" : null;
  return (
    <FocusRolloutProvider value={rollout}>
      {rollout.focusSessions ? (
        <FocusCenterView
          tenantId={tenantId}
          initialLearnerId={learner}
          checkoutReturn={checkoutReturn}
        />
      ) : (
        <FocusPausedView initialLearnerId={learner} />
      )}
    </FocusRolloutProvider>
  );
}
