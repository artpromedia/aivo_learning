"use client";

/**
 * FX04 — "What do you want to learn?" (IX01 item 6, BX03). Text in, one of
 * the frozen IX01 outcomes out: a resolved graph skill (open that tutor's
 * shell with the objective), an open topic (open the server-chosen shell on
 * the topic as practice), or unresolved (a kind retry with three tutors to
 * try, the detected one first). The model's reasoning is never echoed.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { subjectKeyForTutor } from "@/components/learner/stage/subject-identity";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { submitTopicIntake, type TopicIntakeResult } from "@/lib/api/topic-intake";

const FALLBACK_TUTORS = ["nova", "sage", "spark"] as const;

export function topicIntakeHref(r: TopicIntakeResult): string | null {
  if (r.kind === "resolved" && getTutorShell(r.tutorSlug)) {
    return `/learner/stage/${encodeURIComponent(r.tutorSlug)}?graphSkillId=${encodeURIComponent(r.graphSkillId)}`;
  }
  if (r.kind === "open_topic" && getTutorShell(r.tutorSlug)) {
    return `/learner/stage/${encodeURIComponent(r.tutorSlug)}?topic=${encodeURIComponent(r.topic)}`;
  }
  return null;
}

export function suggestedTutors(r: TopicIntakeResult): string[] {
  const detected = r.tutorSlug && getTutorShell(r.tutorSlug) ? [r.tutorSlug] : [];
  return [...new Set([...detected, ...FALLBACK_TUTORS])].slice(0, 3);
}

export function TopicIntake({ learnerId, compact = false }: { learnerId: string; compact?: boolean }) {
  const t = useTranslations("learner.topicIntake");
  const tSubject = useTranslations("subjectNames");
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [state, setState] = React.useState<"idle" | "working" | "error">("idle");
  const [suggestions, setSuggestions] = React.useState<string[] | null>(null);
  const inputId = React.useId();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = text.trim();
    if (!topic || state === "working") return;
    setState("working");
    setSuggestions(null);
    try {
      const r = await submitTopicIntake(learnerId, topic);
      if (r.status !== "success" || !r.data) {
        setState("error");
        return;
      }
      setState("idle");
      const href = topicIntakeHref(r.data);
      if (href) router.push(href);
      else setSuggestions(suggestedTutors(r.data));
    } catch {
      setState("error");
    }
  };

  const disabled = !text.trim() || state === "working";

  return (
    <section
      data-testid="topic-intake"
      className={compact ? "mt-3" : "mt-4 rounded-xl border p-4"}
      style={
        compact
          ? undefined
          : {
              background: "var(--stage-color-card, var(--surface))",
              borderColor: "var(--stage-color-border, var(--border-subtle))",
            }
      }
      aria-labelledby={`${inputId}-label`}
    >
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label
          id={`${inputId}-label`}
          htmlFor={inputId}
          className="block w-full font-heading text-base font-bold"
          style={{ color: "var(--stage-color-ink, var(--ink))" }}
        >
          {t("title")}
        </label>
        <input
          id={inputId}
          data-testid="topic-intake-input"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("placeholder")}
          className="min-w-0 flex-1 rounded-xl border px-4 text-base"
          style={{
            minHeight: "var(--stage-geometry-target, 64px)",
            background: "var(--stage-color-card, var(--surface))",
            borderColor: "var(--stage-color-border, var(--border-subtle))",
            color: "var(--stage-color-ink, var(--ink))",
          }}
        />
        <button
          type="submit"
          data-testid="topic-intake-submit"
          aria-disabled={disabled}
          aria-describedby={!text.trim() ? `${inputId}-disabled-reason` : undefined}
          className="inline-flex items-center justify-center rounded-pill border px-6 text-base font-bold"
          style={{
            minHeight: "var(--stage-geometry-target, 64px)",
            minWidth: "var(--stage-geometry-target, 64px)",
            background: disabled ? "var(--stage-color-card, var(--surface))" : "var(--stage-color-accent, var(--brand-600))",
            color: disabled ? "var(--stage-color-ink, var(--ink))" : "var(--stage-color-onAccent, var(--surface))",
            borderColor: disabled ? "var(--stage-color-border, var(--border-subtle))" : "var(--stage-color-accent, var(--brand-600))",
          }}
          onClick={(event) => {
            if (disabled) event.preventDefault();
          }}
        >
          {state === "working" ? t("working") : t("submit")}
        </button>
      </form>
      {!text.trim() ? (
        <p
          id={`${inputId}-disabled-reason`}
          className="mt-2 text-sm font-semibold"
          style={{ color: "var(--stage-color-muted, var(--muted))" }}
        >
          {t("disabledReason")}
        </p>
      ) : null}
      {state === "error" && (
        <p
          role="status"
          data-testid="topic-intake-error"
          className="mt-2 text-sm font-semibold"
          style={{ color: "var(--stage-color-ink, var(--ink))" }}
        >
          {t("error")}
        </p>
      )}
      {suggestions && (
        <div data-testid="topic-intake-unresolved" role="status" className="mt-3">
          <p className="font-heading text-sm font-bold" style={{ color: "var(--stage-color-ink, var(--ink))" }}>
            {t("unresolvedTitle")}
          </p>
          <p className="text-sm" style={{ color: "var(--stage-color-muted, var(--muted))" }}>
            {t("unresolvedSub")}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((slug) => {
              const shell = getTutorShell(slug);
              const rawSubject = subjectKeyForTutor(slug) ?? shell?.subject ?? slug;
              const subjectLabel = subjectDisplayName(rawSubject, tSubject);
              return (
                <Link
                  key={slug}
                  href={`/learner/stages/${encodeURIComponent(slug)}`}
                  data-testid={`topic-intake-suggestion-${slug}`}
                  className="inline-flex items-center rounded-pill border px-5 text-sm font-bold"
                  style={{
                    minHeight: "var(--stage-geometry-target, 64px)",
                    background: "var(--stage-color-card, var(--surface))",
                    color: "var(--stage-color-ink, var(--ink))",
                    borderColor: "var(--stage-color-border, var(--border-subtle))",
                  }}
                >
                  {subjectLabel}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
