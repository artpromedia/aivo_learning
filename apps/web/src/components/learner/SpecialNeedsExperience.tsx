"use client";

/**
 * Special Needs interventions (S4) — builds SpecialNeeds.dc.html on the real backend. Four calm,
 * dignity-first modes: Dyslexia (OG/VAKT/Elkonin), Speech (SLP), Focus (EF chunking), Feelings (SEL).
 * Learner-facing; every action is a real attempt (api.recordSpecialNeeds) that feeds mastery / IEP.
 * Reduced-motion honored; controls are keyboard-operable buttons (switch/eye-gaze map to focus+activate).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Volume2, Mic, Check, Turtle, Coffee, Sparkles, ThumbsUp, Zap } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { SpecialNeedsData, DyslexiaSession, SlpSession, SlpDetail, EfPlan, SelCheckin } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { RecoveryState } from "@/components/states/RecoveryState";

type Mode = "dys" | "slp" | "ef" | "sel";
const MODES: Mode[] = ["dys", "slp", "ef", "sel"];

export function SpecialNeedsExperience({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.specialNeeds");
  const tc = useTranslations("common");
  const r = useResult<SpecialNeedsData | null>(() => api.getSpecialNeeds(learnerId), [learnerId]);
  const [data, setData] = React.useState<SpecialNeedsData | null>(null);
  const [tab, setTab] = React.useState<Mode>("dys");
  React.useEffect(() => { if (r.status === "success" && r.data) setData(r.data); }, [r.status, r.data]);

  async function record(payload: api.SpecialNeedsRecord) {
    const res = await api.recordSpecialNeeds(learnerId, payload);
    if (res.status === "success" && res.data) setData((prev) => (prev ? { ...prev, ...res.data } : prev));
  }

  if (r.status === "loading" && !data) return <Loading label={tc("states.loading")} />;
  if ((r.status === "error" && !data) || !data) return <ErrorState title={tc("states.errorTitle")} onRetry={r.reload} retryLabel={tc("actions.tryAgain")} />;

  return (
    <div className="mx-auto max-w-[1120px] px-4 pb-16 pt-6 sm:px-6">
      <div className="mb-6 space-y-5 border-b border-subtle pb-6">
        <header>
        <h1 className="font-heading text-2xl font-semibold text-ink">{t("title")}</h1>
        <p className="mt-2 max-w-prose text-sm text-muted">{t("purpose")}</p>
        </header>
        <div role="tablist" aria-label={t("title")} className="flex flex-wrap gap-1.5 rounded-input bg-card p-1.5 shadow-none">
          {MODES.map((m) => (
            <button key={m} role="tab" aria-selected={tab === m} type="button" onClick={() => setTab(m)}
              className={cn("rounded-input px-4 py-2 text-sm font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                tab === m ? "bg-primary text-white" : "text-muted hover:bg-primary/5")}>{t(`tab.${m}` as "tab.dys")}</button>
          ))}
        </div>
      </div>

      {tab === "dys" && <DyslexiaPanel d={data.dyslexia} onAttempt={(correct) => record({ mode: "dyslexia", correct })} />}
      {tab === "slp" && <SlpPanel d={data.slp} learnerId={learnerId} onTry={() => record({ mode: "slp" })} />}
      {tab === "ef" && <EfPanel d={data.ef} onToggle={(n) => record({ mode: "ef", step: n })} />}
      {tab === "sel" && <SelPanel d={data.sel} onPick={(emotion) => record({ mode: "sel", emotion })} />}
    </div>
  );
}

function DyslexiaPanel({ d, onAttempt }: { d: DyslexiaSession; onAttempt: (correct: boolean) => void }) {
  const t = useTranslations("learner.specialNeeds");
  const [tapped, setTapped] = React.useState<Record<number, boolean>>({});
  const [coach, setCoach] = React.useState("");
  const allTapped = d.letters.every((_, i) => tapped[i]);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_300px]">
      <div className="rounded-lg bg-card p-7 shadow-none">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-input bg-teal-50 px-3.5 py-1.5 text-sm font-bold text-teal-700">{d.skillLabel}</span>
          <span className="inline-flex items-center gap-2 rounded-input bg-surface px-3.5 py-1.5 text-sm font-extrabold text-ink"><span className={cn("size-2 rounded-full", d.gateReached ? "bg-emerald-500" : "bg-amber-500")} aria-hidden /> {t("dys.mastery", { pct: d.masteryPct, gate: d.gate })}</span>
        </div>
        <h2 className="font-heading text-2xl font-bold text-ink">{t("dys.blend", { sound: d.sound })}</h2>

        <div className="mt-4 mb-2 text-sm font-extrabold uppercase tracking-wide text-muted">{t("dys.beats")}</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {d.vakt.map((v) => (
            <div key={v.label} className="rounded-2xl border border-primary/10 bg-primary/[0.03] p-4 text-center">
              <div className="text-2xl" aria-hidden>{v.icon}</div>
              <div className="mt-1 text-sm font-extrabold text-ink">{v.label}</div>
              <div className="text-xs text-muted">{v.mode}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-lg border border-primary/10 bg-primary/[0.03] p-6 text-center">
          <div className="mb-3 text-xs font-extrabold text-primary-dark">{t("dys.soundBoxes")}</div>
          <div className="flex justify-center gap-3">
            {d.letters.map((letter, i) => (
              <button key={i} type="button" aria-pressed={!!tapped[i]} onClick={() => setTapped((s) => ({ ...s, [i]: !s[i] }))}
                className={cn("size-16 rounded-lg border-[2.5px] font-heading text-xl font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  tapped[i] ? "border-primary bg-primary text-white" : "border-primary/30 bg-card text-primary-dark")}>{letter}</button>
            ))}
          </div>
          <div className="mt-4 font-heading text-3xl font-bold tracking-[3px] text-ink">{allTapped ? d.word : `${d.letters[0]} _ _`}</div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button type="button" onClick={() => { onAttempt(true); setCoach(t("dys.coachWin")); }} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><ThumbsUp className="size-4" aria-hidden /> {t("dys.gotIt")}</button>
          <button type="button" onClick={() => setCoach(t("dys.coachSlow"))} className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Turtle className="size-4" aria-hidden /> {t("dys.slower")}</button>
          <button type="button" onClick={() => setCoach(t("dys.coachBreak"))} className="inline-flex items-center gap-1.5 rounded-lg bg-primary/5 px-4 py-2.5 text-sm font-bold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Coffee className="size-4" aria-hidden /> {t("dys.break")}</button>
        </div>
      </div>

      <div className="flex flex-col gap-3.5">
        <div className="rounded-lg bg-card p-4 text-center shadow-none">
          <Sparkles className="mx-auto size-7 text-primary motion-safe:animate-pulse" aria-hidden />
          <p aria-live="polite" className="mt-2 text-sm font-semibold leading-relaxed text-muted">{coach || t("dys.coachDefault")}</p>
        </div>
        <div className="rounded-lg bg-card p-[18px] shadow-none">
          <div className="mb-2.5 font-heading text-sm font-bold text-ink">{t("dys.adaptsTitle")}</div>
          <div className="flex flex-col gap-1.5 text-xs">
            {d.adapts.map((a) => (
              <div key={a.level} className="flex justify-between"><span className="text-muted">{a.level}</span><span className={cn("font-bold", a.current ? "text-primary-dark" : "text-ink")}>{a.detail}</span></div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SlpPanel({ d, learnerId, onTry }: { d: SlpSession; learnerId: string; onTry: () => void }) {
  const t = useTranslations("learner.specialNeeds");
  // Richer ASHA articulation detail (placement cue + developmental norm + inventory
  // progress) for the current target. Best-effort: the core practice card renders
  // even if the detail read is still loading or unavailable.
  const detail = useResult<SlpDetail | null>(() => api.getSlpDetail(learnerId), [learnerId, d.target]);
  // Honest gate: no real ASR is wired to this practice surface yet (see
  // server/services/special-needs/service.ts `scoringAvailable`). Never show
  // a "record my turn" action that would silently produce a fabricated score.
  const scoringAvailable = d.scoringAvailable;
  return (
    <div className="mx-auto max-w-[560px] rounded-lg bg-card p-8 text-center shadow-none">
      <span className="mb-2 inline-block rounded-input bg-pink-50 px-3.5 py-1.5 text-sm font-bold text-pink-700">{t("slp.tag", { target: d.target })}</span>
      <h2 className="font-heading text-2xl font-bold text-ink">{t("slp.title")}</h2>
      <div className="my-4 flex items-center justify-center gap-1.5" aria-label={t("slp.trials", { count: d.trials })}>
        {[0, 1, 2, 3, 4].map((i) => <span key={i} className={cn("h-2.5 w-5 rounded-input", i < Math.min(5, d.trials) ? "bg-emerald-500" : "bg-primary/15")} aria-hidden />)}
      </div>
      <div className="font-heading text-5xl font-bold text-ink">{d.word}</div>
      <p className="mb-5 text-base text-muted">{t("slp.cue")}</p>
      <div className="mb-4 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => {
          if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(d.word);
          utter.rate = 0.85;
          window.speechSynthesis.speak(utter);
        }} className="inline-flex items-center gap-2 rounded-lg bg-primary/5 px-5 py-3.5 text-base font-bold text-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Volume2 className="size-5" aria-hidden /> {t("slp.hear")}</button>
        {scoringAvailable && (
          <button type="button" onClick={onTry} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-pink-500 to-pink-700 px-5 py-3.5 text-base font-bold text-white shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"><Mic className="size-5" aria-hidden /> {t("slp.myTurn")}</button>
        )}
      </div>
      {scoringAvailable ? (
        d.feedback && <div aria-live="polite" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm font-semibold leading-relaxed text-teal-700">{d.feedback}</div>
      ) : (
        <RecoveryState
          kind="unsupported"
          title={t("slp.unavailableTitle")}
          body={t("slp.unavailableBody")}
          actions={[]}
        />
      )}
      {detail.data && (
        <div className="mt-5 rounded-lg border border-pink-100 bg-pink-50/40 px-4 py-3.5 text-left">
          <div className="mb-1 text-xs font-extrabold uppercase tracking-[0.06em] text-pink-700">{t("slp.howToTitle")}</div>
          <p className="text-sm leading-relaxed text-ink">{detail.data.placementCue}</p>
          <p className="mt-2 text-xs font-semibold text-muted">
            {t("slp.progress", { mastered: detail.data.masteredCount, total: detail.data.inventorySize })}
          </p>
        </div>
      )}
      {scoringAvailable && <p className="mt-4 text-xs text-muted">{t("slp.privacy")}</p>}
    </div>
  );
}

function EfPanel({ d, onToggle }: { d: EfPlan | null; onToggle: (n: number) => void }) {
  const t = useTranslations("learner.specialNeeds");
  if (!d) return <div className="rounded-lg bg-card p-6 text-sm font-semibold text-muted shadow-none">{t("ef.empty")}</div>;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
      <div className="rounded-lg bg-card p-6 shadow-none">
        <div className="text-base font-extrabold text-ink">{d.title} · {d.dueLabel}</div>
        <p className="mb-4 mt-0.5 text-sm text-muted">{t("ef.sub")}</p>
        {d.steps.map((c) => (
          <button key={c.n} type="button" aria-pressed={c.done} onClick={() => onToggle(c.n)}
            className={cn("mb-2.5 flex w-full items-center gap-3 rounded-lg border border-primary/10 px-4 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", c.done ? "bg-primary/[0.03]" : "bg-card")}>
            <span className={cn("grid size-[26px] shrink-0 place-items-center rounded-lg border-2", c.done ? "border-emerald-500 bg-emerald-500" : "border-primary/30 bg-card")}>{c.done && <Check className="size-3.5 text-white" aria-hidden />}</span>
            <span className="flex-1">
              <span className={cn("block text-sm font-bold", c.done ? "text-muted line-through" : "text-ink")}>{c.title}</span>
              <span className="block text-xs text-muted">{c.time} · {c.energy}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-3.5">
        <div className="rounded-lg bg-card p-[18px] shadow-none">
          <div className="mb-2 flex items-center gap-1.5 font-heading text-sm font-bold text-ink"><Zap className="size-4" aria-hidden /> {t("ef.energyTitle")}</div>
          <p className="text-xs leading-relaxed text-muted">{t("ef.energyBody")}</p>
        </div>
        <div className="rounded-lg bg-primary/5 p-[18px]">
          <div className="mb-1 font-heading text-sm font-bold text-primary-dark">{t("ef.bufferTitle")}</div>
          <p className="text-xs leading-relaxed text-muted">{t("ef.bufferBody")}</p>
        </div>
      </div>
    </div>
  );
}

function SelPanel({ d, onPick }: { d: SelCheckin; onPick: (emotion: string) => void }) {
  const t = useTranslations("learner.specialNeeds");
  const TINTS = ["bg-yellow-50", "bg-emerald-50", "bg-blue-50", "bg-indigo-50", "bg-red-50", "bg-purple-50"];
  return (
    <div>
      <div className="mb-5 text-center">
        <span className="mb-2 inline-block rounded-input bg-primary/10 px-3.5 py-1.5 text-sm font-bold text-primary-dark">{t("sel.tag")}</span>
        <h2 className="font-heading text-2xl font-bold text-ink">{t("sel.title")}</h2>
        <p className="mt-1 text-base text-muted">{t("sel.sub")}</p>
      </div>
      <div className="mx-auto grid max-w-[620px] grid-cols-2 gap-3.5 sm:grid-cols-3">
        {d.options.map((f, i) => (
          <button key={f.code} type="button" aria-pressed={d.picked === f.code} onClick={() => onPick(f.code)}
            className={cn("flex flex-col items-center justify-center rounded-lg border-2 p-5 shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2", TINTS[i % TINTS.length], d.picked === f.code ? "border-primary" : "border-transparent")}>
            <span className="text-4xl" aria-hidden>{f.emoji}</span>
            <span className="mt-1.5 text-base font-bold text-ink">{f.label}</span>
          </button>
        ))}
      </div>
      {d.message && (
        <div aria-live="polite" className="mx-auto mt-4 flex max-w-[620px] items-center gap-3.5 rounded-lg bg-card p-5 shadow-none">
          <Sparkles className="size-7 shrink-0 text-primary" aria-hidden />
          <p className="text-sm font-semibold leading-relaxed text-ink">{d.message}</p>
        </div>
      )}
    </div>
  );
}
