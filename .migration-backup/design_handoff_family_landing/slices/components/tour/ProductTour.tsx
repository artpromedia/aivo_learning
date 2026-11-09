"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Eyebrow, SyntheticBadge, ProfileMark, Button } from "../_primitives";
import clsx from "clsx";

/** All tour content is SYNTHETIC. Real learner work and scoring keys stay server-side. */
type Cfg = "focus" | "aac";
const TOUR: Record<Cfg, {
  learner: string; tutor: string; emoji: string; color: string; lesson: string; meta: string;
  profile: { kind: "ok" | "info" | "muted"; text: string }[]; supports: string[]; summary: string[]; reason: string; next: string;
}> = {
  focus: {
    learner: "Mia · Level 3 learner", tutor: "Nova", emoji: "🔢", color: "var(--tutor-nova)",
    lesson: "Story math: sharing snacks", meta: "Nova · ~12 min · read-aloud on",
    profile: [
      { kind: "ok", text: "Demonstrated: reads and orders numbers to 20." },
      { kind: "info", text: "Reported by you: loves stories, tires after ~15 min." },
      { kind: "muted", text: "Not yet assessed: two-step addition." }],
    supports: ["Larger text & one prompt at a time", "Audio read-aloud on by default", "15-minute cap with a built-in break"],
    summary: ["Completed 4 of 5 activities with read-aloud (supported).", "Independently ordered numbers to 20 (demonstrated).", "Took the planned break at 12 min."],
    reason: "Number ordering is solid, so the next step is a short, story-framed move into two-step addition, under 15 minutes with a break.",
    next: "Tomorrow: repeat two-step addition without read-aloud to check for independent mastery.",
  },
  aac: {
    learner: "Theo · Level 5 · communicates via AAC", tutor: "Echo", emoji: "🗣️", color: "var(--tutor-echo)",
    lesson: "Choose the sound: animals", meta: "Echo · ~8 min · switch-scan",
    profile: [
      { kind: "ok", text: "Demonstrated: selects a target picture from 2 choices via switch." },
      { kind: "info", text: "Reported by caregiver: responds well to music cues." },
      { kind: "muted", text: "Not yet assessed: selecting from a 4-item field." }],
    supports: ["Switch scanning with a 2-item field", "Symbol + audio choices (no typing required)", "Partner-assisted confirmation"],
    summary: ["Made 6 accurate 2-item selections (demonstrated).", "Used the music cue to re-engage twice (supported).", "No 4-item field attempted yet, stays not assessed."],
    reason: "Reliable 2-choice selection means the next step gently widens to a 3-item field, keeping the same switch timing and a music cue.",
    next: "Next: introduce a 3-item field at the same scan speed; hold 4-item until 3-item is reliable.",
  },
};

export function ProductTour({ onStart }: { onStart: () => void }) {
  const t = useTranslations("tour");
  const c = useTranslations("common");
  const [cfg, setCfg] = useState<Cfg>("focus");
  const d = TOUR[cfg];
  return (
    <section className="bg-slate-50 px-6 py-8 sm:px-8">
      <div className="mb-1.5 flex items-center gap-2.5"><Eyebrow>{t("eyebrow")}</Eyebrow><SyntheticBadge label={c("syntheticData")} /></div>
      <h2 className="mb-1.5 font-heading text-[clamp(1.5rem,3vw,2rem)] font-bold tracking-tight text-ink">{t("title")}</h2>
      <p className="mb-5 max-w-[64ch] text-[14.5px] leading-relaxed text-muted">{t("body")}</p>

      <div role="tablist" className="mb-5.5 inline-flex gap-1.5 rounded-pill border border-slate-300 bg-white p-1.5">
        {(["focus", "aac"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={cfg === k} onClick={() => setCfg(k)}
            className={clsx("rounded-pill px-3 py-1.5 text-[11.5px] font-bold transition", cfg === k ? "bg-primary text-white" : "text-muted")}>
            {t(k === "focus" ? "cfgFocus" : "cfgAac")}
          </button>
        ))}
      </div>
      <div className="mb-4.5 text-[13px] font-bold text-ink-2">{t("learnerLabel", { name: d.learner })}</div>

      <div className="mb-4 grid items-stretch gap-4 lg:grid-cols-3">
        <Card synthetic step={t("resultStep")} title={t("resultTitle")} labelC={c("syntheticData")}>
          <ul className="flex flex-col gap-2.5 text-[13px] leading-snug text-ink-2">
            {d.profile.map((p) => (<li key={p.text} className="flex gap-2.5"><ProfileMark kind={p.kind} /><span>{p.text}</span></li>))}
          </ul>
        </Card>
        <div className="rounded-card border border-violet-100 bg-violet-50 p-5.5">
          <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.08em] text-primary-dark">{t("reasonStep")}</p>
          <h3 className="mb-3 font-heading text-lg font-semibold text-ink">{t("reasonTitle")}</h3>
          <p className="mb-3 text-[13.5px] leading-relaxed text-ink-2">{d.reason}</p>
          <p className="text-xs font-bold text-muted">{t("reasonNote")}</p>
        </div>
        <Card synthetic step={t("lessonStep")} labelC={c("syntheticData")}>
          <div className="mb-3.5 flex items-center gap-3 rounded-input border border-violet-100 bg-violet-50 p-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] text-xl text-white" style={{ background: d.color }}>{d.emoji}</div>
            <div className="min-w-0 flex-1"><div className="text-[13.5px] font-extrabold text-ink">{d.lesson}</div><div className="text-xs font-bold text-muted">{d.meta}</div></div>
          </div>
          <div className="mb-2 text-[11px] font-extrabold uppercase tracking-[.06em] text-muted">{t("supportsTitle")}</div>
          <ul className="flex flex-col gap-1.75">
            {d.supports.map((s) => (<li key={s} className="flex gap-2 text-[12.5px] text-ink-2"><span className="font-black text-success">✓</span>{s}</li>))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card step={t("summaryStep")}>
          <ul className="flex flex-col gap-2.5 text-[13px] leading-snug text-ink-2">
            {d.summary.map((l) => (<li key={l} className="flex gap-2.5"><span className="font-black text-primary">·</span>{l}</li>))}
          </ul>
        </Card>
        <div className="flex flex-col justify-center rounded-card border border-dashed border-slate-300 bg-slate-50 p-5.5">
          <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.08em] text-muted">{t("nextStep")}</p>
          <p className="mb-3.5 text-sm leading-relaxed text-ink-2">{d.next}</p>
          <Button onClick={onStart} className="self-start px-5 py-3 text-sm">{t("startCta")} →</Button>
        </div>
      </div>
      <p className="mt-4.5 text-xs text-muted">{t("disclaimer")}</p>
    </section>
  );
}

function Card({ step, title, children, synthetic, labelC }: { step: string; title?: string; children: React.ReactNode; synthetic?: boolean; labelC?: string }) {
  return (
    <article className="relative rounded-card border border-slate-200/70 bg-white p-5.5 shadow-card">
      {synthetic && <span className="absolute right-3.5 top-3.5 rounded-pill bg-slate-100 px-1.5 py-[3px] text-[9.5px] font-extrabold text-muted">{labelC}</span>}
      <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[.08em] text-muted">{step}</p>
      {title && <h3 className="mb-3 font-heading text-lg font-semibold text-ink">{title}</h3>}
      {children}
    </article>
  );
}
