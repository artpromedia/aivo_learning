"use client";

import * as React from "react";
import Link from "next/link";

export const SPEECH_CAPTURE_EVIDENCE_REF = "settings-web:parent-privacy-consent:speech-capture";
export const SPEECH_CAPTURE_POLICY_HREF = "/legal/privacy";

export interface SpeechCaptureConsentInfo {
  id: string | null;
  consentType: "speech_capture";
  status: "granted" | "revoked" | "expired" | "none";
  grantedByUserId: string | null;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  revokedAt: string | null;
  updatedAt: string | null;
}

type LoadState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | {
      kind: "ready";
      baseConsentActive: boolean;
      stageRealSpeechCaptureEnabled: boolean;
      familyBffLive: boolean;
      consent: SpeechCaptureConsentInfo;
    };

function normalizeConsent(raw: Partial<SpeechCaptureConsentInfo> | null | undefined): SpeechCaptureConsentInfo {
  const status =
    raw?.status === "granted" || raw?.status === "revoked" || raw?.status === "expired" || raw?.status === "none"
      ? raw.status
      : "none";
  return {
    id: raw?.id ?? null,
    consentType: "speech_capture",
    status,
    grantedByUserId: raw?.grantedByUserId ?? null,
    effectiveFrom: raw?.effectiveFrom ?? null,
    effectiveUntil: raw?.effectiveUntil ?? null,
    revokedAt: raw?.revokedAt ?? null,
    updatedAt: raw?.updatedAt ?? null,
  };
}

export function SpeechCaptureConsentSection({
  learnerId,
  learnerName,
  onSaved,
  onError,
}: {
  learnerId: string;
  learnerName: string;
  onSaved?: (granted: boolean) => void;
  onError?: (code: string) => void;
}) {
  const [state, setState] = React.useState<LoadState>({ kind: "loading" });
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const encoded = encodeURIComponent(learnerId);
      const [webRes, familyRes] = await Promise.all([
        fetch(`/api/compliance/consent/speech-capture?learnerId=${encoded}`, {
          credentials: "same-origin",
          cache: "no-store",
        }),
        fetch(`/api/bff/family/api/family/learners/${encoded}/speech-capture/consent`, {
          credentials: "same-origin",
          cache: "no-store",
        }).catch(() => null),
      ]);

      if (!webRes.ok) {
        setState({ kind: "unavailable" });
        return;
      }
      const webJson = (await webRes.json()) as {
        status?: string;
        data?: {
          baseConsentActive?: boolean;
          stageRealSpeechCaptureEnabled?: boolean;
          consent?: Partial<SpeechCaptureConsentInfo>;
        };
      };
      if (webJson.status !== "success" || !webJson.data) {
        setState({ kind: "unavailable" });
        return;
      }

      let familyBffLive = false;
      let resolvedConsent = normalizeConsent(webJson.data.consent);
      let resolvedFlag = Boolean(webJson.data.stageRealSpeechCaptureEnabled);

      if (familyRes && familyRes.ok) {
        const famJson = (await familyRes.json().catch(() => null)) as {
          stageRealSpeechCaptureEnabled?: boolean;
          consent?: Partial<SpeechCaptureConsentInfo>;
        } | null;
        if (famJson?.consent) {
          familyBffLive = true;
          resolvedConsent = normalizeConsent(famJson.consent);
          if (typeof famJson.stageRealSpeechCaptureEnabled === "boolean") {
            resolvedFlag = famJson.stageRealSpeechCaptureEnabled;
          }
        }
      }

      setState({
        kind: "ready",
        baseConsentActive: Boolean(webJson.data.baseConsentActive),
        stageRealSpeechCaptureEnabled: resolvedFlag,
        familyBffLive,
        consent: resolvedConsent,
      });
    } catch {
      setState({ kind: "unavailable" });
    }
  }, [learnerId]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const onDecide = async (nextAllowed: boolean) => {
    if (busy || state.kind !== "ready" || !state.baseConsentActive) return;
    setBusy(true);
    setNotice(null);
    const encoded = encodeURIComponent(learnerId);

    try {
      const webRes = nextAllowed
        ? await fetch("/api/compliance/consent/speech-capture", {
            method: "PUT",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ learnerId, evidenceRef: SPEECH_CAPTURE_EVIDENCE_REF }),
          })
        : await fetch(`/api/compliance/consent/speech-capture?learnerId=${encoded}`, {
            method: "DELETE",
            credentials: "same-origin",
          });

      const webJson = (await webRes.json().catch(() => null)) as {
        status?: string;
        data?: {
          stageRealSpeechCaptureEnabled?: boolean;
          consent?: Partial<SpeechCaptureConsentInfo>;
        };
        error?: { code?: string };
      } | null;

      if (!webRes.ok || webJson?.status !== "success") {
        onError?.(webJson?.error?.code ?? "SPEECH_CONSENT_FAILED");
        setBusy(false);
        return;
      }

      let updatedConsent = normalizeConsent(webJson.data?.consent);

      if (state.familyBffLive) {
        const famRes = await fetch(`/api/bff/family/api/family/learners/${encoded}/speech-capture/consent`, {
          method: nextAllowed ? "PUT" : "DELETE",
          credentials: "same-origin",
          headers: nextAllowed ? { "content-type": "application/json" } : undefined,
          body: nextAllowed
            ? JSON.stringify({ method: "web", evidenceRef: SPEECH_CAPTURE_EVIDENCE_REF })
            : undefined,
        }).catch(() => null);
        if (famRes && famRes.ok) {
          const famJson = (await famRes.json().catch(() => null)) as {
            consent?: Partial<SpeechCaptureConsentInfo>;
          } | null;
          if (famJson?.consent) {
            updatedConsent = normalizeConsent(famJson.consent);
          }
        }
      }

      setState({
        ...state,
        stageRealSpeechCaptureEnabled:
          typeof webJson.data?.stageRealSpeechCaptureEnabled === "boolean"
            ? webJson.data.stageRealSpeechCaptureEnabled
            : state.stageRealSpeechCaptureEnabled,
        consent: updatedConsent,
      });
      setNotice(
        nextAllowed
          ? "Microphone speech capture allowed. Audio is evaluated in memory only and never stored."
          : "Microphone speech capture withdrawn and recorded speech attempt scores purged.",
      );
      onSaved?.(nextAllowed);
    } catch {
      onError?.("NETWORK");
    } finally {
      setBusy(false);
    }
  };

  const inputId = `speech-capture-${learnerId}`;
  const hintId = `${inputId}-hint`;
  const isGranted = state.kind === "ready" && state.consent.status === "granted";
  const disabled =
    busy ||
    state.kind !== "ready" ||
    !state.baseConsentActive ||
    (!state.stageRealSpeechCaptureEnabled && !isGranted);

  return (
    <section
      className="mt-3 rounded-lg border border-subtle bg-surface p-3"
      aria-labelledby={`${inputId}-label`}
      data-testid={`speech-capture-control-${learnerId}`}
    >
      <div className="flex items-start gap-3">
        <input
          id={inputId}
          type="checkbox"
          role="switch"
          aria-checked={isGranted}
          aria-describedby={hintId}
          checked={isGranted}
          disabled={disabled}
          onChange={(e) => void onDecide(e.currentTarget.checked)}
          className="mt-0.5 size-4 accent-action disabled:opacity-50"
        />
        <div className="flex-1">
          <label id={`${inputId}-label`} htmlFor={inputId} className="block text-sm font-bold text-ink">
            Allow real-time microphone speech capture for {learnerName}
          </label>
          <p id={hintId} className="mt-0.5 text-xs leading-relaxed text-muted">
            Spoken answers are evaluated transiently in memory and raw voice audio is never stored. Typed and tap
            alternatives remain available at all times. Withdrawing consent immediately stops microphone capture and
            purges recorded speech evaluation attempts.{" "}
            <Link href={SPEECH_CAPTURE_POLICY_HREF} className="font-bold text-action hover:underline">
              Privacy Policy
            </Link>
          </p>
          <p className="mt-1 text-xs text-muted" data-testid={`speech-capture-state-${learnerId}`}>
            {state.kind === "loading"
              ? "Checking speech capture consent…"
              : state.kind === "unavailable"
                ? "Speech capture consent status is temporarily unavailable."
                : !state.baseConsentActive
                  ? "Grant base parental consent for this learner first before enabling speech capture."
                  : !state.stageRealSpeechCaptureEnabled && !isGranted
                    ? "Real speech capture is currently turned off for your organization; typed and tap responses remain active."
                    : state.consent.status === "granted"
                      ? state.stageRealSpeechCaptureEnabled
                        ? "Speech capture consent is active (zero raw audio retention)."
                        : "Speech capture consent is on file, while organization speech capture is currently paused."
                      : state.consent.status === "revoked"
                        ? "Speech capture consent was withdrawn. Microphone capture is off."
                        : state.consent.status === "expired"
                          ? "Speech capture consent has expired. Microphone capture is off until re-granted."
                          : "Speech capture consent is off. Microphone capture stays disabled."}
          </p>
          {notice ? (
            <p className="mt-1 text-xs font-bold text-ink" role="status" aria-live="polite">
              {notice}
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
