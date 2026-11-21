/**
 * Phase F1 — plan presentation, AFTER the starter profile (scope decision).
 *
 * This screen is a PLACEMENT + Free-one-tap wrapper. Free is a single action
 * against the server-confirmed free activation (billing-svc) and resolves
 * inline. Choosing a PAID plan hands off to the EXISTING Billing screen —
 * the one surface that already owns the store rails, server verification,
 * pending states and Restore Purchases — with the learner and plan
 * preselected (the same ?learnerId&plan contract the web upgrade route uses).
 * Purchase machinery is reused, never reimplemented; when the entitlement
 * confirms, the flow's re-read resolves the plan step.
 *
 * Prices render through the REAL PlanStoreCard contract: store-localized on
 * store rails, catalog label only off them. No price is ever hardcoded here.
 */
import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../../../components/ApprovedType";
import { C, FONT, RADIUS } from "@mobile/theme";
import { PlanStoreCard } from "@mobile/components/billing/PlanStoreCard";
import { useTranslations } from "@mobile/i18n";
import { MIN_TARGET } from "../accessibility/a11y";
import { emitActivationEvent } from "../analytics/events";
import { ActivationScaffold, StepHeading } from "../components/ActivationScaffold";
import { AlreadyCoveredError, type CoveringPlan } from "../api/activationApi";

export interface PlanScreenProps {
  learnerName: string;
  /** Catalog feature lines + price labels (billing-entitlements PLAN_CATALOG). */
  planMeta: Record<"pro" | "premium", { name: string; priceLabel: string; trialDays: number }> | null;
  /** Store-localized price per paid plan (null while loading on a store rail). */
  storePriceFor: (plan: "pro" | "premium") => string | null;
  storeRail: "storekit" | "play" | "none";
  /** The plan already resolved server-side (existing subscriber, journey 4). */
  alreadyResolvedPlan: "free" | "pro" | "premium" | "enterprise" | null;
  onContinueFree: () => Promise<void>; // server-confirmed activateFree
  onChoosePaid: (plan: "pro" | "premium") => void; // hands off to existing Billing
  onRestore: () => void; // existing Billing restore surface
  onResolved: () => void;
}

export function PlanScreen(p: PlanScreenProps) {
  const t = useTranslations("activation.plan");
  const [freeBusy, setFreeBusy] = React.useState(false);
  const [freeError, setFreeError] = React.useState<string | null>(null);
  // The server answered "Continue with Free" by confirming THIS learner is
  // already covered by a live paid/sponsored plan (AlreadyCoveredError):
  // the same no-resell surface as an existing subscriber, never the failure
  // copy (h4 — parity with the onboarding PlanStep).
  const [coveredBy, setCoveredBy] = React.useState<CoveringPlan | null>(null);
  React.useEffect(() => {
    emitActivationEvent("activation_plan_viewed", { placement: "after_preview" });
  }, []);

  // Journey 4 — an existing subscriber is never re-sold: acknowledge and move on.
  if (p.alreadyResolvedPlan || coveredBy) {
    return (
      <ActivationScaffold
        testID="act-plan-resolved"
        cta={{ label: t("resolvedCta"), onPress: p.onResolved, testID: "act-plan-resolved-continue" }}
      >
        <StepHeading title={t("resolvedTitle")} sub={t("resolvedBody", { name: p.learnerName })} />
      </ActivationScaffold>
    );
  }

  const continueFree = async () => {
    if (freeBusy) return;
    setFreeBusy(true);
    setFreeError(null);
    try {
      await p.onContinueFree(); // no fake success: throws on failure
      emitActivationEvent("activation_plan_resolved", { plan: "free", rail: "none", outcome: "confirmed" });
      p.onResolved();
    } catch (err) {
      if (err instanceof AlreadyCoveredError) setCoveredBy(err.plan);
      else setFreeError(t("failedBody"));
    } finally {
      setFreeBusy(false);
    }
  };

  const storeUnavailable =
    p.storeRail !== "none" && p.storePriceFor("pro") == null && p.storePriceFor("premium") == null;

  return (
    <ActivationScaffold testID="act-plan-screen">
      <StepHeading title={t("title")} sub={t("sub", { name: p.learnerName })} />

      {/* Free — always first, always renderable (needs no store), one action. */}
      <View style={{ borderWidth: 2, borderColor: C.green, backgroundColor: C.successWash, borderRadius: RADIUS.xl, padding: 15, marginTop: 14 }} testID="act-plan-free-card">
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 17, color: C.ink }}>{t("freeName")}</Text>
          <Text style={{ fontWeight: "800", fontSize: 15, color: C.ink }}>{t("freePrice")}</Text>
        </View>
        <Text style={{ fontSize: 12, color: C.ink2, fontWeight: "600", lineHeight: 18, marginTop: 4 }}>{t("freeFeatures")}</Text>
        <Pressable
          onPress={continueFree}
          disabled={freeBusy}
          accessibilityRole="button"
          accessibilityState={{ disabled: freeBusy, busy: freeBusy }}
          testID="plan-free-continue"
          style={({ pressed }) => [
            { minHeight: 48, borderRadius: RADIUS.pill, backgroundColor: C.green, alignItems: "center", justifyContent: "center", marginTop: 10 },
            (pressed || freeBusy) && { opacity: 0.85 },
          ]}
        >
          <Text style={{ color: C.white, fontWeight: "800", fontSize: 14.5 }}>{freeBusy ? t("freeWorking") : t("freeCta")}</Text>
        </Pressable>
        {freeError ? (
          <Text accessibilityLiveRegion="polite" style={{ marginTop: 8, fontSize: 12, fontWeight: "700", color: C.dangerInk }}>
            {freeError}
          </Text>
        ) : null}
      </View>

      {storeUnavailable ? (
        <View style={{ borderWidth: 1, borderColor: C.warnBorder, backgroundColor: C.warnWash, borderRadius: RADIUS.xl, padding: 15, marginTop: 10 }} testID="act-plan-unavailable">
          <Text style={{ fontFamily: FONT.heading, fontWeight: "600", fontSize: 15, color: C.ink }}>{t("unavailableTitle")}</Text>
          <Text style={{ fontSize: 12.5, color: C.muted, fontWeight: "600", lineHeight: 18, marginTop: 3 }}>{t("unavailableBody")}</Text>
        </View>
      ) : (
        (["pro", "premium"] as const).map((planId) => {
          const meta = p.planMeta?.[planId] ?? null;
          return (
            <View key={planId} style={{ marginTop: 10 }}>
              <PlanStoreCard
                testID={`plan-${planId}-card`}
                name={meta?.name ?? t(planId === "pro" ? "proName" : "premiumName")}
                selected={false}
                onPress={() => p.onChoosePaid(planId)}
                features={((): string[] => {
                  // Array message form (house MT pipeline); a non-array
                  // catalog value degrades to a single line, never a crash.
                  const raw = t.raw(planId === "pro" ? "proFeatures" : "premiumFeatures");
                  return Array.isArray(raw) ? raw.map(String) : [String(raw)];
                })()}
                currentLabel={null}
                storeRail={p.storeRail !== "none"}
                storePrice={p.storeRail === "none" ? null : p.storePriceFor(planId)}
                storePriceLoadingLabel={t("storePriceLoading")}
                offerChip={null}
                catalogPrice={meta?.priceLabel ?? ""}
                perMonthLabel={t("perLearnerMonth")}
              />
              {meta ? (
                <Text style={{ fontSize: 11, fontWeight: "700", color: C.muted, marginTop: 4, marginLeft: 4 }}>
                  {t("trialTerms", { days: meta.trialDays, plan: meta.name })}
                </Text>
              ) : null}
            </View>
          );
        })
      )}

      <View style={{ flexDirection: "row", justifyContent: "center", gap: 18, marginTop: 14 }}>
        <Pressable onPress={p.onRestore} accessibilityRole="button" testID="plan-restore" style={{ minHeight: MIN_TARGET, justifyContent: "center" }}>
          <Text style={{ fontSize: 12.5, fontWeight: "800", color: C.primary }}>{t("restore")}</Text>
        </Pressable>
      </View>
    </ActivationScaffold>
  );
}
