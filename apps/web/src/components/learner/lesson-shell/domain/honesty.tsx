"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { AnswerResponse, TaskBinding } from "@aivo/lesson-shell/client";
import type { AgeBand } from "@aivo/learner-ui/presentation";
import { registerFallbackForContentBand } from "@aivo/learner-ui/presentation";
import { isAnswerNotSent } from "@/lib/lesson-shell/answerOutcome";

const noteStyle = (register: AgeBand, label = false): React.CSSProperties => ({
  marginTop: "var(--space-2)",
  padding: "var(--space-2) var(--space-3)",
  color: "var(--ink)",
  backgroundColor: "var(--brand-wash)",
  border: "1px solid var(--border-default)",
  borderRadius: "var(--radius-row)",
  fontSize: `var(--register-${register}-type-${label ? "label" : "body"})`,
});

const CAPABILITIES: Record<string, string> = {
  "CAD-BEAT@v1": "cadenceTapTiming",
  "CAD-NOTE@v1": "cadenceNoteNames",
  "MUSE-PROC@v1": "museTypedOnly",
  "VIG-HLTH@v1": "vigorProposed",
  "FRG-OUT@v1": "forgeReported",
  "FRG-PROC@v1": "forgeReported",
  "SPARK-POE@v1": "sparkObsInference",
};

type EvidenceTier =
  | "participation"
  | "insufficient_evidence"
  | "access_barrier"
  | "supported"
  | "independent"
  | "practice";

export function evidenceTierForAnswer(response: AnswerResponse): EvidenceTier | null {
  if (response.validity === "unscored" || response.result === "recorded" || response.result === "accepted") {
    return "participation";
  }
  if (response.validity === "inconclusive") return "insufficient_evidence";
  if (response.validity === "access_barrier") return "access_barrier";
  if (response.result !== "correct") return null;
  if (response.independence === "guided" || response.independence === "supported") return "supported";
  if (response.independence === "independent" && response.countsTowardMastery === true) return "independent";
  if (response.countsTowardMastery === false) return "practice";
  return null;
}

export function DomainCapabilityNote({ schema, register = registerFallbackForContentBand("k5") }: { schema: string; register?: AgeBand }) {
  const t = useTranslations("redteamD02");
  const capability = CAPABILITIES[schema];
  if (!capability) return null;
  return (
    <p
      role="note"
      data-testid="d02-capability-note"
      data-capability={capability}
      style={{ ...noteStyle(register, true), lineHeight: 1.5, fontWeight: 600 }}
    >
      {t(`capability.${capability}`)}
    </p>
  );
}

export function DomainEvidenceLine({ response, register = registerFallbackForContentBand("k5") }: { response: AnswerResponse | null; register?: AgeBand }) {
  const t = useTranslations("redteamD02");
  if (!response) return null;
  const tier = evidenceTierForAnswer(response);
  if (!tier) return null;
  return (
    <p
      role="status"
      data-testid="d02-evidence-tier"
      data-tier={tier}
      style={{ ...noteStyle(register), fontWeight: 600 }}
    >
      {t(`evidence.${tier}`)}
    </p>
  );
}

type DomainSubmitOutcome =
  | { kind: "idle" | "pending" | "unconfirmed" }
  | { kind: "verdict"; response: AnswerResponse };

export function useDomainSubmit(
  onRespond: (value: unknown, opts?: { taskBinding?: TaskBinding }) => unknown,
  identity = "",
) {
  const [outcome, setOutcome] = React.useState<DomainSubmitOutcome>({ kind: "idle" });
  const inflight = React.useRef(false);
  const attemptGeneration = React.useRef(0);

  React.useEffect(
    () => () => {
      attemptGeneration.current += 1;
      inflight.current = false;
    },
    [identity],
  );

  const submit = React.useCallback(
    async (value: unknown, opts?: { taskBinding?: TaskBinding }) => {
      if (inflight.current) return;
      inflight.current = true;
      const attempt = ++attemptGeneration.current;
      setOutcome({ kind: "pending" });
      try {
        const result: unknown = opts ? await onRespond(value, opts) : await onRespond(value);
        if (attemptGeneration.current !== attempt) return;
        if (isAnswerNotSent(result)) {
          setOutcome({ kind: "idle" });
        } else if (result === null) {
          setOutcome({ kind: "unconfirmed" });
        } else if (typeof result === "object" && result !== null && "result" in result) {
          setOutcome({ kind: "verdict", response: result as AnswerResponse });
        } else {
          setOutcome({ kind: "unconfirmed" });
        }
      } catch {
        if (attemptGeneration.current !== attempt) return;
        setOutcome({ kind: "unconfirmed" });
      } finally {
        if (attemptGeneration.current === attempt) inflight.current = false;
      }
    },
    [onRespond],
  );

  return {
    submit,
    pending: outcome.kind === "pending",
    unconfirmed: outcome.kind === "unconfirmed",
    response: outcome.kind === "verdict" ? outcome.response : null,
  };
}
