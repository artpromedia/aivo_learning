"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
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
  const t = useTranslations("platformContinuity");
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("duplicate");
  const [busy, setBusy] = useState(false);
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
        if (transitionId) router.push(`/platform/continuity/transitions/${encodeURIComponent(transitionId)}`);
        else setError(t("states.emptyBody"));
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
    try {
      const result = await discoverContinuityDuplicates({ learnerId: learnerId.trim(), signals: { externalId: externalId.trim() } });
      if (result.status === "success") {
        setOutcome(result.data.outcome);
        setCandidateId(result.data.outcome === "candidate" ? result.data.candidateId ?? "" : "");
      } else setError(errorMessage(result.status === "error" ? result.code : undefined));
    } catch {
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
    setBusy(true);
    try {
      const result = await resolveContinuityDuplicate(candidateId, {
        resolution,
        reason: reason.trim(),
        ...(resolution === "link" ? { scope: scopes } : {}),
      });
      if (result.status === "success" && result.data.transition?.id) {
        router.push(`/platform/continuity/transitions/${encodeURIComponent(result.data.transition.id)}`);
      } else if (result.status !== "success") setError(errorMessage(result.status === "error" ? result.code : undefined));
      else setOutcome(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-6">
      <div role="tablist" aria-label={t("tabs.label")} className="flex gap-2 border-b">
        {(["duplicate", "recovery"] as const).map((value) => (
          <button key={value} role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className="px-4 py-2">
            {t(`tabs.${value}`)}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-red-900">{error}</p>}
      {tab === "duplicate" ? (
        <div className="space-y-5">
          <p>{t("duplicate.privacy")}</p>
          <form onSubmit={discover} className="grid max-w-2xl gap-3">
            <label>{t("duplicate.learner")}<input required value={learnerId} onChange={(e) => setLearnerId(e.target.value)} className="block w-full rounded border p-2" /></label>
            <label>{t("duplicate.externalId")}<input value={externalId} onChange={(e) => setExternalId(e.target.value)} className="block w-full rounded border p-2" /></label>
            <button type="submit" disabled={busy} className="w-fit rounded bg-indigo-700 px-4 py-2 text-white">{busy ? t("states.pending") : t("duplicate.discover")}</button>
          </form>
          {outcome && <p role="status">{t(duplicateOutcomeMessageKey(outcome))}{outcome === "candidate" && candidateId ? ` ${candidateId}` : ""}</p>}
          {outcome === "candidate" && candidateId && <form onSubmit={resolve} className="grid max-w-2xl gap-3">
            <p>{t("duplicate.linkIsNotMerge")}</p>
            <label>{t("duplicate.resolution")}<select value={resolution} onChange={(e) => setResolution(e.target.value as typeof resolution)} className="block rounded border p-2">
              <option value="link">{t("duplicate.link")}</option><option value="dismiss">{t("duplicate.dismiss")}</option><option value="escalate">{t("duplicate.escalate")}</option>
            </select></label>
            {resolution === "link" && <fieldset className="grid gap-1"><legend>{t("duplicate.scopes")}</legend>
              {OFFERED_SCOPES.map((scope) => <label key={scope}><input type="checkbox" checked={scopes.includes(scope)} onChange={(e) => setScopes(e.target.checked ? [...scopes, scope] : scopes.filter((item) => item !== scope))} /> {t(`scopes.${scope}`)}</label>)}
            </fieldset>}
            <label>{t("duplicate.reason")}<textarea required value={reason} onChange={(e) => setReason(e.target.value)} className="block rounded border p-2" /></label>
            <button type="submit" disabled={busy} className="w-fit rounded bg-indigo-700 px-4 py-2 text-white">{t("duplicate.resolve")}</button>
          </form>}
        </div>
      ) : (
        <form onSubmit={draftRecovery} className="grid max-w-2xl gap-3">
          <p>{t("recovery.pickerUnavailable")}</p>
          <label>{t("recovery.learner")}<input required value={recoveryLearnerId} onChange={(e) => { setRecoveryLearnerId(e.target.value); idempotencyKey.current = null; }} className="block w-full rounded border p-2" /></label>
          <label>{t("recovery.manager")}<input required value={managerId} onChange={(e) => { setManagerId(e.target.value); idempotencyKey.current = null; }} className="block w-full rounded border p-2" /></label>
          <button type="submit" disabled={busy} className="w-fit rounded bg-indigo-700 px-4 py-2 text-white">{busy ? t("states.pending") : t("recovery.draft")}</button>
          {inFlightId && <a href={`/platform/continuity/transitions/${encodeURIComponent(inFlightId)}`} className="underline">{t("recovery.openInFlight")}</a>}
        </form>
      )}
    </section>
  );
}
