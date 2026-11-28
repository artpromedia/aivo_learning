"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { ClientStep } from "@aivo/lesson-shell/client";

interface SubjectResponseProps {
  kind: NonNullable<ClientStep["subjectResponseKind"]>;
  disabled: boolean;
  onCheck: (text: string) => Promise<unknown>;
}

export function SubjectResponse({ kind, disabled, onCheck }: SubjectResponseProps) {
  const t = useTranslations("subjectResponse");
  const [text, setText] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const pending = React.useRef(false);
  const rhythm = kind === "rhythm_pattern";
  const locked = disabled || sending;
  const ready = !locked && (rhythm ? /^[01]+$/.test(text) : Boolean(text.trim()));
  async function submit() {
    if (!ready || pending.current) return;
    pending.current = true;
    setSending(true);
    try {
      await onCheck(text);
    } finally {
      pending.current = false;
      setSending(false);
    }
  }
  const fieldId = React.useId();
  return <form className="grid gap-3" onSubmit={event => { event.preventDefault(); void submit(); }}>
    <label htmlFor={fieldId} className="font-semibold">{t(kind)}</label>
    <textarea data-subject-response id={fieldId} rows={kind === "code_output" || kind === "science_cer" || kind === "ela_evidence" ? 4 : 2}
      className="rounded-lg border border-subtle p-3" disabled={locked} value={text} onChange={event => setText(event.target.value)} />
    {rhythm && <div className="flex flex-wrap gap-3">
      <button type="button" disabled={locked} onClick={() => setText(value => value + "1")}>{t("beat")}</button>
      <button type="button" disabled={locked} onClick={() => setText(value => value + "0")}>{t("rest")}</button>
      <button type="button" disabled={locked || !text} onClick={() => setText(value => value.slice(0, -1))}>{t("undo")}</button>
    </div>}
    <button type="submit" className="min-h-11 rounded-lg border border-subtle px-4 font-semibold" disabled={!ready}>{t("submit")}</button>
  </form>;
}
