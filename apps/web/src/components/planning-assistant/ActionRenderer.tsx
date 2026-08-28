"use client";

/**
 * Planning Assistant — structured-action renderer (WS13).
 *
 * Maps the ai-svc strict action vocabulary onto the card kit. Unknown
 * kinds render as plain info with the display text — the UI never
 * invents structure the server didn't send, and never renders success
 * variants for anything but a persisted receipt.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  AssistantActionCard,
  AssistantQuestionCard,
  MissingInformationChecklist,
  type FactStatusValue,
} from "./cards";

export interface StructuredAction {
  kind: string;
  [key: string]: unknown;
}

function factsOf(action: StructuredAction): Array<{
  fact: string;
  status: FactStatusValue;
  detail: string | null;
}> {
  if (!Array.isArray(action.facts)) return [];
  return (action.facts as Array<Record<string, unknown>>).map((f) => ({
    fact: String(f.fact ?? ""),
    status: (f.status ?? "missing") as FactStatusValue,
    detail: typeof f.detail === "string" ? f.detail : null,
  }));
}

/** Deterministic counts carried on the action — rendered verbatim. */
function CountRow({ action, keys }: { action: StructuredAction; keys: string[] }) {
  const entries = keys
    .filter((key) => typeof action[key] === "number")
    .map((key) => ({ key, value: Number(action[key]) }));
  if (entries.length === 0) return null;
  return (
    <dl data-testid="action-counts" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {entries.map((entry) => (
        <div key={entry.key} className="flex items-baseline gap-1.5">
          <dt className="text-slate-500">{entry.key}</dt>
          <dd className="font-semibold text-slate-800">{entry.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ActionRenderer({
  action,
  onAnswer,
}: {
  action: StructuredAction;
  onAnswer: (text: string) => void;
}) {
  const t = useTranslations("assistant.shared.actions");
  const summary =
    typeof action.summary === "string"
      ? action.summary
      : typeof action.text === "string"
        ? action.text
        : typeof action.warning === "string"
          ? action.warning
          : null;

  switch (action.kind) {
    case "ask_question":
    case "ask_preference": {
      const options = Array.isArray(action.options)
        ? (action.options as Array<Record<string, unknown>>).map((o) => String(o.label ?? o.value ?? ""))
        : [];
      return (
        <AssistantQuestionCard
          question={String(action.question ?? "")}
          options={options.filter(Boolean)}
          onAnswer={onAnswer}
        />
      );
    }
    case "present_missing_information":
      return (
        <AssistantActionCard kind="info" title={t("missingInfo")} body={summary}>
          <div className="mt-2">
            <MissingInformationChecklist facts={factsOf(action)} />
          </div>
        </AssistantActionCard>
      );
    case "present_source_summary":
      return (
        <AssistantActionCard kind="info" title={t("sourceSummary")} body={summary}>
          {factsOf(action).length > 0 ? (
            <div className="mt-2">
              <MissingInformationChecklist facts={factsOf(action)} />
            </div>
          ) : null}
        </AssistantActionCard>
      );
    case "present_curriculum_proposal":
    case "present_holiday_plan":
      return <AssistantActionCard kind="proposal" title={t("proposal")} body={summary} />;
    case "present_version_diff":
    case "present_plan_diff":
      return (
        <AssistantActionCard kind="proposal" title={t("proposal")} body={summary}>
          <CountRow
            action={action}
            keys={action.kind === "present_version_diff" ? ["added", "removed", "changed"] : ["moved", "removed", "added"]}
          />
        </AssistantActionCard>
      );
    case "present_workload_warning":
      return <AssistantActionCard kind="refusal" title={t("workloadWarning")} body={summary} />;
    case "present_standard_validation":
      return (
        <AssistantActionCard kind="info" title={t(action.kind)} body={summary}>
          <CountRow action={action} keys={["valid", "invalid", "pending"]} />
        </AssistantActionCard>
      );
    case "present_pacing_preview":
    case "present_teaching_preview":
    case "present_learning_priorities":
    case "present_break":
    case "present_active_plan_summary":
      return <AssistantActionCard kind="info" title={t(action.kind)} body={summary} />;
    case "present_ready_for_review":
    case "present_ready_for_approval":
      return <AssistantActionCard kind="approvalRequired" title={t(action.kind)} body={summary} />;
    default:
      return <AssistantActionCard kind="info" title={t("update")} body={summary} />;
  }
}
