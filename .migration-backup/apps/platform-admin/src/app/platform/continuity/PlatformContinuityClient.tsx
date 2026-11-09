"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { useSectionSource } from "@/components/ui/SectionState";
import { WORKFLOW_SOURCE_IDS as SOURCE_IDS } from "@/lib/platform-api/source-ids";
import {
  CONTINUITY_LINK_SCOPES,
  createContinuityTransition,
  continuityErrorKey,
  discoverContinuityDuplicates,
  duplicateOutcomeMessageKey,
  isContinuityUuid,
  isValidRecoveryDraft,
  hasResolveReason,
  listContinuityTransitions,
  resolveContinuityDuplicate,
  stableIdempotencyKey,
  type ContinuityLinkScope,
} from "@/lib/platform-api/continuity";

const OFFERED_SCOPES = CONTINUITY_LINK_SCOPES.filter((scope) => scope !== "conversations");
type Tab = "duplicate" | "recovery";

export default function PlatformContinuityClient() {
  const copy = useTranslations("paA.continuityScreen");
  const t = useTranslations("paA.continuity");
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("duplicate");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  const [sourceState, setSourceState] = useState<"loading" | "ready" | "failed" | null>(null);
  useSectionSource(SOURCE_IDS.continuity, sourceState ? { kind: "summary", status: sourceState, freshness: sourceState === "ready" ? "live" : "unavailable" } : null);
  const [error, setError] = useState("");
  const [outcome, setOutcome] = useState<"none" | "ambiguous" | "candidate" | null>(null);
  const [candidateId, setCandidateId] = useState("");
  const [learnerId, setLearnerId] = useState("");
  const [externalId, setExternalId] = useState("");
  const [reason, setReason] = useState("");
  const [resolution, setResolution] = useState<"link" | "dismiss" | "escalate">("link");
  const [scopes, setScopes] = useState<ContinuityLinkScope[]>(["profile_basics", "progress_summary"]);
  const [recoveryLearnerId, setRecoveryLearnerId] = useState("");
  const [managerId, setManagerId] = useState("");
  const [inFlightId, setInFlightId] = useState("");
  const idempotencyKey = useRef<string | null>(null);
  const errorMessage = (code?: string) => t(continuityErrorKey(code) ?? "errors.UNKNOWN");

  const draftRecovery = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setInFlightId("");
    if (!isValidRecoveryDraft(recoveryLearnerId, managerId)) {
      setError(t("recovery.invalidUuid"));
      return;
    }
    setConfirm({
      operationKey: "continuity.recovery",
      title: t("recovery.draft"),
      body: `${recoveryLearnerId} · ${managerId}. ${t("detail.managerOnly")}`,
      confirmLabel: t("recovery.draft"),
      onConfirm: () => performRecovery(),
    });
  };

  const performRecovery = async () => {
    setBusy(true);
    const key = stableIdempotencyKey(idempotencyKey.current, () => {
      const generated = globalThis.crypto.randomUUID();
      idempotencyKey.current = generated;
      return generated;
    });
    idempotencyKey.current = key;
    try {
      const result = await createContinuityTransition({
        learnerId: recoveryLearnerId.trim(),
        kind: "account_manager_recovery",
        request: { newManagerUserId: managerId.trim() },
        idempotencyKey: key,
      });
      if (result.status === "success") {
        const transitionId = result.data.transition?.id;
        if (transitionId) {
          router.push(`/platform/continuity/transitions/${encodeURIComponent(transitionId)}`);
          return { status: "succeeded" as const };
        }
        setError(t("states.emptyBody"));
        return { status: "failed" as const, message: t("states.emptyBody") };
      } else {
        const errorCode = result.status === "error" ? result.code : undefined;
        setError(errorMessage(errorCode));
        if (errorCode === "TRANSITION_IN_FLIGHT") {
          const list = await listContinuityTransitions(recoveryLearnerId.trim());
          if (list.status === "success") {
            const active = list.data.transitions.find(({ transition }) =>
              transition && !["committed", "cancelled", "compensated"].includes(transition.status));
            if (active?.transition) setInFlightId(active.transition.id);
          }
        }
        return { status: "failed" as const, message: errorMessage(errorCode) };
      }
    } finally {
      setBusy(false);
    }
  };

  const discover = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setOutcome(null);
    setCandidateId("");
    if (!isContinuityUuid(learnerId)) {
      setError(t("duplicate.invalidLearner"));
      return;
    }
    if (!externalId.trim()) {
      setError(t("duplicate.requiredSignal"));
      return;
    }
    setBusy(true);
    setSourceState("loading");
    try {
      const result = await discoverContinuityDuplicates({ learnerId: learnerId.trim(), signals: { externalId: externalId.trim() } });
      if (result.status === "success") {
        setSourceState("ready");
        setOutcome(result.data.outcome);
        setCandidateId(result.data.outcome === "candidate" ? result.data.candidateId ?? "" : "");
      } else { setSourceState("failed"); setError(errorMessage(result.status === "error" ? result.code : undefined)); }
    } catch {
      setSourceState("failed");
      setError(t("duplicate.invalidSignal"));
    } finally {
      setExternalId("");
      setBusy(false);
    }
  };

  const resolve = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!hasResolveReason(reason)) { setError(t("duplicate.reasonRequired")); return; }
    setConfirm({
      operationKey: `continuity.resolve:${candidateId}`,
      title: t("duplicate.resolve"),
      body: `${candidateId} · ${t(`duplicate.${resolution}`)} · ${resolution === "link" ? scopes.map((scope) => t(`scopes.${scope}`)).join(", ") : ""} · ${reason}. ${t("duplicate.linkIsNotMerge")}`,
      confirmLabel: t("duplicate.resolve"),
      onConfirm: () => performResolve(),
    });
  };

  const performResolve = async () => {
    setBusy(true);
    try {
      const result = await resolveContinuityDuplicate(candidateId, {
        resolution,
        reason: reason.trim(),
        ...(resolution === "link" ? { scope: scopes } : {}),
      });
      if (result.status === "success" && result.data.transition?.id) {
        router.push(`/platform/continuity/transitions/${encodeURIComponent(result.data.transition.id)}`);
      } else if (result.status !== "success") {
        const message = errorMessage(result.status === "error" ? result.code : undefined);
        setError(message);
        return { status: "failed" as const, message };
      }
      else setOutcome(null);
      return { status: "succeeded" as const };
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-6">
      <ConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      <div role="tablist" aria-label={t("tabs.label")} className="flex gap-2 border-b">
        {(["duplicate", "recovery"] as const).map((value) => (
          <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className="px-4 py-2">
            {t(`tabs.${value}`)}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-3 text-red-900">{error}</p>}
      {tab === "duplicate" ? (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <p className="text-sm lg:col-span-2">{t("duplicate.privacy")}</p>
          <form onSubmit={discover} className="grid gap-3 rounded-xl border border-plane-200 bg-white p-5">
            <label>{t("duplicate.learner")}<input required value={learnerId} onChange={(e) => setLearnerId(e.target.value)} className="block w-full rounded-md border p-2" /></label>
            <label>{t("duplicate.externalId")}<input value={externalId} onChange={(e) => setExternalId(e.target.value)} className="block w-full rounded-md border p-2" /></label>
            <button type="submit" disabled={busy} className="w-fit rounded-md bg-indigo-700 px-4 py-2 text-white">{busy ? t("states.pending") : t("duplicate.discover")}</button>
          </form>
          <div className="rounded-xl border border-plane-200 bg-white p-5"><h2 className="font-semibold">{copy("candidate")}</h2><p role="status" className="mt-2 text-sm">{outcome ? t(duplicateOutcomeMessageKey(outcome)) : copy("runDiscoveryToLookForACandidate")}</p>{candidateId && <code className="break-all text-xs">{candidateId}</code>}</div>
          {outcome === "candidate" && candidateId && <form onSubmit={resolve} className="grid gap-3 rounded-xl border border-plane-200 bg-white p-5 lg:col-span-2">
            <p>{t("duplicate.linkIsNotMerge")}</p>
            <label>{t("duplicate.resolution")}<select value={resolution} onChange={(e) => setResolution(e.target.value as typeof resolution)} className="block rounded-md border p-2">
              <option value="link">{t("duplicate.link")}</option><option value="dismiss">{t("duplicate.dismiss")}</option><option value="escalate">{t("duplicate.escalate")}</option>
            </select></label>
            {resolution === "link" && <fieldset className="grid gap-1"><legend>{t("duplicate.scopes")}</legend>
              {OFFERED_SCOPES.map((scope) => <label key={scope}><input type="checkbox" checked={scopes.includes(scope)} onChange={(e) => setScopes(e.target.checked ? [...scopes, scope] : scopes.filter((item) => item !== scope))} /> {t(`scopes.${scope}`)}</label>)}
            </fieldset>}
            <label>{t("duplicate.reason")}<textarea required value={reason} onChange={(e) => setReason(e.target.value)} className="block rounded-md border p-2" /></label>
            <button type="submit" disabled={busy} className="w-fit rounded-md bg-indigo-700 px-4 py-2 text-white">{t("duplicate.resolve")}</button>
          </form>}
        </div>
      ) : (
        <form onSubmit={draftRecovery} className="grid max-w-2xl gap-3">
          <p>{t("recovery.pickerUnavailable")}</p>
          <label>{t("recovery.learner")}<input required value={recoveryLearnerId} onChange={(e) => { setRecoveryLearnerId(e.target.value); idempotencyKey.current = null; }} className="block w-full rounded-md border p-2" /></label>
          <label>{t("recovery.manager")}<input required value={managerId} onChange={(e) => { setManagerId(e.target.value); idempotencyKey.current = null; }} className="block w-full rounded-md border p-2" /></label>
          <button type="submit" disabled={busy} className="w-fit rounded-md bg-indigo-700 px-4 py-2 text-white">{busy ? t("states.pending") : t("recovery.draft")}</button>
          {inFlightId && <a href={`/platform/continuity/transitions/${encodeURIComponent(inFlightId)}`} className="underline">{t("recovery.openInFlight")}</a>}
        </form>
      )}
    </section>
  );
}
