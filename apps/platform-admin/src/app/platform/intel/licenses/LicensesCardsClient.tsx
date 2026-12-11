"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { GatedButton, IntelReceiptHost, useIntelReceipts } from "@/components/intel/IntelActions";
import { IntelConfirmDialog, type IntelConfirmConfig } from "@/components/intel/IntelConfirmDialog";
import { ConsoleFooter, IntelBadge, MonoCode, type IntelTone } from "@/components/intel/IntelChrome";
import { bffMutate } from "@/lib/platform-api/client";
import {
  SOURCE_CARD_CLASSIFICATIONS,
  sourceCardAttention,
  type IntelSourceCardRow,
  type SourceCardClassification,
  type SourceCardState,
} from "@/lib/platform-api/intel-source-cards";
import { requiresCaption, type IntelRole, type IntelRoleTranslator } from "@/lib/rbac/intel";

/**
 * Training-source cards (CC-11) — the per-source/document/item/asset rights
 * record, rendered from REAL registry rows, with the two governed operator
 * actions the Licenses console owns: record a signed classify decision and
 * revoke a revision. Both go through the platform BFF, which attaches the
 * server-authoritative session identity (`x-aivo-user`, `x-aivo-active-role`)
 * that model-serving-svc binds the decision to — the body's actorId/actorRole
 * can neither impersonate another operator nor claim a seat the session
 * does not hold. Role gating here is UX (GatedButton); the service
 * re-authorizes every call. Nothing on this surface is invented: after a
 * mutation the page re-reads the registry (`router.refresh()` inside
 * useStepUp), the same pattern the shell's notification and step-up flows use.
 *
 * C02 / D01: decide and revoke are DATED HUMAN DECISIONS on the BFF
 * allowlist (`model_program.source_card.decide` → model_program.approve,
 * `…revoke` → model_program.revoke; both step-up gated). They run through
 * the shared `useStepUp` runner with the registered HighRiskOperationKey:
 * the first attempt goes without a grant; on `step_up_required` the
 * StepUpDialog opens and the mutation is retried with the EXACT single-use
 * grant as `bffMutate`'s 4th argument (`x-step-up-token`), which the BFF
 * binds into the human delegation. Payloads are unchanged.
 */

/** Closed classification vocabulary → tone. Only TRAINING_CANDIDATE reads green. */
const CLASSIFICATION_TONE: Record<SourceCardClassification, IntelTone> = {
  TRAINING_CANDIDATE: "ok",
  KT_POLICY_RESEARCH_CANDIDATE: "violet",
  REFERENCE_OR_RAG_ONLY: "info",
  EVALUATION_ONLY: "info",
  HOLD_RIGHTS_UNCLEAR: "warn",
  REJECTED: "danger",
};

const CARD_STATE_TONE: Record<SourceCardState, IntelTone> = {
  awaiting_review: "info",
  pending_second_approval: "warn",
  decided: "neutral",
  superseded: "neutral",
  revoked: "danger",
};

/** What each decision DOES (the confirm dialog's red panel), from the contract's gate rules. */
/** Number of impact lines per classification; copy lives at `impact.<CLASS>.l<n>`. */
const CLASSIFICATION_IMPACT_LINES: Record<SourceCardClassification, number> = {
  TRAINING_CANDIDATE: 3,
  KT_POLICY_RESEARCH_CANDIDATE: 2,
  REFERENCE_OR_RAG_ONLY: 2,
  EVALUATION_ONLY: 2,
  HOLD_RIGHTS_UNCLEAR: 2,
  REJECTED: 2,
};

interface DecisionResponse {
  decided?: boolean;
  state?: string;
  classification?: string | null;
  trainingEligible?: boolean;
  event?: { eventId?: string };
}

interface RevokeResponse {
  revoked?: boolean;
  event?: { eventId?: string };
  revokedDescendantCardIds?: string[];
  tombstonedTrainingSourceIds?: string[];
  flaggedManifestIds?: string[];
  flaggedCampaignIds?: string[];
}

/** One tri-state rights fact as a pill; `unclear` is never green. */
function FactPill({ label, value }: { label: string; value: string | null }) {
  const t = useTranslations("platformB.intelPages.licenses.cards");
  const tone: IntelTone =
    value == null
      ? "neutral"
      : value === "permitted" || value === "does_not_apply" || value === "none" || value === "not_required"
        ? "ok"
        : value === "unclear" || value === "possible"
          ? "warn"
          : "danger";
  return (
    <IntelBadge tone={tone} title={`${label}: ${value ?? t("notRecorded")}`}>
      {label} · {value == null ? "—" : value.replace(/_/g, " ")}
    </IntelBadge>
  );
}

const stampUtc = () => new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";

export interface LicensesCardsClientProps {
  /** Registry rows (null when the registry read failed — nothing is rendered as real). */
  cards: IntelSourceCardRow[] | null;
  cardsState: string;
  cardsSource: string;
  cardsReadAt: string;
  cardsReasonCode: string | null;
  intelRole: IntelRole;
  /** The session user id the BFF forwards as x-aivo-user — the decision's attributed actor. */
  operatorId: string;
  operatorName: string;
  /** Shown in the step-up dialog's operator card (optional until the page passes it). */
  operatorEmail?: string;
  /** Server-computed instant for attention codes (avoids a client/server clock mismatch). */
  nowIso: string;
  allowDecision?: boolean;
  allowRevocation?: boolean;
}

export function LicensesCardsClient(props: LicensesCardsClientProps) {
  return (
    <IntelReceiptHost>
      <CardsInner {...props} />
    </IntelReceiptHost>
  );
}

function CardsInner({
  cards,
  cardsState,
  cardsSource,
  cardsReadAt,
  cardsReasonCode,
  intelRole,
  operatorId,
  operatorName,
  operatorEmail,
  nowIso,
  allowDecision = true,
  allowRevocation = true,
}: LicensesCardsClientProps) {
  const common = useTranslations("platformB.common");
  const roleT = useTranslations("platformB.intelRoles") as unknown as IntelRoleTranslator;
  const t = useTranslations("platformB.intelPages.licenses.cards");
  const { push } = useIntelReceipts();
  const operator: Operator = useMemo(
    () => ({
      name: operatorName,
      email: operatorEmail ?? "",
      initials: operatorName.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase(),
    }),
    [operatorName, operatorEmail],
  );
  const { run, node } = useStepUp(operator);
  const [confirm, setConfirm] = useState<IntelConfirmConfig | null>(null);
  const [chooserFor, setChooserFor] = useState<string | null>(null);
  const [busyCard, setBusyCard] = useState<string | null>(null);
  const rows = cards ?? [];
  const eligibleNow = rows.filter((c) => c.trainingEligibleNow).length;
  const lapsed = rows.filter((c) => c.trainingEligible && !c.trainingEligibleNow).length;
  const awaiting = rows.filter((c) => c.state === "awaiting_review" || c.state === "pending_second_approval").length;

  async function decide(card: IntelSourceCardRow, classification: SourceCardClassification, rationale: string) {
    setBusyCard(card.cardId);
    try {
      // model_program.source_card.decide → capability model_program.approve
      // (step-up). useStepUp re-invokes this closure with the exact grant
      // after elevation; `step_up_required` is its signal, not a failure.
      await run("model_program.approve", t("stepUp.sign", { classification, source: card.sourceId }), async (stepUpToken) => {
        const res = await bffMutate<DecisionResponse>(
          "POST",
          `model-serving/internal/model-program/source-cards/${card.cardId}/decide`,
          {
            actorId: operatorId,
            actorRole: intelRole,
            classification,
            rationale,
            cardDigestSeen: card.cardDigest,
          },
          stepUpToken,
        );
        if (res.status === "success") {
          const eventId = res.data.event?.eventId;
          const stateKey = `states.${res.data.state ?? ""}`;
          const commonStatusKey = `statuses.${res.data.state ?? ""}`;
          const stateLabel = t.has(stateKey)
            ? t(stateKey)
            : common.has(commonStatusKey)
              ? common(commonStatusKey)
              : common("unknown");
          push({
            action: t(res.data.trainingEligible ? "receipts.decisionEligible" : "receipts.decision", { classification, state: stateLabel }),
            target: `${card.sourceId} · ${card.version} · rev ${card.revision}`,
            receiptId: eventId ? eventId.slice(0, 16) : "no-event-id",
            atUtc: stampUtc(),
            actor: operatorName,
          });
        } else if (!(res.status === "error" && res.error === "step_up_required")) {
          push({
            action: t("receipts.decisionRefused"),
            target: `${card.sourceId}: ${res.status === "error" ? res.error : t("receipts.noResponse")}`,
            receiptId: "no-receipt",
            atUtc: stampUtc(),
            actor: operatorName,
          });
        }
        return res;
      });
    } finally {
      setBusyCard(null);
    }
  }

  async function revoke(card: IntelSourceCardRow, reason: string) {
    setBusyCard(card.cardId);
    try {
      // model_program.source_card.revoke → capability model_program.revoke (step-up).
      await run("model_program.revoke", t("stepUp.revoke", { source: card.sourceId, version: card.version }), async (stepUpToken) => {
        const res = await bffMutate<RevokeResponse>(
          "POST",
          `model-serving/internal/model-program/source-cards/${card.cardId}/revoke`,
          { actorId: operatorId, actorRole: intelRole, reason },
          stepUpToken,
        );
        if (res.status === "success") {
          const d = res.data;
          push({
            action: t("receipts.revoked", {
              descendants: d.revokedDescendantCardIds?.length ?? 0,
              sources: d.tombstonedTrainingSourceIds?.length ?? 0,
              manifests: d.flaggedManifestIds?.length ?? 0,
              campaigns: d.flaggedCampaignIds?.length ?? 0,
            }),
            target: `${card.sourceId} · ${card.version} · rev ${card.revision}`,
            receiptId: d.event?.eventId ? d.event.eventId.slice(0, 16) : "no-event-id",
            atUtc: stampUtc(),
            actor: operatorName,
          });
        } else if (!(res.status === "error" && res.error === "step_up_required")) {
          push({
            action: t("receipts.revokeRefused"),
            target: `${card.sourceId}: ${res.status === "error" ? res.error : t("receipts.noResponse")}`,
            receiptId: "no-receipt",
            atUtc: stampUtc(),
            actor: operatorName,
          });
        }
        return res;
      });
    } finally {
      setBusyCard(null);
    }
  }

  function confirmDecide(card: IntelSourceCardRow, classification: SourceCardClassification) {
    setChooserFor(null);
    const grantLike = classification === "TRAINING_CANDIDATE" || classification === "KT_POLICY_RESEARCH_CANDIDATE";
    setConfirm({
      title: t("decide.title", { classification, source: card.sourceId }),
      body: t("decide.body", { title: card.title, version: card.version, revision: card.revision }),
      tone: classification === "REJECTED" ? "danger" : "warn",
      impact: Array.from({ length: CLASSIFICATION_IMPACT_LINES[classification] }, (_, i) => t(`impact.${classification}.l${i + 1}`)),
      recovery: [
        t("decide.recovery1"),
        t("decide.recovery2"),
      ],
      affected: [
        { label: t("decide.digestSeen"), value: card.cardDigest ? `${card.cardDigest.slice(0, 18)}…` : t("unknown") },
        { label: t("decide.decisionsOnRecord"), value: String(card.decisionCount ?? 0) },
        { label: t("decide.automationSuggested"), value: card.suggestedClassification ?? "—" },
      ],
      typedKeyword: grantLike ? `GRANT ${card.sourceId}` : undefined,
      reasonPlaceholder: t("decide.reasonPlaceholder"),
      rolesCaption: requiresCaption("license.decide", roleT),
      confirmLabel: t("decide.confirm", { classification }),
      onConfirm: (reason) => decide(card, classification, reason),
    });
  }

  function confirmRevoke(card: IntelSourceCardRow) {
    setChooserFor(null);
    setConfirm({
      title: t("revoke.title", { source: card.sourceId, version: card.version }),
      body: t("revoke.body"),
      tone: "danger",
      impact: [
        t("revoke.impact1"),
        t("revoke.impact2"),
        t("revoke.impact3"),
      ],
      recovery: [t("revoke.recovery")],
      typedKeyword: `REVOKE ${card.sourceId}`,
      reasonPlaceholder: t("revoke.reasonPlaceholder"),
      rolesCaption: requiresCaption("license.decide", roleT),
      confirmLabel: t("revoke.confirm"),
      onConfirm: (reason) => revoke(card, reason),
    });
  }

  return (
    <section className="mt-6 rounded-lg border border-plane-200 bg-white ">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-plane-100 px-5 py-3">
        <div>
          <h2 className="font-heading text-base font-semibold text-ink">{t("heading")}</h2>
          <p className="text-xs font-semibold text-slate-500">
            {t("intro")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <IntelBadge tone="ok">{t("eligibleNowCount", { count: cards == null ? "—" : String(eligibleNow) })}</IntelBadge>
          <IntelBadge tone={lapsed > 0 ? "danger" : "neutral"}>{t("lapsedCount", { count: cards == null ? "—" : String(lapsed) })}</IntelBadge>
          <IntelBadge tone={awaiting > 0 ? "info" : "neutral"}>{t("awaitingCount", { count: cards == null ? "—" : String(awaiting) })}</IntelBadge>
          <MonoCode title={cardsSource}>{t("readAt", { state: cardsState, at: cardsReadAt.slice(11, 19) })}</MonoCode>
        </div>
      </div>
      {cards == null ? (
        <div className="px-5 py-10 text-center text-sm font-semibold text-freshness-unavailable">
          {t("unreadable")}
          {cardsReasonCode ? <MonoCode className="ml-1.5 text-red-700">{cardsReasonCode.toUpperCase()}</MonoCode> : null}
          {t("notRealData")}
        </div>
      ) : rows.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm font-semibold text-slate-500">
          {t.rich("empty", { code: (chunks) => <MonoCode>{chunks}</MonoCode> })}
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label={common("tableRegion")}
          className="overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
        >
          <table className="w-full min-w-[1320px] text-left text-sm">
            <thead>
              <tr className="border-b border-plane-100 text-xs font-extrabold text-slate-500">
                <th className="py-2.5 pl-5 pr-3">{t("cols.source")}</th>
                <th className="py-2.5 pr-3">{t("cols.licence")}</th>
                <th className="py-2.5 pr-3">{t("cols.rights")}</th>
                <th className="py-2.5 pr-3">{t("cols.term")}</th>
                <th className="py-2.5 pr-3">{t("cols.evidence")}</th>
                <th className="py-2.5 pr-3">{t("cols.suggested")}</th>
                <th className="py-2.5 pr-3">{t("cols.review")}</th>
                <th className="py-2.5 pr-3">{t("cols.state")}</th>
                <th className="py-2.5 pr-5">{t("cols.decide")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const attention = sourceCardAttention(c, nowIso);
                const terminal = c.state === "superseded" || c.state === "revoked";
                return (
                  <tr key={c.cardId} className="border-b border-plane-50 align-top hover:bg-aivo-primary/[0.03]">
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-bold text-ink">{c.title}</div>
                      <div className="text-xs font-semibold text-slate-500">
                        <MonoCode>{c.sourceId}</MonoCode> · {c.version} · {t("rev", { revision: c.revision })} · {c.level.replace(/_/g, " ")}
                        {c.parentSourceId ? (
                          <>
                            {" "}· {t("under")} <MonoCode>{c.parentSourceId}</MonoCode>
                          </>
                        ) : null}
                      </div>
                      <div className="text-xs font-semibold text-slate-500">
                        {c.authorityName ?? "—"} · {c.jurisdictionPath.join(" › ") || "—"} · {c.language ?? "—"}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <MonoCode>{c.licenceIdentifier ?? "—"}</MonoCode>
                      <div className="text-xs font-semibold text-slate-500">{t("owner", { owner: c.rightsOwner ?? "—" })}</div>
                      {c.licenceSnapshotSha256 ? (
                        <MonoCode title={`sha256:${c.licenceSnapshotSha256}`}>{t("termsDigest", { digest: c.licenceSnapshotSha256.slice(0, 10) })}</MonoCode>
                      ) : (
                        <IntelBadge tone="warn">{t("noSnapshot")}</IntelBadge>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex max-w-[300px] flex-wrap gap-1">
                        <FactPill label={t("facts.training")} value={c.modelTraining} />
                        <FactPill label={t("facts.commercial")} value={c.commercialUse} />
                        <FactPill label={t("facts.redistribution")} value={c.redistribution} />
                        <FactPill label={t("facts.noDerivatives")} value={c.noDerivatives} />
                        <FactPill label={t("facts.shareAlike")} value={c.shareAlike} />
                        <FactPill label={t("facts.trademark")} value={c.trademarkRestrictions} />
                        <FactPill label={t("facts.robots")} value={c.robotsOrApiTerms} />
                        <FactPill label={t("facts.childData")} value={c.childData} />
                        <FactPill label={t("facts.personalData")} value={c.personalData} />
                        {c.thirdPartyExclusionCount ? (
                          <IntelBadge tone="warn">{t("thirdPartyExclusions", { count: c.thirdPartyExclusionCount })}</IntelBadge>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-xs font-semibold tabular-nums text-slate-500">
                      {c.termsEffectiveFrom ?? "—"} → {c.termsEffectiveUntil ?? t("perpetual")}
                    </td>
                    <td className="py-3 pr-3 text-xs font-semibold text-slate-500">
                      {c.contentSha256 ? (
                        <MonoCode title={`sha256:${c.contentSha256}`}>{t("bytesDigest", { digest: c.contentSha256.slice(0, 10) })}</MonoCode>
                      ) : (
                        <IntelBadge tone="danger">{t("noRetrieval")}</IntelBadge>
                      )}
                      <div>
                        {c.retrievedAtUtc ? c.retrievedAtUtc.slice(0, 16).replace("T", " ") : "—"}
                        {c.httpStatus != null ? ` · HTTP ${c.httpStatus}` : ""}
                      </div>
                      {c.evidenceUri ? <MonoCode title={c.evidenceUri}>{c.evidenceUri.length > 28 ? `${c.evidenceUri.slice(0, 28)}…` : c.evidenceUri}</MonoCode> : null}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex flex-wrap items-center gap-1">
                        {c.suggestedClassification ? (
                          <IntelBadge tone={CLASSIFICATION_TONE[c.suggestedClassification]} title={t("suggestionTitle")}>
                            {c.suggestedClassification}
                          </IntelBadge>
                        ) : (
                          <IntelBadge tone="neutral">{t("noSuggestion")}</IntelBadge>
                        )}
                        <span className="text-slate-500">→</span>
                        {c.classification ? (
                          <IntelBadge tone={CLASSIFICATION_TONE[c.classification]} title={t("decidedTitle")}>
                            {c.classification}
                          </IntelBadge>
                        ) : (
                          <IntelBadge tone="neutral">{t("undecided")}</IntelBadge>
                        )}
                      </div>
                      {c.automationIssues.length > 0 ? (
                        <div className="mt-1 text-xs font-semibold text-slate-500">{c.automationIssues.join(", ")}</div>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3 text-xs font-semibold text-slate-500">
                      <div>{t("signedDecisions", { count: c.decisionCount ?? 0 })}</div>
                      <div>{c.reviewer ? t("reviewer", { reviewer: c.reviewer }) : t("noReviewer")}</div>
                      <div>{c.reviewedAtUtc ? t("reviewed", { at: c.reviewedAtUtc.slice(0, 10) }) : t("notReviewed")}</div>
                      <div>{c.reviewExpiresAtUtc ? t("expires", { at: c.reviewExpiresAtUtc.slice(0, 10) }) : t("noExpiry")}</div>
                    </td>
                    <td className="py-3 pr-3">
                      <IntelBadge tone={CARD_STATE_TONE[c.state]}>{t(`states.${c.state}`)}</IntelBadge>
                      {c.trainingEligibleNow ? (
                        <div className="mt-1">
                          <IntelBadge tone="ok" title={t("eligibleNowTitle")}>{t("eligibleNow")}</IntelBadge>
                        </div>
                      ) : c.trainingEligible ? (
                        <div className="mt-1">
                          <IntelBadge tone="danger" title={c.ineligibilityReason ?? t("eligibilityLapsed")}>{t("eligibilityLapsed")}</IntelBadge>
                        </div>
                      ) : null}
                      {attention ? (
                        <div className="mt-1">
                          <MonoCode className={attention.tone === "danger" ? "text-red-700" : attention.tone === "warn" ? "text-amber-700" : "text-sky-700"}>
                            {attention.code}
                          </MonoCode>
                        </div>
                      ) : null}
                      {c.revokedAt ? <div className="text-xs font-semibold text-red-700">{t("revokedAt", { at: c.revokedAt.slice(0, 10) })}</div> : null}
                    </td>
                    <td className="py-3 pr-5">
                      {terminal ? (
                        <IntelBadge tone={c.state === "revoked" ? "danger" : "neutral"}>
                          {c.state === "revoked" ? t("revokedTerminal") : t("supersededNote")}
                        </IntelBadge>
                      ) : (
                        <div className="flex flex-col items-start gap-1.5">
                          {!allowDecision ? null : chooserFor === c.cardId ? (
                            <div className="flex max-w-[260px] flex-wrap gap-1">
                              {SOURCE_CARD_CLASSIFICATIONS.map((cls) => (
                                <button
                                  key={cls}
                                  type="button"
                                  onClick={() => confirmDecide(c, cls)}
                                  className="rounded-lg border border-plane-200 bg-white px-2 py-1 text-xs font-extrabold tracking-wide text-ink hover:bg-aivo-primary/5"
                                >
                                  {cls}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setChooserFor(null)}
                                className="rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:text-ink"
                              >
                                {t("cancel")}
                              </button>
                            </div>
                          ) : (
                            <GatedButton
                              role={intelRole}
                              capability="license.decide"
                              variant="secondary"
                              className="!px-3 !py-1 text-xs"
                              disabled={busyCard === c.cardId || !c.cardDigest}
                              onClick={() => setChooserFor(c.cardId)}
                            >
                              {t("decideButton")}
                            </GatedButton>
                          )}
                          {allowRevocation && <GatedButton
                            role={intelRole}
                            capability="license.decide"
                            variant="danger"
                            className="!px-3 !py-1 text-xs"
                            disabled={busyCard === c.cardId}
                            onClick={() => confirmRevoke(c)}
                          >
                            {t("revokeButton")}
                          </GatedButton>}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <ConsoleFooter>
        <span>
          {t("footer.decisions")}
        </span>
        <span>{t("footer.roles")}</span>
      </ConsoleFooter>
      <IntelConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </section>
  );
}
