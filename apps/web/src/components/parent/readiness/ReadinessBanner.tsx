"use client";

/**
 * ReadinessBanner (design doc 05, board 1a/1d) — the 5 banner states from the
 * CANONICAL readiness status. Always names the exact next action; the CTA is
 * state-driven and never dead. blocked_by_policy names the org and, when the
 * deployment exposes one, the policy owner (no owner → the no-owner variant,
 * never an invented name).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Clock, HandHelping, Landmark, Sparkles } from "lucide-react";
import type { BaselineReadiness } from "@/lib/api";
import { bannerStateFor, blockingOrgSource, unmetRequiredCount } from "@/lib/readiness/model";
import { orgLabelFor } from "./RequirementChip";
import { cn } from "@/lib/cn";

export function ReadinessBanner({
  readiness,
  learnerName,
  onStartBaseline,
  policyOwner,
}: {
  readiness: BaselineReadiness;
  learnerName: string;
  /** Present ⇒ the Ready CTA routes into the baseline start. */
  onStartBaseline?: () => void;
  /** Escalation owner display name when the policy exposes one. */
  policyOwner?: string | null;
}) {
  const t = useTranslations("parent.readiness");
  const state = bannerStateFor(readiness);
  const n = unmetRequiredCount(readiness);
  const org = blockingOrgSource(readiness);
  const orgLabel = org ? orgLabelFor(t, org) : t("banner.orgDistrict");

  const META: Record<
    string,
    { icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>; tone: string; title: string; body: string }
  > = {
    ready: {
      icon: CheckCircle2,
      tone: "border-emerald-200 bg-emerald-50 text-emerald-900",
      title: t("banner.ready"),
      body: t("banner.readyBody", { learner: learnerName }),
    },
    ready_optional_pending: {
      icon: Sparkles,
      tone: "border-teal-200 bg-teal-50 text-teal-900",
      title: t("banner.readyOptionalPending"),
      body: t("banner.readyOptionalPendingBody", { learner: learnerName }),
    },
    waiting_for_required_inputs: {
      icon: Clock,
      tone: "border-amber-200 bg-amber-50 text-amber-900",
      title: t("banner.waiting", { n }),
      body: t("banner.waitingBody"),
    },
    needs_parent_decision: {
      icon: HandHelping,
      tone: "border-orange-200 bg-orange-50 text-orange-900",
      title: t("banner.needsDecision"),
      body: t("banner.needsDecisionBody"),
    },
    blocked_by_policy: {
      icon: Landmark,
      tone: "border-rose-200 bg-rose-50 text-rose-900",
      title: policyOwner
        ? t("banner.blockedByPolicy", { org: orgLabel, owner: policyOwner })
        : t("banner.blockedByPolicyNoOwner", { org: orgLabel }),
      body: t("banner.blockedByPolicyBody", { org: orgLabel }),
    },
  };
  const meta = META[state];
  const Icon = meta.icon;
  const showStart = (state === "ready" || state === "ready_optional_pending") && readiness.canStart && onStartBaseline;

  return (
    // data-state is the canonical banner state (doc 09: journeys wait on
    // state by id, never on copy).
    <div
      role="status"
      data-testid="readiness-banner"
      data-state={state}
      className={cn("flex flex-wrap items-start gap-3.5 rounded-lg border p-5", meta.tone)}
    >
      <Icon className="mt-0.5 size-6 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <div className="font-heading text-lg font-bold">{meta.title}</div>
        <p className="mt-0.5 text-sm leading-relaxed opacity-90">{meta.body}</p>
      </div>
      {showStart && (
        <button
          type="button"
          onClick={onStartBaseline}
          className="rounded-lg bg-gradient-primary px-4 py-2.5 font-heading text-sm font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("banner.readyCta")}
        </button>
      )}
    </div>
  );
}
