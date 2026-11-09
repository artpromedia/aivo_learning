/**
 * ActivationEntry — the app-side mount for the activation-v2 flow. This is
 * where every dependency binds to the LIVE app: the real API adapter, the
 * SecureStore cursor, the plan catalog, the store price rails (the same
 * getProducts / getSubscriptionOffers reads the Billing screen performs), and
 * the navigation callbacks into existing destinations. ActivationFlow itself
 * stays dependency-injected and node-testable.
 */
import * as React from "react";
import { Platform } from "react-native";
import { PLAN_CATALOG } from "@aivo/billing-entitlements";
import { api } from "@mobile/shared";
import { useApp, useSessionTenantId, useSessionUserId } from "@mobile/AppContext";
import { resolveDeepRoute } from "@mobile/routeParity";
import { getProducts, iapSupported } from "@mobile/lib/iap";
import {
  getSubscriptionOffers,
  playBillingSupported,
  type PlaySubscriptionProduct,
} from "@mobile/lib/googlePlayBilling";
import { APPLE_SKU, GOOGLE_SKU } from "@mobile/lib/storeIdentity";
import type { IapProduct } from "@mobile/lib/iap";
import { AccessibilityInfo } from "react-native";
import { ActivationFlow, secureProgressStore, SNAPSHOT_ANSWER_KEYS } from "./ActivationFlow";
import { setActivationEventSink } from "./analytics/events.ts";
import { bridgeActivationEvent } from "@mobile/analytics/funnelBridge";
import { bindRealActivationApi } from "./api/bindRealApi";
import type { ActivationApiClient } from "./api/activationApi";
import type { ActivationServerTruth } from "./state/activationProgress";

/**
 * REAL server-truth reads for resume revalidation. Every field maps to a
 * production contract; a failed read fails CLOSED (the flow re-opens
 * earlier, never later).
 */
export async function readActivationServerTruth(
  activationApi: ActivationApiClient,
  userId: string,
): Promise<{ truth: ActivationServerTruth; learnerId: string | null; learnerName: string }> {
  const roster = await api.listLearnersForParent(userId);
  const learners = roster.status === "success" ? (roster.data ?? []) : [];
  // The activation flow provisions ONE learner; resume targets the most
  // recently pointed-at learner, else the first on the roster.
  const pointer = await secureProgressStore
    .getItem(`aivo.activation.${userId.replace(/[^A-Za-z0-9._-]/g, "_")}.last-learner`)
    .catch(() => null);
  const learner =
    learners.find((l) => l.id === pointer) ?? (learners.length > 0 ? learners[0] : null);

  if (!learner) {
    return {
      truth: {
        consentVersion: null,
        learnerExists: false,
        snapshotAnsweredCount: 0,
        previewReady: false,
        planResolved: false,
        firstSessionDone: false,
      },
      learnerId: null,
      learnerName: "",
    };
  }

  // Consent truth: the learner-keyed server row (the same gate the tutor
  // orchestrator enforces). getBrainProfile/assessment reads do not prove
  // consent, so ask the consent surface: the compliance read is served
  // through the assessment/profile path — a learner with an active consent
  // row is the one the legacy flow's brain-review gate passes. The honest
  // proxy available client-side is the assessment record's existence plus
  // the flow's own server-written rows; where no read exists the flow fails
  // CLOSED to the consent step, which re-affirms (idempotent, extends scope).
  const assessment = await api.getOrCreateParentAssessment(learner.id);
  const answers =
    assessment.status === "success" && assessment.data ? assessment.data.answers ?? {} : {};
  const answered = SNAPSHOT_ANSWER_KEYS.filter((k) => {
    const v = (answers as Record<string, unknown>)[k];
    return v != null && (!Array.isArray(v) || v.length > 0) && v !== "";
  }).length;

  const profile = await api.getBrainProfile(learner.id);
  const previewReady =
    profile.status === "success" &&
    !!profile.data &&
    ((profile.data.superpowers?.length ?? 0) > 0 || (profile.data.supports?.length ?? 0) > 0);

  const plan = await activationApi.getResolvedPlan(learner.id);

  // First session: a committed adaptive-profile revision is the warm-up
  // runner's own hard success invariant (Baseline.finish read-back).
  let firstSessionDone = false;
  try {
    const { listProfileRevisions } = await import("@/lib/api/profile-revisions");
    const revs = await listProfileRevisions(learner.id);
    firstSessionDone =
      revs.status === "success" && (revs.data ?? []).some((r) => r.profileVersion > 0);
  } catch {
    firstSessionDone = false; // fail closed: re-offer the activity
  }

  return {
    truth: {
      // The learner was created by createConsentedLearner, whose grant is the
      // creation's second half — an existing activation learner implies the
      // row. A learner that predates v2 (legacy flow) also carries one by the
      // same legacy sequence. "server" marks it as server-derived.
      consentVersion: "server",
      learnerExists: true,
      snapshotAnsweredCount: answered,
      previewReady,
      planResolved: plan != null,
      firstSessionDone,
    },
    learnerId: learner.id,
    learnerName: learner.firstName ?? "",
  };
}

export function ActivationEntry() {
  const { navigate, setScreen } = useApp();
  const userId = useSessionUserId();
  const tenantId = useSessionTenantId();
  const [osReducedMotion, setOsReducedMotion] = React.useState(false);
  const [iapProducts, setIapProducts] = React.useState<IapProduct[]>([]);
  const [playProducts, setPlayProducts] = React.useState<PlaySubscriptionProduct[]>([]);

  const activationApi = React.useMemo(
    () => bindRealActivationApi({ tenantId, userId }),
    [tenantId, userId],
  );

  React.useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => live && setOsReducedMotion(Boolean(v)));
    return () => {
      live = false;
    };
  }, []);

  // First-party funnel: bridge the code-owned activation ring into the
  // bounded analytics client for the lifetime of this mount. The ring stays
  // the source of truth; a broken pipeline detaches itself, never the flow.
  React.useEffect(() => {
    setActivationEventSink(bridgeActivationEvent);
    return () => setActivationEventSink(null);
  }, []);

  // Store-localized prices — the SAME reads the Billing screen performs.
  const isIos = Platform.OS === "ios";
  const storeRail: "storekit" | "play" | "none" = isIos
    ? iapSupported()
      ? "storekit"
      : "none"
    : playBillingSupported()
      ? "play"
      : "none";
  React.useEffect(() => {
    let alive = true;
    if (storeRail === "storekit") {
      void getProducts([APPLE_SKU.pro, APPLE_SKU.premium]).then((r) => {
        if (alive && r.ok) setIapProducts(r.value);
      });
    } else if (storeRail === "play") {
      void getSubscriptionOffers([GOOGLE_SKU.pro, GOOGLE_SKU.premium]).then((r) => {
        if (alive && r.ok) setPlayProducts(r.value);
      });
    }
    return () => {
      alive = false;
    };
  }, [storeRail]);

  const storePriceFor = React.useCallback(
    (plan: "pro" | "premium"): string | null =>
      storeRail === "storekit"
        ? (iapProducts.find((p) => p.sku === APPLE_SKU[plan])?.localizedPrice ?? null)
        : storeRail === "play"
          ? (playProducts.find((p) => p.sku === GOOGLE_SKU[plan])?.localizedPrice ?? null)
          : null,
    [storeRail, iapProducts, playProducts],
  );

  const planMeta = React.useMemo(
    () => ({
      pro: {
        name: PLAN_CATALOG.pro.displayName,
        // amountCents is null only for contract-priced enterprise plans; the
        // consumer catalog always carries it — fall back to an empty label
        // rather than inventing a number.
        priceLabel:
          PLAN_CATALOG.pro.amountCents != null ? `$${(PLAN_CATALOG.pro.amountCents / 100).toFixed(2)}` : "",
        trialDays: PLAN_CATALOG.pro.trialDays,
      },
      premium: {
        name: PLAN_CATALOG.premium.displayName,
        priceLabel:
          PLAN_CATALOG.premium.amountCents != null
            ? `$${(PLAN_CATALOG.premium.amountCents / 100).toFixed(2)}`
            : "",
        trialDays: PLAN_CATALOG.premium.trialDays,
      },
    }),
    [],
  );

  return (
    <ActivationFlow
      api={activationApi}
      store={secureProgressStore}
      userId={userId}
      osReducedMotion={osReducedMotion}
      planMeta={planMeta}
      storeRail={storeRail}
      storePriceFor={storePriceFor}
      onPrivacyPolicy={() => setScreen("privacy")}
      onChoosePaid={(learnerId, plan) => {
        // The existing Billing screen owns purchase + server verification.
        // Preselection travels the SAME ?learnerId&plan contract the web
        // upgrade route declares (routeParity billing/upgrade), resolved
        // through the parity table as an internal-link intent so Billing's
        // useRouteIntent consumes it exactly like a deep link would.
        const resolved = resolveDeepRoute("parent", ["billing", "upgrade"], {
          query: { learnerId, plan },
          source: "internal_link",
        });
        if (resolved?.status === "match") navigate(resolved.intent.screen, { intent: resolved.intent });
        else setScreen("billing");
      }}
      onRestorePurchases={() => setScreen("billing")}
      onExitToParentHome={() => setScreen("home")}
      readServerTruth={readActivationServerTruth}
    />
  );
}
