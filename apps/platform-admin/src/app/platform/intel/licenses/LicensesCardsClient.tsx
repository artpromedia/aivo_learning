"use client";

import { useMemo, useState } from "react";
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
import { requiresCaption, type IntelRole } from "@/lib/rbac/intel";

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
const CLASSIFICATION_IMPACT: Record<SourceCardClassification, string[]> = {
  TRAINING_CANDIDATE: [
    "Counts as ONE of the two distinct authorized approvals a training grant needs; a single approval leaves the card pending.",
    "Once two approvals stand, training sources bound to this card may enter dataset manifests — until the licence terms or the decision expire.",
    "Refused by the evidence if the card carries any hard blocker or unclear rights fact (ambiguity is resolved by a new evidence version, never an override).",
  ],
  KT_POLICY_RESEARCH_CANDIDATE: [
    "Permits knowledge-tracing / policy research use only; the generative-training gate stays closed.",
    "Needs two distinct authorized approvals and evidence without hard blockers.",
  ],
  REFERENCE_OR_RAG_ONLY: [
    "This card can NEVER pass the training-release gate.",
    "Retrieval into the governed raw zone for reference / RAG use is permitted by policy.",
  ],
  EVALUATION_ONLY: [
    "This card can NEVER pass the training-release gate.",
    "The material may be held for evaluation only.",
  ],
  HOLD_RIGHTS_UNCLEAR: [
    "Nothing may be downloaded into the raw zone or enter a manifest while the hold stands.",
    "Re-opens automatically when new evidence creates a new card revision.",
  ],
  REJECTED: [
    "Nothing may be downloaded or enter a manifest; a collection cannot launder this item through a wider licence.",
    "A later, narrower-or-equal decision is a NEW signed event; this one stays on the record.",
  ],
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
  const tone: IntelTone =
    value == null
      ? "neutral"
      : value === "permitted" || value === "does_not_apply" || value === "none" || value === "not_required"
        ? "ok"
        : value === "unclear" || value === "possible"
          ? "warn"
          : "danger";
  return (
    <IntelBadge tone={tone} title={`${label}: ${value ?? "not recorded"}`}>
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
}: LicensesCardsClientProps) {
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
      await run("model_program.approve", `Sign ${classification} for ${card.sourceId}`, async (stepUpToken) => {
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
          push({
            action: `Decision recorded — ${classification} → ${res.data.state ?? "?"}${res.data.trainingEligible ? " · training-eligible" : ""}`,
            target: `${card.sourceId} · ${card.version} · rev ${card.revision}`,
            receiptId: eventId ? eventId.slice(0, 16) : "no-event-id",
            atUtc: stampUtc(),
            actor: operatorName,
          });
        } else if (!(res.status === "error" && res.error === "step_up_required")) {
          push({
            action: "FAILED — decision refused",
            target: `${card.sourceId}: ${res.status === "error" ? res.error : "no response"}`,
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
      await run("model_program.revoke", `Revoke ${card.sourceId} · ${card.version}`, async (stepUpToken) => {
        const res = await bffMutate<RevokeResponse>(
          "POST",
          `model-serving/internal/model-program/source-cards/${card.cardId}/revoke`,
          { actorId: operatorId, actorRole: intelRole, reason },
          stepUpToken,
        );
        if (res.status === "success") {
          const d = res.data;
          push({
            action: `Revoked — ${d.revokedDescendantCardIds?.length ?? 0} descendant card(s), ${d.tombstonedTrainingSourceIds?.length ?? 0} training source(s) tombstoned, ${d.flaggedManifestIds?.length ?? 0} manifest(s) + ${d.flaggedCampaignIds?.length ?? 0} campaign(s) flagged`,
            target: `${card.sourceId} · ${card.version} · rev ${card.revision}`,
            receiptId: d.event?.eventId ? d.event.eventId.slice(0, 16) : "no-event-id",
            atUtc: stampUtc(),
            actor: operatorName,
          });
        } else if (!(res.status === "error" && res.error === "step_up_required")) {
          push({
            action: "FAILED — revocation refused",
            target: `${card.sourceId}: ${res.status === "error" ? res.error : "no response"}`,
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
      title: `Record ${classification} for ${card.sourceId}?`,
      body: `${card.title} · ${card.version} · rev ${card.revision}. Your reason becomes the signed event's rationale; the event binds the card digest you are looking at.`,
      tone: classification === "REJECTED" ? "danger" : "warn",
      impact: CLASSIFICATION_IMPACT[classification],
      recovery: [
        "Decisions are append-only: a later decision NARROWS this one; nothing edits or deletes it.",
        "Revoke the revision to withdraw eligibility entirely (propagates to descendants, manifests and campaigns).",
      ],
      affected: [
        { label: "Card digest seen", value: card.cardDigest ? `${card.cardDigest.slice(0, 18)}…` : "unknown" },
        { label: "Signed decisions on record", value: String(card.decisionCount ?? 0) },
        { label: "Automation suggested", value: card.suggestedClassification ?? "—" },
      ],
      typedKeyword: grantLike ? `GRANT ${card.sourceId}` : undefined,
      reasonPlaceholder: "What in the verbatim licence snapshot supports this decision?",
      rolesCaption: requiresCaption("license.decide"),
      confirmLabel: `Sign ${classification}`,
      onConfirm: (reason) => decide(card, classification, reason),
    });
  }

  function confirmRevoke(card: IntelSourceCardRow) {
    setChooserFor(null);
    setConfirm({
      title: `Revoke ${card.sourceId} · ${card.version}?`,
      body: "Revocation is terminal for this revision and propagates immediately.",
      tone: "danger",
      impact: [
        "Every descendant card is revoked (sticky — their own decisions cannot re-open them).",
        "Every training source bound to this card is tombstoned and its grants revoked.",
        "Manifests and campaigns that used it are flagged contains_revoked_source.",
      ],
      recovery: ["Import a NEW evidence version and have two authorized reviewers decide it again."],
      typedKeyword: `REVOKE ${card.sourceId}`,
      reasonPlaceholder: "Why is the rights position withdrawn?",
      rolesCaption: requiresCaption("license.decide"),
      confirmLabel: "Sign revocation",
      onConfirm: (reason) => revoke(card, reason),
    });
  }

  return (
    <section className="mt-6 rounded-[20px] border border-plane-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-plane-100 px-5 py-3">
        <div>
          <h2 className="font-heading text-[16px] font-semibold text-ink">Training-source cards</h2>
          <p className="text-[12px] font-semibold text-slate-400">
            Rights evidence per source, document, item and asset — automation suggests, two authorized reviewers decide, the narrowest licence wins.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <IntelBadge tone="ok">{cards == null ? "—" : String(eligibleNow)} training-eligible now</IntelBadge>
          <IntelBadge tone={lapsed > 0 ? "danger" : "neutral"}>{cards == null ? "—" : String(lapsed)} lapsed</IntelBadge>
          <IntelBadge tone={awaiting > 0 ? "info" : "neutral"}>{cards == null ? "—" : String(awaiting)} awaiting decision</IntelBadge>
          <MonoCode title={cardsSource}>{cardsState} · read {cardsReadAt.slice(11, 19)} UTC</MonoCode>
        </div>
      </div>
      {cards == null ? (
        <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-freshness-unavailable">
          The source-card registry could not be read
          {cardsReasonCode ? <MonoCode className="ml-1.5 text-red-600">{cardsReasonCode.toUpperCase()}</MonoCode> : null}
          . Nothing below is real data.
        </div>
      ) : rows.length === 0 ? (
        <div className="px-5 py-10 text-center text-[13.5px] font-semibold text-slate-400">
          No training-source cards imported — discovery missions import cards through the governed registry API
          (<MonoCode>ml/scripts/source_cards.py validate</MonoCode> first).
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1320px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-plane-100 text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-slate-400">
                <th className="py-2.5 pl-5 pr-3">Source · version · level</th>
                <th className="py-2.5 pr-3">Licence · snapshot</th>
                <th className="py-2.5 pr-3">Rights facts</th>
                <th className="py-2.5 pr-3">Term</th>
                <th className="py-2.5 pr-3">Evidence</th>
                <th className="py-2.5 pr-3">Suggested → decided</th>
                <th className="py-2.5 pr-3">Review</th>
                <th className="py-2.5 pr-3">State</th>
                <th className="py-2.5 pr-5">Decide</th>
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
                      <div className="text-[11.5px] font-semibold text-slate-400">
                        <MonoCode>{c.sourceId}</MonoCode> · {c.version} · rev {c.revision} · {c.level.replace(/_/g, " ")}
                        {c.parentSourceId ? (
                          <>
                            {" "}· under <MonoCode>{c.parentSourceId}</MonoCode>
                          </>
                        ) : null}
                      </div>
                      <div className="text-[11.5px] font-semibold text-slate-400">
                        {c.authorityName ?? "—"} · {c.jurisdictionPath.join(" › ") || "—"} · {c.language ?? "—"}
                      </div>
                    </td>
                    <td className="py-3 pr-3">
                      <MonoCode>{c.licenceIdentifier ?? "—"}</MonoCode>
                      <div className="text-[11px] font-semibold text-slate-400">owner {c.rightsOwner ?? "—"}</div>
                      {c.licenceSnapshotSha256 ? (
                        <MonoCode title={`sha256:${c.licenceSnapshotSha256}`}>terms sha256:{c.licenceSnapshotSha256.slice(0, 10)}…</MonoCode>
                      ) : (
                        <IntelBadge tone="warn">no licence snapshot</IntelBadge>
                      )}
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex max-w-[300px] flex-wrap gap-1">
                        <FactPill label="training" value={c.modelTraining} />
                        <FactPill label="commercial" value={c.commercialUse} />
                        <FactPill label="redistribution" value={c.redistribution} />
                        <FactPill label="no-derivatives" value={c.noDerivatives} />
                        <FactPill label="share-alike" value={c.shareAlike} />
                        <FactPill label="trademark" value={c.trademarkRestrictions} />
                        <FactPill label="robots/API" value={c.robotsOrApiTerms} />
                        <FactPill label="child data" value={c.childData} />
                        <FactPill label="personal data" value={c.personalData} />
                        {c.thirdPartyExclusionCount ? (
                          <IntelBadge tone="warn">{c.thirdPartyExclusionCount} third-party exclusion(s)</IntelBadge>
                        ) : null}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-[12.5px] font-semibold tabular-nums text-slate-500">
                      {c.termsEffectiveFrom ?? "—"} → {c.termsEffectiveUntil ?? "perpetual"}
                    </td>
                    <td className="py-3 pr-3 text-[11.5px] font-semibold text-slate-500">
                      {c.contentSha256 ? (
                        <MonoCode title={`sha256:${c.contentSha256}`}>bytes {c.contentSha256.slice(0, 10)}…</MonoCode>
                      ) : (
                        <IntelBadge tone="danger">no retrieval evidence</IntelBadge>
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
                          <IntelBadge tone={CLASSIFICATION_TONE[c.suggestedClassification]} title="Automation suggestion — never a decision">
                            {c.suggestedClassification}
                          </IntelBadge>
                        ) : (
                          <IntelBadge tone="neutral">no suggestion</IntelBadge>
                        )}
                        <span className="text-slate-300">→</span>
                        {c.classification ? (
                          <IntelBadge tone={CLASSIFICATION_TONE[c.classification]} title="In force by signed decision">
                            {c.classification}
                          </IntelBadge>
                        ) : (
                          <IntelBadge tone="neutral">undecided</IntelBadge>
                        )}
                      </div>
                      {c.automationIssues.length > 0 ? (
                        <div className="mt-1 text-[11px] font-semibold text-slate-400">{c.automationIssues.join(", ")}</div>
                      ) : null}
                    </td>
                    <td className="py-3 pr-3 text-[11.5px] font-semibold text-slate-500">
                      <div>{c.decisionCount ?? 0} signed decision(s)</div>
                      <div>{c.reviewer ? `reviewer ${c.reviewer}` : "no reviewer recorded"}</div>
                      <div>{c.reviewedAtUtc ? `reviewed ${c.reviewedAtUtc.slice(0, 10)}` : "not reviewed"}</div>
                      <div>{c.reviewExpiresAtUtc ? `expires ${c.reviewExpiresAtUtc.slice(0, 10)}` : "no review expiry"}</div>
                    </td>
                    <td className="py-3 pr-3">
                      <IntelBadge tone={CARD_STATE_TONE[c.state]}>{c.state.replace(/_/g, " ")}</IntelBadge>
                      {c.trainingEligibleNow ? (
                        <div className="mt-1">
                          <IntelBadge tone="ok" title="Live: the manifest gate accepts bound sources right now">training-eligible now</IntelBadge>
                        </div>
                      ) : c.trainingEligible ? (
                        <div className="mt-1">
                          <IntelBadge tone="danger" title={c.ineligibilityReason ?? "eligibility lapsed"}>eligibility lapsed</IntelBadge>
                        </div>
                      ) : null}
                      {attention ? (
                        <div className="mt-1">
                          <MonoCode className={attention.tone === "danger" ? "text-red-600" : attention.tone === "warn" ? "text-amber-700" : "text-sky-700"}>
                            {attention.code}
                          </MonoCode>
                        </div>
                      ) : null}
                      {c.revokedAt ? <div className="text-[11px] font-semibold text-red-700">revoked {c.revokedAt.slice(0, 10)}</div> : null}
                    </td>
                    <td className="py-3 pr-5">
                      {terminal ? (
                        <IntelBadge tone={c.state === "revoked" ? "danger" : "neutral"}>
                          {c.state === "revoked" ? "revoked — terminal" : "superseded — decide the current revision"}
                        </IntelBadge>
                      ) : (
                        <div className="flex flex-col items-start gap-1.5">
                          {chooserFor === c.cardId ? (
                            <div className="flex max-w-[260px] flex-wrap gap-1">
                              {SOURCE_CARD_CLASSIFICATIONS.map((cls) => (
                                <button
                                  key={cls}
                                  type="button"
                                  onClick={() => confirmDecide(c, cls)}
                                  className="rounded-lg border border-plane-200 bg-white px-2 py-1 text-[10.5px] font-extrabold tracking-wide text-ink hover:bg-aivo-primary/5"
                                >
                                  {cls}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setChooserFor(null)}
                                className="rounded-lg px-2 py-1 text-[10.5px] font-bold text-slate-400 hover:text-ink"
                              >
                                cancel
                              </button>
                            </div>
                          ) : (
                            <GatedButton
                              role={intelRole}
                              capability="license.decide"
                              variant="secondary"
                              className="!px-3 !py-1 text-[12px]"
                              disabled={busyCard === c.cardId || !c.cardDigest}
                              onClick={() => setChooserFor(c.cardId)}
                            >
                              Decide…
                            </GatedButton>
                          )}
                          <GatedButton
                            role={intelRole}
                            capability="license.decide"
                            variant="danger"
                            className="!px-3 !py-1 text-[12px]"
                            disabled={busyCard === c.cardId}
                            onClick={() => confirmRevoke(c)}
                          >
                            Revoke
                          </GatedButton>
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
          Decisions are append-only signed events recorded through the model-program registry API
          (two distinct authorized reviewers grant training eligibility; discoverers and importers never decide their own card;
          eligibility is evaluated live — a lapsed grant never reads green).
        </span>
        <span>Decide / revoke: Platform Admin, Legal/Compliance · attributed to your session identity</span>
      </ConsoleFooter>
      <IntelConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </section>
  );
}
