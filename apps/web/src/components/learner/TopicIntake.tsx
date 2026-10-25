"use client";

/**
 * FX04 — "What do you want to learn?" (IX01 item 6, BX03). Text in, one of
 * three outcomes out: a resolved graph skill (open that tutor's shell with
 * the objective), an open topic (open the shell on the topic as practice),
 * or unresolved (a kind retry with up to three suggested tutors). The
 * model's reasoning is never echoed to the learner.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { getTutorShell } from "@aivo/lesson-shell";
import { Button } from "@/components/primitives/Button";
import { submitTopicIntake, topicIntakeAvailable, type TopicIntakeResult } from "@/lib/api/tutor-readiness";

export function topicIntakeHref(r: TopicIntakeResult): string | null {
  if (r.kind === "resolved") {
    return `/learner/stage/${encodeURIComponent(r.tutorSlug)}?graphSkillId=${encodeURIComponent(r.graphSkillId)}`;
  }
  if (r.kind === "open_topic") {
    const slug = r.tutorSlug === "general" ? "general" : r.tutorSlug;
    return `/learner/stage/${encodeURIComponent(slug)}?topic=${encodeURIComponent(r.topic)}`;
  }
  return null;
}

export function TopicIntake({ learnerId, compact = false }: { learnerId: string; compact?: boolean }) {
  const t = useTranslations("learner.topicIntake");
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [state, setState] = React.useState<"idle" | "working" | "error">("idle");
  const [suggestions, setSuggestions] = React.useState<string[] | null>(null);
  const inputId = React.useId();

  if (!topicIntakeAvailable()) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = text.trim();
    if (!topic || state === "working") return;
    setState("working");
    setSuggestions(null);
    const r = await submitTopicIntake(learnerId, topic);
    if (r.status !== "success" || !r.data) {
      setState("error");
      return;
    }
    setState("idle");
    const href = topicIntakeHref(r.data);
    if (href) router.push(href);
    else if (r.data.kind === "unresolved") setSuggestions(r.data.suggestions);
  };

  return (
    <section
      data-testid="topic-intake"
      className={compact ? "mt-3" : "mt-4 rounded-[18px] border border-subtle bg-surface p-4"}
      aria-labelledby={`${inputId}-label`}
    >
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <label id={`${inputId}-label`} htmlFor={inputId} className="block w-full font-heading text-[15px] font-bold text-ink">
          {t("title")}
        </label>
        <input
          id={inputId}
          data-testid="topic-intake-input"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("placeholder")}
          className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-subtle bg-white px-3 text-[14px] text-ink"
        />
        <Button type="submit" data-testid="topic-intake-submit" disabled={!text.trim() || state === "working"}>
          {state === "working" ? t("working") : t("submit")}
        </Button>
      </form>
      {state === "error" && (
        <p role="status" data-testid="topic-intake-error" className="mt-2 text-[13px] font-semibold text-ink">
          {t("error")}
        </p>
      )}
      {suggestions && (
        <div data-testid="topic-intake-unresolved" role="status" className="mt-3">
          <p className="font-heading text-[14px] font-bold text-ink">{t("unresolvedTitle")}</p>
          <p className="text-[13px] text-ink-soft">{t("unresolvedSub")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {suggestions.map((slug) => {
              const shell = getTutorShell(slug);
              return (
                <Link
                  key={slug}
                  href={`/learner/stages/${encodeURIComponent(slug)}`}
                  data-testid={`topic-intake-suggestion-${slug}`}
                  className="inline-flex min-h-[44px] items-center rounded-pill border border-subtle px-4 text-[13px] font-bold"
                  style={shell ? { background: shell.tint, color: shell.color, borderColor: shell.border } : undefined}
                >
                  {shell?.name ?? slug}
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
