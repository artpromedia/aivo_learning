"use client";

import { useState } from "react";
import { Button } from "@/components/primitives/Button";
import { useTranslations } from "next-intl";

export interface ReflectionAnswers {
  tried?: string;
  helped?: string;
  nextTry?: string;
  helpWanted?: string;
  skipped: boolean;
  assistedBy?: "adult";
  mode: "text";
}

export function ReflectionForm({
  onSubmit,
  projectMode = false,
}: {
  onSubmit: (answers: ReflectionAnswers) => Promise<void>;
  projectMode?: boolean;
}) {
  const t = useTranslations("learningExperience");
  const [tried, setTried] = useState("");
  const [helped, setHelped] = useState("");
  const [nextTry, setNextTry] = useState("");
  const [helpWanted, setHelpWanted] = useState("");
  const [assisted, setAssisted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const submit = async (skipped: boolean) => {
    setSaving(true);
    setMessage("");
    try {
      await onSubmit({
        ...(projectMode
          ? { tried: [tried, helped, nextTry, helpWanted].filter(Boolean).join("\n") }
          : { tried, helped, nextTry, helpWanted }),
        skipped,
        ...(assisted ? { assistedBy: "adult" as const } : {}),
        mode: "text",
      });
      setMessage(skipped ? t("reflection.skipped") : t("reflection.saved"));
    } catch {
      setMessage(t("reflection.failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-card border border-subtle bg-card p-5 shadow-card">
      <h2 className="font-heading text-xl font-bold text-ink">{t("reflection.title")}</h2>
      <p className="mt-1 text-sm text-muted">{t("reflection.instructions")}</p>
      {[
        [t("reflection.tried"), tried, setTried],
        [t("reflection.helped"), helped, setHelped],
        [t("reflection.nextTry"), nextTry, setNextTry],
        [t("reflection.helpWanted"), helpWanted, setHelpWanted],
      ].map(([label, value, setter]) => (
        <label key={label as string} className="mt-3 block text-sm font-bold text-ink">
          {label as string}
          <textarea
            className="mt-1 min-h-20 w-full rounded-input border border-default bg-card p-3 font-normal"
            value={value as string}
            onChange={(event) => (setter as (next: string) => void)(event.target.value)}
          />
        </label>
      ))}
      {!projectMode && (
        <label className="mt-3 flex min-h-16 items-center gap-3 text-sm font-semibold text-ink">
          <input type="checkbox" checked={assisted} onChange={(event) => setAssisted(event.target.checked)} />
          {t("reflection.assistedByAdult")}
        </label>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <Button disabled={saving} onClick={() => void submit(false)}>{t("reflection.save")}</Button>
        <Button disabled={saving} variant="secondary" onClick={() => void submit(true)}>{t("reflection.skip")}</Button>
      </div>
      <p aria-live="polite" className="mt-2 min-h-5 text-sm text-muted">{message}</p>
    </section>
  );
}
