"use client";

/**
 * FocusAddonCard — the AIVO Focus add-on card for the per-learner BILLING
 * surfaces (LearnerPlanManager + Settings → Billing). Deliberately rendered
 * as its own card, visually SEPARATE from the plan tiers (invariant 10 —
 * never a fourth pricing column): an "Add-on" eyebrow, the canonical
 * catalog price from the server (getAddOnDisplayPrice), purchase/cancel
 * fully independent of the plan ("cancel Focus ≠ cancel plan" both ways),
 * origin-routed manage links, and the Pad-included state that never shows
 * a charge or a Restore button.
 *
 * With Focus off for the tenant the card offers nothing: no price, no
 * purchase. A learner who already holds Focus gets a paused note and the way
 * to the Focus Center (release and history stay there); anyone else sees no
 * card at all.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { ArrowRight, Sparkles } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { deriveFocusDisplayState, canOfferWebPurchase } from "@/lib/focus/entitlement";
import { useFocusRollout } from "@/components/parent/focus/FocusRolloutContext";
import { cn } from "@/lib/cn";

export function FocusAddonCard({ learnerId, tenantId }: { learnerId: string; tenantId: string }) {
  const t = useTranslations("parent.focus.addonCard");
  const errorText = useErrorText();
  const te = useTranslations("parent.focus.entitlement");
  const tc = useTranslations("common");
  const tf = useTranslations("parent.focus");
  const ent = useResult(() => api.getFocusEntitlement(learnerId), [learnerId]);
  const [consent, setConsent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const rollout = useFocusRollout();

  if (!rollout.focusSessions) {
    if (ent.status !== "success" || !ent.data?.resolution.granted) return null;
    return (
      <Card padding="lg">
        <Eyebrow />
        <div className="mt-1 font-heading text-base font-bold text-ink">{t("title")}</div>
        <p className="mt-2 text-sm text-muted">{tf("paused.addonNote")}</p>
        <FocusCenterLink label={t("openCenter")} learnerId={learnerId} />
      </Card>
    );
  }

  if (ent.status === "loading") return <Loading label={tc("states.loading")} />;
  // Billing pages stay useful without the Focus read — degrade to a link,
  // never a fake state.
  if (ent.status === "error" || !ent.data) {
    return (
      <Card padding="lg">
        <Eyebrow />
        <p className="mt-2 text-sm text-muted">{t("unavailable")}</p>
        <FocusCenterLink label={t("openCenter")} />
      </Card>
    );
  }

  const wire = ent.data;
  const state = deriveFocusDisplayState(wire, { purchaseSurface: true });
  const granted = wire.resolution.granted;
  // Same purchase rule as the Focus Center's entitlement card.
  const canPurchase = canOfferWebPurchase(wire) && rollout.focusSessionV2Protocol && rollout.checkoutConfigured;
  const originLabel = wire.manage.origin ? te(`origin.${wire.manage.origin}`) : null;
  const padIncluded = state === "included_on_aivo_pad";

  const startCheckout = async () => {
    if (!consent || busy) return;
    setBusy(true);
    setError(null);
    const res = await api.startFocusAddonCheckout(tenantId, { learnerId, termsAccepted: consent });
    if (res.status === "success" && res.data?.checkoutUrl) {
      window.location.assign(res.data.checkoutUrl);
      return; // navigating away — keep busy
    }
    setBusy(false);
    setError(errorText(res.error, te("purchase.failed")));
  };

  return (
    <Card padding="lg" className="border-primary/25">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Eyebrow />
          <div className="mt-1 font-heading text-base font-bold text-ink">{t("title")}</div>
          <p className="mt-0.5 text-sm text-muted">{t("blurb")}</p>
        </div>
        <span
          className={cn(
            "rounded-pill px-2.5 py-1 text-xs font-extrabold",
            granted ? "bg-emerald-50 text-emerald-700" : "bg-surface text-muted-strong",
          )}
        >
          {te(`state.${state}`)}
        </span>
      </div>

      {/* Pad-included: no charge, no Restore Purchase — ever. */}
      {padIncluded && <p className="mt-3 text-sm font-bold text-emerald-800">{te("padIncludedNote")}</p>}

      {granted && !padIncluded && (
        <p className="mt-3 text-xs text-muted">
          {originLabel ? t("managedOn", { origin: originLabel }) : null} {t("cancelIndependence")}
        </p>
      )}

      {canPurchase && (
        <div className="mt-3">
          <div className="text-sm font-bold text-ink">
            {wire.displayPrice}
            <span className="ml-2 text-xs font-semibold text-muted">{t("noTrial")}</span>
          </div>
          <p className="mt-1 text-xs text-muted">{t("cancelIndependence")}</p>
          <label className="mt-2.5 flex items-start gap-2.5 text-sm font-semibold text-ink">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-[#7C5CD6]"
            />
            <span>{te("purchase.consent", { price: wire.displayPrice })}</span>
          </label>
          <div className="mt-3">
            <Button onClick={() => void startCheckout()} disabled={!consent || busy} variant="secondary" className="min-h-[44px]">
              {busy ? te("purchase.starting") : te("purchase.cta")}
            </Button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-sm font-semibold text-error">
              {error}
            </p>
          )}
        </div>
      )}

      {state === "managed_by_another_origin" && originLabel && (
        <p className="mt-3 text-sm font-bold text-sky-800">{te("managedElsewhere", { origin: originLabel })}</p>
      )}

      <FocusCenterLink label={t("openCenter")} learnerId={learnerId} />
    </Card>
  );
}

function Eyebrow() {
  const t = useTranslations("parent.focus.addonCard");
  return (
    <span className="inline-flex items-center gap-1.5 rounded-pill bg-primary/10 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-primary">
      <Sparkles className="size-3" aria-hidden /> {t("eyebrow")}
    </span>
  );
}

function FocusCenterLink({ label, learnerId }: { label: string; learnerId?: string }) {
  return (
    <Link
      href={learnerId ? `/parent/focus?learner=${encodeURIComponent(learnerId)}` : "/parent/focus"}
      className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-extrabold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      {label} <ArrowRight className="size-[15px]" aria-hidden />
    </Link>
  );
}
