"use client";

import * as React from "react";
import { z } from "zod";
import type { ClientLesson, ClientStep } from "@aivo/lesson-shell/client";
import type { Result } from "@/lib/contracts/types";
import { applyRepresentationReceipt, isV1RepresentationKind, parseRepresentationOffers, parseRepresentationReceipt, readRepresentationOffers, readRepresentationReceipt, requestRepresentationReceipt, type RepresentationDelivery, type RepresentationFailure, type RepresentationKind, type RepresentationOffers, type RepresentationReceipt, type RepresentationRequest } from "@/lib/api/lesson-representations";

export type RepresentationStatus = "idle" | "requesting" | "pending" | "delivered" | "applying" | "apply_uncertain" | "applied" | "failed" | "refused" | "uncertain" | "stale" | "unavailable" | "unauthorized" | "profile_withdrawn" | "profile_unavailable";
export interface RepresentationState { status: RepresentationStatus; offers: RepresentationOffers | null; failure?: RepresentationFailure; requested?: boolean; applied?: { kind: RepresentationKind; delivery: RepresentationDelivery }; }
export interface RepresentationScope { learnerId: string; sessionId: string; step: ClientStep; stepIndex: number; planVersion: number; contentVersion: string | null; }
export type StageRepresentationProjector = (delivery: RepresentationDelivery, request: RepresentationRequest, scope: RepresentationScope) => boolean | null;
const bindingRole = (step: ClientStep) => step.objectiveRole === "bridge" ? "prerequisite_bridge" : step.objectiveRole ?? null;
export function replaceCurrentStep(lesson: ClientLesson, index: number, step: ClientStep): ClientLesson {
  if (index < 0 || index >= lesson.steps.length) return lesson;
  const steps = lesson.steps.slice(); steps[index] = step;
  return { ...lesson, steps };
}
export function matchesRepresentation(receipt: RepresentationReceipt, request: RepresentationRequest, scope: RepresentationScope, offers: RepresentationOffers): boolean {
  const d = receipt.delivery;
  if (!d) return false;
  const receiptMatches =
    receipt.sessionId === scope.sessionId &&
    receipt.stepId === scope.step.id &&
    receipt.requestId === request.requestId &&
    receipt.kind === request.kind &&
    receipt.basePlanVersion === scope.planVersion &&
    receipt.contentVersion === scope.contentVersion;
  const offersMatch =
    offers.sessionId === scope.sessionId &&
    offers.stepId === scope.step.id &&
    offers.planVersion === scope.planVersion &&
    offers.contentVersion === scope.contentVersion &&
    offers.stepBinding.stepId === scope.step.id &&
    offers.stepBinding.stepIndex === scope.stepIndex &&
    offers.stepBinding.objectiveRole === bindingRole(scope.step);
  const deliveryMatches =
    d.stepBinding.stepId === scope.step.id &&
    d.stepBinding.stepIndex === scope.stepIndex &&
    d.stepBinding.objectiveRole === offers.stepBinding.objectiveRole &&
    d.stepBinding.objectiveDigest === offers.stepBinding.objectiveDigest &&
    d.stepIndex === scope.stepIndex &&
    d.replacementStep.id === scope.step.id &&
    (d.replacementStep.objectiveRole ?? null) === (scope.step.objectiveRole ?? null);
  return receiptMatches && offersMatch && deliveryMatches;
}
function errorStatus(result: Result<unknown>, write: boolean): RepresentationStatus {
  const code = result.error?.code ?? "";
  const detail = result.error?.details as { code?: string; error?: { code?: string }; httpStatus?: number } | undefined;
  const refusal = detail?.code ?? detail?.error?.code ?? code;
  if (refusal === "profile_authority_withdrawn") return "profile_withdrawn";
  if (refusal === "profile_temporarily_unavailable") return "profile_unavailable";
  if (detail?.httpStatus === 401 || detail?.httpStatus === 403 || ["SVC_401", "SVC_403", "UNAUTHORIZED", "FORBIDDEN"].includes(code)) return "unauthorized";
  if (["stale_step", "plan_version_conflict"].includes(refusal)) return "stale";
  if (detail?.httpStatus === 404 || detail?.httpStatus === 501 || ["SVC_404", "NOT_FOUND", "SVC_501", "representation_contract_unavailable", "SERVICE_UNCONFIGURED"].includes(code) || refusal === "representation_contract_unavailable") return "unavailable";
  if (write && ((detail?.httpStatus !== undefined && detail.httpStatus >= 500) || code === "NETWORK" || code.includes("TIMEOUT") || code === "SERVICE_UNREACHABLE" || /^SVC_5\d\d$/.test(code))) return "uncertain";
  return "unavailable";
}
const ackSchema = z.object({ status: z.literal("applied"), requestId: z.string(), revisionId: z.string(), planVersion: z.number().int().nonnegative() });
function scopeKey(scope: RepresentationScope | null): string { return scope ? JSON.stringify([scope.learnerId, scope.sessionId, scope.step.id, scope.stepIndex, scope.step.objectiveRole ?? null, scope.planVersion, scope.contentVersion]) : ""; }
function offersForScope(value: unknown, scope: RepresentationScope): RepresentationOffers | null {
  const offers = parseRepresentationOffers(value);
  if (!offers) return null;
  const matchesScope =
    offers.sessionId === scope.sessionId &&
    offers.stepId === scope.step.id &&
    offers.planVersion === scope.planVersion &&
    scope.contentVersion !== null && offers.contentVersion === scope.contentVersion &&
    offers.stepBinding.stepId === scope.step.id &&
    offers.stepBinding.stepIndex === scope.stepIndex &&
    offers.stepBinding.objectiveRole === bindingRole(scope.step);
  return matchesScope ? offers : null;
}
async function writeWithDeadline(call: Promise<Result<unknown>>): Promise<Result<unknown>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<Result<unknown>>((resolve) => { timer = setTimeout(() => resolve({ status: "error", error: { code: "TIMEOUT", message: "Request timed out" } }), 15000); });
  try { return await Promise.race([call, timeout]); } finally { if (timer) clearTimeout(timer); }
}

export function useRepresentations(scope: RepresentationScope | null, replace: (step: ClientStep, planVersion: number, scope: RepresentationScope) => boolean, makeId: () => string, project?: StageRepresentationProjector) {
  const key = scopeKey(scope);
  const liveKey = React.useRef(key); liveKey.current = key;
  const epoch = React.useRef(0);
  const cancelPoll = React.useRef<(() => void) | null>(null);
  const appliedScope = React.useRef<{ key: string; kind: RepresentationKind; delivery: RepresentationDelivery } | null>(null);
  const op = React.useRef<{ body: RepresentationRequest; offers: RepresentationOffers; scope: RepresentationScope; delivery?: RepresentationDelivery } | null>(null);
  const stateRef = React.useRef<RepresentationState>({ status: "idle", offers: null });
  const [state, setState] = React.useState<RepresentationState>(stateRef.current);
  const [offerRetry, setOfferRetry] = React.useState(0);
  const stateKey = React.useRef(key);
  const update = React.useCallback((next: RepresentationState) => {
    const applied = appliedScope.current?.key === liveKey.current ? appliedScope.current : null;
    const value = { ...next, requested: !!op.current, ...(applied && !next.applied ? { applied: { kind: applied.kind, delivery: applied.delivery } } : {}) };
    stateKey.current = liveKey.current; stateRef.current = value; setState(value);
  }, []);
  React.useEffect(() => {
    const token = ++epoch.current; op.current = null; cancelPoll.current?.();
    if (!scope) { update({ status: "idle", offers: null }); return; }
    if (!scope.contentVersion) { update({ status: "unavailable", offers: null }); return; }
    const wasApplied = appliedScope.current?.key === key;
    if (!wasApplied) appliedScope.current = null;
    update({ status: wasApplied ? "applied" : "requesting", offers: null });
    const load = (stale = false) => void readRepresentationOffers(scope.sessionId, scope.step.id, scope.planVersion).then((r) => {
      if (epoch.current !== token || liveKey.current !== key) return;
      if (r.status !== "success") {
        const status = errorStatus(r, false);
        if (status === "stale" && !stale) { update({ status: "stale", offers: null }); load(true); return; }
        const profileRefusal = status === "profile_withdrawn" || status === "profile_unavailable";
        update({ status: profileRefusal ? status : stale ? "stale" : wasApplied ? "applied" : status, offers: null }); return;
      }
      const offers = offersForScope(r.data, scope);
      if (!offers) {
        if (!stale && parseRepresentationOffers(r.data)) { update({ status: "stale", offers: null }); load(true); return; }
        update({ status: stale ? "stale" : wasApplied ? "applied" : "unavailable", offers: null }); return;
      }
      if (offers.pending && !stale) {
        op.current = { scope, offers, body: offers.pending.body };
        update({ status: "uncertain", offers });
        return;
      }
      update({ status: stale ? "stale" : wasApplied ? "applied" : "idle", offers });
    }).catch(() => { if (epoch.current === token && liveKey.current === key) update({ status: stale ? "stale" : wasApplied ? "applied" : "unavailable", offers: null }); });
    load();
    return () => { if (epoch.current === token) epoch.current = token + 1; cancelPoll.current?.(); };
    // Scope is represented by the key, not the identity of its step object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, offerRetry, update]);

  const run = React.useCallback(async (pending: NonNullable<typeof op.current>, recover: boolean) => {
    const token = epoch.current; const startKey = liveKey.current;
    const valid = () => epoch.current === token && liveKey.current === startKey && op.current === pending;
    const change = (status: RepresentationStatus, failure?: RepresentationFailure) => {
      if (!valid()) return;
      update({ status, offers: ["stale", "profile_withdrawn", "profile_unavailable"].includes(status) ? null : pending.offers, ...(failure ? { failure } : {}) });
      if (status === "stale") void readRepresentationOffers(pending.scope.sessionId, pending.scope.step.id, pending.scope.planVersion).then((result) => {
        if (!valid() || stateRef.current.status !== "stale") return;
        if (result.status !== "success") {
          const refusal = errorStatus(result, false);
          if (refusal === "profile_withdrawn" || refusal === "profile_unavailable") update({ status: refusal, offers: null });
          return;
        }
        const offers = offersForScope(result.data, pending.scope);
        if (offers) update({ status: "stale", offers });
      }).catch(() => {});
    };
    const apply = async (delivery: RepresentationDelivery) => {
      change("applying");
      const ack = await writeWithDeadline(applyRepresentationReceipt(pending.scope.sessionId, pending.body.requestId, { revisionId: delivery.revisionId, planVersion: delivery.planVersion }));
      if (!valid()) return;
      if (ack.status !== "success") {
        const code = ack.error?.code ?? "";
        const classified = errorStatus(ack, true);
        const status = ack.error?.details?.httpStatus;
        change(classified === "unauthorized" || classified === "stale" || classified === "profile_withdrawn" || classified === "profile_unavailable" || status === 404 || status === 501 || ["SVC_404", "NOT_FOUND", "SVC_501", "representation_contract_unavailable"].includes(code) ? classified : "apply_uncertain");
        return;
      }
      const parsed = ackSchema.safeParse(ack.data);
      const matchingAck = parsed.success &&
        parsed.data.requestId === pending.body.requestId &&
        parsed.data.revisionId === delivery.revisionId &&
        parsed.data.planVersion === delivery.planVersion;
      if (!matchingAck) { change("apply_uncertain"); return; }
      const nextKey = JSON.parse(startKey) as unknown[];
      nextKey[5] = delivery.planVersion;
      const projected = project?.(delivery, pending.body, pending.scope);
      if (projected === false || (projected == null && !replace(delivery.replacementStep, delivery.planVersion, pending.scope))) { change("stale"); return; }
      appliedScope.current = { key: JSON.stringify(nextKey), kind: pending.body.kind, delivery };
      if (valid()) update({ status: "applied", offers: pending.offers, applied: { kind: pending.body.kind, delivery } });
    };
    if (recover && pending.delivery) { await apply(pending.delivery); return; }
    change("requesting");
    let result = recover ? await readRepresentationReceipt(pending.scope.sessionId, pending.body.requestId) : await writeWithDeadline(requestRepresentationReceipt(pending.scope.sessionId, pending.body));
    if (!valid()) return;
    if (recover && result.status !== "success" && (result.error?.details?.httpStatus === 404 || ["SVC_404", "NOT_FOUND"].includes(result.error?.code ?? ""))) result = await writeWithDeadline(requestRepresentationReceipt(pending.scope.sessionId, pending.body));
    for (let polls = 0; valid(); polls++) {
      if (result.status !== "success") { change(errorStatus(result, true)); return; }
      const receipt = parseRepresentationReceipt(result.data);
      if (!receipt) { change("unavailable"); return; }
      const matchingReceipt =
        receipt.sessionId === pending.scope.sessionId &&
        receipt.stepId === pending.body.stepId &&
        receipt.requestId === pending.body.requestId &&
        receipt.kind === pending.body.kind &&
        receipt.basePlanVersion === pending.body.planVersion &&
        receipt.contentVersion === pending.body.contentVersion;
      if (!matchingReceipt) { change("stale"); return; }
      if (receipt.status === "pending") {
        if (recover && polls === 0) {
          result = await writeWithDeadline(requestRepresentationReceipt(pending.scope.sessionId, pending.body));
          if (!valid()) return;
          continue;
        }
        if (polls >= 20) { change("uncertain"); return; }
        change("pending");
        await new Promise<void>((resolve) => {
          const timer = setTimeout(() => { cancelPoll.current = null; resolve(); }, Math.max(250, Math.min(receipt.pollAfterMs ?? 1000, 10000)));
          cancelPoll.current = () => { clearTimeout(timer); cancelPoll.current = null; resolve(); };
        });
        if (!valid()) return;
        result = await readRepresentationReceipt(pending.scope.sessionId, pending.body.requestId); continue;
      }
      if (receipt.status === "failed" || receipt.status === "refused") {
        const failure = receipt.failure;
        if (failure && (failure.code === "stale_step" || failure.code === "plan_version_conflict")) { change("stale"); return; }
        change(receipt.status, failure?.code === "media_failed" && !failure.alternatives.length ? { ...failure, alternatives: pending.offers.offers.filter((v) => v.available && v.kind !== pending.body.kind).map((v) => v.kind) } : failure); return;
      }
      if (!matchesRepresentation(receipt, pending.body, pending.scope, pending.offers) || !receipt.delivery) { change("stale"); return; }
      const delivery = receipt.delivery;
      pending.delivery = delivery;
      change("delivered"); await apply(delivery); return;
    }
  }, [replace, update, project]);
  const request = React.useCallback(async (kind: RepresentationKind) => {
    const offers = stateRef.current.offers;
    if (!scope || !offers) return;
    const canRequest = ["idle", "applied", "failed", "refused", "stale"].includes(stateRef.current.status);
    const matchingScope =
      scopeKey(scope) === liveKey.current &&
      offers.sessionId === scope.sessionId &&
      offers.stepId === scope.step.id &&
      offers.planVersion === scope.planVersion &&
      scope.contentVersion !== null && offers.contentVersion === scope.contentVersion &&
      offers.stepBinding.stepIndex === scope.stepIndex &&
      offers.stepBinding.stepId === scope.step.id &&
      offers.stepBinding.objectiveRole === bindingRole(scope.step);
    const offered = isV1RepresentationKind(kind) && offers.offers.some((o) => o.kind === kind && o.available);
    if (!canRequest || !matchingScope || !offered) return;
    const pending = { scope: { ...scope, contentVersion: offers.contentVersion }, offers, body: { requestId: makeId(), stepId: scope.step.id, planVersion: scope.planVersion, contentVersion: offers.contentVersion, kind } };
    op.current = pending; await run(pending, false);
  }, [scope, makeId, run]);
  const retry = React.useCallback(async () => {
    const pending = op.current;
    if (stateRef.current.status === "profile_unavailable") {
      if (pending) await run(pending, true);
      else setOfferRetry((value) => value + 1);
      return;
    }
    if (!pending) return;
    if (stateRef.current.status === "failed" && stateRef.current.failure?.retryable) { await request(pending.body.kind); return; }
    if (["uncertain", "apply_uncertain"].includes(stateRef.current.status) || (pending.delivery && ["unauthorized", "unavailable", "stale"].includes(stateRef.current.status))) await run(pending, true);
  }, [request, run]);
  const dismiss = React.useCallback(() => {
    if (["requesting", "pending", "delivered", "applying", "uncertain", "apply_uncertain"].includes(stateRef.current.status)) return;
    cancelPoll.current?.(); update({ status: "idle", offers: stateRef.current.offers });
  }, [update]);
  return { representations: stateKey.current === key ? state : { status: "idle" as const, offers: null }, requestRepresentation: request, retryRepresentation: retry, dismissRepresentation: dismiss };
}
