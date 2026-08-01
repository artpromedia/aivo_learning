import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { FocusCenterView } from "@/components/parent/views/FocusCenterView";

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
  const checkoutReturn = purchase === "success" ? "success" : purchase === "canceled" ? "canceled" : null;
  return (
    <FocusCenterView
      tenantId={user.tenantId ?? "family"}
      initialLearnerId={learner}
      checkoutReturn={checkoutReturn}
    />
  );
}
