// Server-renderable, stateless — the State Gallery is a static reference
// (ADMIN-GALLERY-11): it documents the design system's closed vocabularies,
// it makes NO runtime claims. The page header says so explicitly.
import type { ReactNode } from "react";
import {
  DATA_STATES,
  DATA_STATE_RULES,
  LEARNER_STATES,
  LEARNER_STATE_RULES,
  MOCK_STATE,
  TOKEN_MAPPING,
  WORKFLOW_STATES,
  WORKFLOW_STATE_RULES,
  type GalleryEntry,
  type GalleryTone,
} from "@/lib/adaptive-intel/state-vocabulary";
import { cn } from "@/lib/cn";

/** Doc-03 token mapping: 50-tint backgrounds + 600/700 text per meaning. */
const TONE_CLS: Record<GalleryTone, string> = {
  positive: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  supported: "bg-teal-50 text-teal-700 ring-teal-200",
  brand: "bg-violet-50 text-violet-700 ring-violet-200",
  early: "bg-amber-50 text-amber-700 ring-amber-200",
  checking: "bg-orange-50 text-orange-700 ring-orange-200",
  blocked: "bg-red-50 text-red-700 ring-red-200",
  unknown: "bg-slate-100 text-slate-600 ring-slate-200",
  governed: "bg-indigo-50 text-indigo-700 ring-indigo-200",
};

function GalleryChip({ entry }: { entry: GalleryEntry }) {
  return (
    <span
      data-gallery-state={entry.id}
      title={entry.note}
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-extrabold ring-1 ring-inset",
        TONE_CLS[entry.tone],
      )}
    >
      {entry.label}
    </span>
  );
}

function GallerySection({
  title,
  subtitle,
  entries,
  rules,
  children,
}: {
  title: string;
  subtitle: string;
  entries: GalleryEntry[];
  rules: readonly string[];
  children?: ReactNode;
}) {
  return (
    <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
      <h2 className="font-heading text-sm font-semibold text-ink">{title}</h2>
      <p className="mt-0.5 text-[12px] font-semibold text-slate-400">{subtitle}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {entries.map((e) => (
          <GalleryChip key={e.id} entry={e} />
        ))}
        {children}
      </div>
      <ul className="mt-3 space-y-0.5 border-t border-plane-100 pt-2.5">
        {rules.map((rule) => (
          <li key={rule} className="text-[11.5px] font-semibold text-slate-500">
            · {rule}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function StateGallery() {
  return (
    <div className="space-y-4">
      <GallerySection
        title="Data states"
        subtitle="How fresh/complete a read is. Unknown never renders as 0%, red, or blank."
        entries={DATA_STATES}
        rules={DATA_STATE_RULES}
      >
        {/* The internal-only mock tile — deliberately jarring, exactly per
            doc 03: red, and impossible in production builds. */}
        <span className="inline-flex items-center gap-1.5">
          <GalleryChip entry={MOCK_STATE} />
          <span className="text-[10.5px] font-extrabold uppercase tracking-[0.05em] text-red-600">
            internal-only · impossible in production builds
          </span>
        </span>
      </GallerySection>

      <GallerySection
        title="Workflow states"
        subtitle="Where a mutation is in its lifecycle."
        entries={WORKFLOW_STATES}
        rules={WORKFLOW_STATE_RULES}
      />

      <GallerySection
        title="Learner-state language"
        subtitle="The learner-safe skill vocabulary — never a single green/yellow/red scale."
        entries={LEARNER_STATES}
        rules={LEARNER_STATE_RULES}
      />

      <section className="rounded-[20px] border border-plane-200 bg-white p-5 shadow-sm">
        <h2 className="font-heading text-sm font-semibold text-ink">Token mapping</h2>
        <p className="mt-0.5 text-[12px] font-semibold text-slate-400">
          Chips use 50-tint backgrounds + 600/700 text. Red is reserved for unavailable/blocked
          infrastructure — never for learner performance.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {TOKEN_MAPPING.map((row) => (
            <div key={row.tone} className="flex items-center gap-2 rounded-xl border border-plane-100 bg-plane-50/60 px-3 py-2">
              <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[11px] font-extrabold ring-1 ring-inset", TONE_CLS[row.tone])}>
                {row.family}
              </span>
              <span className="text-[11.5px] font-semibold text-slate-500">{row.meaning}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
