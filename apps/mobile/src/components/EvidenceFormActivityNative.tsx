import * as React from "react";
import { Pressable, TextInput, View } from "react-native";
import {
  EVIDENCE_FORM_MAX_ROWS,
  evidenceFormToLearnerWork,
  learnerWorkToEvidenceFormResponse,
  type AnswerRequest,
  type AnswerResponse,
  type EvidenceForm,
  type EvidenceFormField,
  type EvidenceFormResponse,
  type EvidenceFormValue,
  type LearnerWork,
  type ResponseMethod,
} from "@aivo/lesson-shell/client";
import { Text } from "@mobile/components/ApprovedType";
import { responseInputMode } from "@/lib/lesson-shell/responseMethod";
import type { LessonSessionActions } from "@/lib/lesson-shell/useLessonSession";
import type { AnswerNotSent } from "@/lib/lesson-shell/answerOutcome";

type Props = {
  form: EvidenceForm;
  stepId: string;
  planVersion: number;
  work?: LearnerWork | null;
  revision?: number;
  readOnly?: boolean;
  awaitingNext: boolean;
  responseMethod?: ResponseMethod | null;
  verdict?: AnswerResponse | null;
  onAnswer: (
    response: Record<string, unknown>,
    inputMode: AnswerRequest["inputMode"],
    opts?: { hintsUsed?: number; work?: NonNullable<AnswerRequest["work"]> },
  ) => Promise<AnswerResponse | AnswerNotSent | null>;
  onSaveDraft: LessonSessionActions["saveTaskDraft"];
  onNext: () => void;
};

const emptyResponse = (form: EvidenceForm): EvidenceFormResponse => ({
  formId: form.formId,
  version: form.version,
  values: Object.fromEntries(form.fields.map((field) => [field.id, field.kind === "table"
    ? { kind: "table", cells: Array.from({ length: field.rows ?? 1 }, () => Array.from({ length: field.cols ?? 1 }, () => "")) }
    : field.kind === "ordering" ? { kind: "ordering", order: (field.options ?? []).map((option) => option.id) }
    : field.kind === "interval" ? { kind: "interval", lower: "", upper: "" }
    : { kind: field.kind, value: "" }])) as EvidenceFormResponse["values"],
});

function fieldValue(field: EvidenceFormField, current: EvidenceFormValue | undefined): EvidenceFormValue {
  if (current?.kind === field.kind) return current;
  return emptyResponse({ formId: "evidence", version: 1, fields: [field], assistanceAllowed: false }).values[field.id];
}

function firstIncompleteField(form: EvidenceForm, values: EvidenceFormResponse["values"]): string | null {
  for (const field of form.fields) {
    if (field.optional) continue;
    const value = fieldValue(field, values[field.id]);
    if ((value.kind === "number" || value.kind === "text") && !value.value.trim()) return field.id;
    if (value.kind === "interval") {
      if (!value.lower.trim()) return `${field.id}.lower`;
      if (!value.upper.trim()) return `${field.id}.upper`;
    }
    if (value.kind === "table" && value.cells.every((row) => row.every((cell) => !cell.trim()))) return field.id;
    if (value.kind === "ordering" && value.order.length === 0) return field.id;
  }
  return form.fields.find((field) => !field.optional)?.id ?? null;
}

export function EvidenceFormActivityNative({
  form, stepId, planVersion, work, revision = 0, readOnly = false, awaitingNext,
  responseMethod, verdict, onAnswer, onSaveDraft, onNext,
}: Props) {
  const [values, setValues] = React.useState<EvidenceFormResponse["values"]>(() =>
    work ? learnerWorkToEvidenceFormResponse(form, work).values : emptyResponse(form).values,
  );
  const revisionRef = React.useRef(revision);
  const [dirty, setDirty] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const refs = React.useRef<Record<string, TextInput | null>>({});
  const feedback = verdict?.workEvidence?.feedback;
  const reason = verdict?.workReceipt?.reasonCode ?? null;
  const targetId = feedback?.target.kind === "field" ? feedback.target.id : null;
  const focusTargetId = targetId ?? (
    reason === "blank_response" || reason === "incomplete_response"
      ? firstIncompleteField(form, values)
      : null
  );
  const lastFocusedVerdict = React.useRef<string | null>(null);
  const correctCopy = verdict?.workReceipt?.status === "independent"
    ? "Independent work recorded."
    : verdict?.feedback.toLowerCase().includes("independent") ? "Your work is recorded." : verdict?.feedback;
  const preferredMode = responseInputMode(responseMethod);
  const inputMode = preferredMode === "aac" || preferredMode === "switch" || preferredMode === "partner" || preferredMode === "look"
    ? preferredMode
    : "type";
  const setValue = React.useCallback((id: string, value: EvidenceFormValue) => {
    setValues((current) => ({ ...current, [id]: value }));
    setDirty(true);
  }, []);

  React.useEffect(() => {
    if (!verdict || !focusTargetId) return;
    const verdictKey = verdict.receipt?.receiptId ?? `${reason}:${verdict.advance}`;
    if (lastFocusedVerdict.current === verdictKey) return;
    lastFocusedVerdict.current = verdictKey;
    const input = refs.current[focusTargetId]
      ?? refs.current[focusTargetId.replace(/\.(lower|upper)$/, "")]
      ?? refs.current[`${focusTargetId}.lower`]
      ?? refs.current[`${focusTargetId}.upper`];
    input?.focus();
  }, [verdict, reason, focusTargetId]);

  React.useEffect(() => {
    if (readOnly || awaitingNext || verdict?.advance === true || submitting || saving || !dirty) return;
    const timer = setTimeout(() => {
      const value = evidenceFormToLearnerWork(form, { values }, { stepId, responseMode: inputMode });
      setDirty(false);
      setSaving(true);
      void onSaveDraft({ stepId, binding: { planVersion }, baseRevision: revisionRef.current, draft: {}, work: value })
        .then((result) => { if (result.kind === "saved" && typeof result.revision === "number") revisionRef.current = result.revision; })
        .finally(() => setSaving(false));
    }, 500);
    return () => clearTimeout(timer);
  }, [dirty, values, form, stepId, planVersion, onSaveDraft, readOnly, awaitingNext, inputMode, verdict?.advance, submitting, saving]);

  const submit = () => {
    const value = evidenceFormToLearnerWork(form, { values }, { stepId, responseMode: inputMode });
    setDirty(false);
    setSubmitting(true);
    void onAnswer({}, inputMode, { work: { binding: { planVersion }, baseRevision: revisionRef.current, value } })
      .then((result) => {
        if (result && "result" in result && typeof result.workReceipt?.revision === "number") revisionRef.current = result.workReceipt.revision;
        if (!result || !("result" in result)) setDirty(true);
      })
      .finally(() => setSubmitting(false));
  };
  const input = (id: string, label: string, value: string, onChange: (text: string) => void) => (
    <View key={id} style={{ gap: 4 }}>
      <Text accessibilityRole="text">{label}</Text>
      <TextInput ref={(node) => { refs.current[id] = node; }} accessibilityLabel={label} value={value}
        editable={!readOnly && !awaitingNext && verdict?.advance !== true} onChangeText={onChange} style={{ minHeight: 48, borderWidth: 1, borderColor: "#8a9698", borderRadius: 10, paddingHorizontal: 12, color: "#1b292b" }} />
    </View>
  );
  const action = (label: string, onPress: () => void, disabled = false) => (
    <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 14, borderRadius: 12, backgroundColor: disabled ? "#e7eded" : "#e1f4f1" }}>
      <Text>{label}</Text>
    </Pressable>
  );

  return <View testID="evidence-form-native" style={{ gap: 14 }}>
    {form.fields.map((field) => {
      const value = fieldValue(field, values[field.id]);
      const optional = field.optional ? " (optional)" : "";
      return <View key={field.id} style={{ gap: 8, padding: 12, borderWidth: 1, borderColor: "#d4dddd", borderRadius: 14 }}>
        <Text style={{ fontWeight: "700" }}>{field.label}{optional}</Text>
        {field.kind === "number" && value.kind === "number" ? input(field.id, `${field.label}${optional}${field.unit ? `, ${field.unit}` : ""}`, value.value, (text) => setValue(field.id, { kind: "number", value: text })) : null}
        {field.kind === "text" && value.kind === "text" ? input(field.id, `${field.label}${optional}${field.unit ? `, ${field.unit}` : ""}`, value.value, (text) => setValue(field.id, { kind: "text", value: text })) : null}
        {field.kind === "interval" && value.kind === "interval" ? <>
          {input(`${field.id}.lower`, `Lower ${field.label}${optional}${field.unit ? `, ${field.unit}` : ""}`, value.lower, (lower) => setValue(field.id, { ...value, lower }))}
          {input(`${field.id}.upper`, `Upper ${field.label}${optional}${field.unit ? `, ${field.unit}` : ""}`, value.upper, (upper) => setValue(field.id, { ...value, upper }))}
        </> : null}
        {field.kind === "table" && value.kind === "table" ? <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>{Array.from({ length: field.cols ?? 1 }, (_, col) => <Text key={col} style={{ flex: 1 }}>{field.columns?.[col] ?? `Column ${col + 1}`}</Text>)}</View>
          {value.cells.map((row, rowIndex) => <View key={rowIndex} style={{ gap: 6 }}>
            <Text>{field.rowLabels?.[rowIndex] ?? `Row ${rowIndex + 1}`}</Text>
            {Array.from({ length: field.cols ?? 1 }, (_, col) => input(`${field.id}.r${rowIndex + 1}.c${col + 1}`, `${field.rowLabels?.[rowIndex] ?? `Row ${rowIndex + 1}`}, ${field.columns?.[col] ?? `Column ${col + 1}`}`, row[col] ?? "", (text) => {
              const cells = value.cells.map((existing) => [...existing]);
              cells[rowIndex][col] = text;
              setValue(field.id, { kind: "table", cells });
            }))}
          </View>)}
          {field.rows === undefined && <View style={{ flexDirection: "row", gap: 8 }}>
            {action("Add row", () => setValue(field.id, { kind: "table", cells: [...value.cells, Array.from({ length: field.cols ?? 1 }, () => "")] }), readOnly || awaitingNext || verdict?.advance === true || value.cells.length >= EVIDENCE_FORM_MAX_ROWS)}
            {action("Remove row", () => setValue(field.id, { kind: "table", cells: value.cells.slice(0, -1) }), readOnly || awaitingNext || verdict?.advance === true || value.cells.length <= 1)}
          </View>}
        </View> : null}
        {field.kind === "ordering" && value.kind === "ordering" ? <View style={{ gap: 8 }}>
          {value.order.map((id, index) => {
            const label = field.options?.find((option) => option.id === id)?.label ?? id;
            return <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text style={{ flex: 1 }}>{label}</Text>
              {action(`Move ${label} up`, () => {
                const order = [...value.order]; [order[index - 1], order[index]] = [order[index], order[index - 1]];
                setValue(field.id, { kind: "ordering", order });
              }, readOnly || awaitingNext || verdict?.advance === true || index === 0)}
              {action(`Move ${label} down`, () => {
                const order = [...value.order]; [order[index + 1], order[index]] = [order[index], order[index + 1]];
                setValue(field.id, { kind: "ordering", order });
              }, readOnly || awaitingNext || verdict?.advance === true || index === value.order.length - 1)}
            </View>;
          })}
        </View> : null}
      </View>;
    })}
    {saving && <Text accessibilityRole="text">Saving your work…</Text>}
    {submitting && <Text accessibilityRole="text">Submitting your work…</Text>}
    {reason === "criterion_not_met" && verdict?.advance === false && <View accessibilityRole="alert"><Text>{feedback?.cue}</Text>{action("Revise", () => targetId && refs.current[targetId]?.focus())}</View>}
    {reason === "criterion_not_met" && verdict?.advance === true && <Text accessibilityRole="text">Saved. Let&apos;s keep going.</Text>}
    {(reason === "blank_response" || reason === "incomplete_response") && verdict?.advance === false && <View accessibilityRole="alert"><Text>{`Add a bit more to ${form.fields.find((field) => field.id === (focusTargetId?.split(".")[0] ?? ""))?.label ?? "your work"}`}</Text><Text>Nothing was scored.</Text></View>}
    {(reason === "blank_response" || reason === "incomplete_response") && verdict?.advance === true && <Text>Saved. We&apos;ll come back to this.</Text>}
    {reason === "form_response_required" && <Text>Use the form to show your work.</Text>}
    {(reason === "outside_rubric_review" || reason === "scorer_unavailable") && <Text>Your work is saved. It won&apos;t be marked wrong.</Text>}
    {verdict?.workReceipt?.status === "supported" && verdict.feedback ? <Text>{verdict.feedback}</Text> : null}
    {verdict?.result === "correct" && correctCopy && <Text>{correctCopy}</Text>}
    <View style={{ flexDirection: "row", gap: 10 }}>
      {!readOnly && !awaitingNext && verdict?.advance !== true && action(submitting ? "Submitting your work…" : "Submit work", submit, submitting || saving)}
      {(readOnly || awaitingNext || verdict?.advance) && action("Next", onNext)}
    </View>
  </View>;
}
