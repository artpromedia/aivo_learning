"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { TeachingSegment } from "@aivo/lesson-shell/client";
import type { TutorShellDefinition } from "@aivo/lesson-shell";
import { TeachingStudio } from "@/components/learner/lesson-shell/teaching/TeachingStudio";

type Evidence = {
  mapped: boolean;
  compiled: boolean;
  semanticallyValidated: boolean;
  renderedWeb: boolean;
  renderedNative: boolean;
  previewJourney: "not_run" | "passed";
  learnerJourney: "blocked_backend" | "server_program_gated_off";
};
export type PreviewTopic = {
  id: string;
  code: string;
  label: string;
  grade: string;
  family: string;
  kind: string;
  proposed: boolean;
  evidence: Evidence;
};
type Family = { id: string; title: string; tutor: "nova" };

function EvidenceLine({ topic, t }: { topic: PreviewTopic; t: ReturnType<typeof useTranslations> }) {
  const evidence = topic.evidence;
  const flags: [string, boolean][] = [
    ["mapped", evidence.mapped],
    ["compiled", evidence.compiled],
    ["semanticallyValidated", evidence.semanticallyValidated],
    ["renderedWeb", evidence.renderedWeb],
    ["renderedNative", evidence.renderedNative],
  ];
  return <span className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-muted">
    {flags.map(([key, ready]) => <span key={key}>{t(key)}: {ready ? "✓" : "—"}</span>)}
  </span>;
}

export function TeachingPreviewClient({
  topics,
  families,
  selected,
  segment,
  tutor,
}: {
  topics: PreviewTopic[];
  families: readonly Family[];
  selected: PreviewTopic | null;
  segment: TeachingSegment | null;
  tutor: TutorShellDefinition;
}) {
  const t = useTranslations("teacher.teachingPreview");
  const [query, setQuery] = useState("");
  const [grade, setGrade] = useState("all");
  // Finishing a preview has nowhere to go next, so it starts the segment over.
  const [run, setRun] = useState(0);
  const grades = useMemo(() => [...new Set(topics.map((topic) => topic.grade))].sort((a, b) => a === "Proposed" ? 1 : b === "Proposed" ? -1 : a.localeCompare(b, undefined, { numeric: true })), [topics]);
  const filtered = useMemo(() => topics.filter((topic) =>
    (grade === "all" || topic.grade === grade) &&
    `${topic.label} ${topic.code} ${topic.id}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [topics, grade, query]);
  const href = (id: string) => `/teacher/teaching-preview?topic=${encodeURIComponent(id)}`;
  return <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
    <section className="min-w-0 space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <label className="space-y-1 text-sm font-bold">
          <span>{t("searchLabel")}</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder={t("searchPlaceholder")} className="min-h-11 w-full rounded border border-default bg-card px-3 text-sm font-normal" />
        </label>
        <label className="space-y-1 text-sm font-bold">
          <span>{t("gradeLabel")}</span>
          <select value={grade} onChange={(event) => setGrade(event.target.value)} className="min-h-11 w-full rounded border border-default bg-card px-3 text-sm font-normal">
            <option value="all">{t("allGrades")}</option>{grades.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      </div>
      <p className="text-xs text-muted">{filtered.length} / {topics.length}</p>
      <div className="max-h-[72vh] space-y-2 overflow-y-auto pr-1">
        {families.map((family) => {
          const children = filtered.filter((topic) => topic.family === family.id);
          if (!children.length) return null;
          return <details key={family.id} open className="rounded border border-default bg-card">
            <summary className="cursor-pointer px-3 py-2 font-bold">{family.id} · {family.title} <span className="font-normal text-muted">({children.length})</span></summary>
            <ul className="divide-y divide-default">
              {children.map((topic) => <li key={topic.id} className={topic.id === selected?.id ? "bg-surface" : ""}>
                <Link href={href(topic.id)} scroll={false} className="block min-w-0 space-y-1 px-3 py-2 hover:bg-surface-hover">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <span>{topic.label}</span><code className="break-all text-xs font-normal text-muted">{topic.id}</code>
                    {topic.proposed && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs">{t("proposed")}</span>}
                  </span>
                  <EvidenceLine topic={topic} t={t} />
                </Link>
              </li>)}
            </ul>
          </details>;
        })}
      </div>
    </section>
    <section className="min-w-0 space-y-3" aria-live="polite">
      <p data-testid="teaching-preview-banner" className="rounded border border-emerald-700 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-950">{t("previewBanner")}</p>
      {selected ? <>
        <header className="space-y-1"><h2 className="break-words text-lg font-bold">{selected.label}</h2><p className="break-all text-xs text-muted">{selected.id} · {selected.kind} · {selected.grade}</p></header>
        <div className="rounded border border-default bg-card p-3">
          <h3 className="mb-1 text-sm font-bold">{t("evidenceTitle")}</h3>
          <EvidenceLine topic={selected} t={t} />
          <p className="mt-1 text-xs text-muted">{t("previewJourney")}: {t(selected.evidence.previewJourney === "passed" ? "passed" : "notRun")} · {t("learnerJourney")}: {t(selected.evidence.learnerJourney === "server_program_gated_off" ? "serverProgramGatedOff" : "blockedBackend")}</p>
          {selected.evidence.previewJourney === "passed" && <p className="mt-1 text-xs text-muted">{t("previewRunEvidence")}</p>}
        </div>
        {segment ? <TeachingStudio key={`${selected.id}:${run}`} segment={segment} tutor={tutor} interestSlug={null} largeText={false} reducedMotion={false} awaitingNext={false} onDone={() => setRun((n) => n + 1)} /> : <p role="alert" className="rounded border border-red-500 p-3 text-sm">{t("unavailable")}</p>}
      </> : <p className="rounded border border-default bg-card p-4 text-sm">{t("noSelection")}</p>}
    </section>
  </div>;
}
