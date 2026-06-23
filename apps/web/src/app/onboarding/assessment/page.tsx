"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  Calculator, BookOpen, PenLine, FlaskConical, Users, Code2, Blocks, Palette, Music, Rocket,
  Trophy, Volume2, Sun, Hand, Wind, Activity, VolumeX, ListChecks, Timer, Circle, Star, Target,
  Info, Check, ChevronLeft, ArrowRight, CheckCircle2, Loader2,
  type LucideIcon,
} from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { FieldError } from "@/components/states/FieldError";

const ICONS: Record<string, LucideIcon> = {
  math: Calculator, reading: BookOpen, writing: PenLine, science: FlaskConical, social: Users, coding: Code2,
  booksStories: BookOpen, building: Blocks, artDrawing: Palette, music: Music, space: Rocket, sports: Trophy,
  loudNoises: Volume2, brightLights: Sun, crowds: Users, textures: Hand, smells: Wind, touch: Hand,
  movementBreaks: Activity, quietSpace: VolumeX, shortTasks: ListChecks, visualTimer: Timer, fidgetToy: Circle, rewards: Star,
  readingConfidence: BookOpen, stayingFocused: Target, enjoyingMath: Calculator, writingSpelling: PenLine, makingFriends: Users, independence: Star,
};

interface Q { id: string; labelKey: string; helper: "selectAll" | "pickClosest"; multi: boolean; opts: string[]; icons: boolean }
interface Section { key: string; questions: Q[] }

const SECTIONS: Section[] = [
  { key: "focus", questions: [{ id: "subjects", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["math", "reading", "writing", "science", "social", "coding"] }] },
  { key: "interests", questions: [{ id: "interests", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["booksStories", "building", "artDrawing", "music", "space", "sports"] }] },
  { key: "sensory", questions: [
    { id: "sensory", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["loudNoises", "brightLights", "crowds", "textures", "smells", "touch"] },
    { id: "change", labelKey: "q2", helper: "pickClosest", multi: false, icons: false, opts: ["calm", "headsUp", "tricky", "depends"] },
  ] },
  { key: "energy", questions: [{ id: "focus", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["movementBreaks", "quietSpace", "shortTasks", "visualTimer", "fidgetToy", "rewards"] }] },
  { key: "comfort", questions: [
    { id: "reading_comfort", labelKey: "qReading", helper: "pickClosest", multi: false, icons: false, opts: ["new", "buildingLevel", "ongrade", "loves"] },
    { id: "math_comfort", labelKey: "qMath", helper: "pickClosest", multi: false, icons: false, opts: ["new", "buildingLevel", "ongrade", "loves"] },
  ] },
  { key: "goals", questions: [{ id: "goals", labelKey: "q", helper: "selectAll", multi: true, icons: true, opts: ["readingConfidence", "stayingFocused", "enjoyingMath", "writingSpelling", "makingFriends", "independence"] }] },
];
const TOTAL = SECTIONS.length;

type Answers = Record<string, string | string[]>;

export default function AssessmentPage() {
  const t = useTranslations("onboarding.assessment");
  const tRoot = useTranslations("onboarding");
  const router = useRouter();
  const params = useSearchParams();
  const learnerId = params.get("learnerId") ?? "";
  const name = params.get("name") ?? "your child";
  const urlStep = Math.min(Math.max(parseInt(params.get("step") ?? "1", 10) || 1, 1), TOTAL);

  const loaded = useResult(() => api.getOrCreateParentAssessment(learnerId), [learnerId]);
  const [answers, setAnswers] = React.useState<Answers>({});
  const [step, setStep] = React.useState(urlStep);
  const [errors, setErrors] = React.useState<Set<string>>(new Set());
  const [saveState, setSaveState] = React.useState<"saved" | "saving" | "error">("saved");

  React.useEffect(() => {
    if (loaded.status === "success" && loaded.data) setAnswers(loaded.data.answers as Answers);
  }, [loaded.status, loaded.data]);

  const setUrlStep = (n: number) => {
    const sp = new URLSearchParams(Array.from(params.entries()));
    sp.set("step", String(n));
    router.replace(`/onboarding/assessment?${sp.toString()}`, { scroll: false });
  };

  if (!learnerId) {
    return (
      <div className="theme-cool font-rounded grid min-h-screen place-items-center bg-canvas-cool px-6">
        <div className="w-full max-w-md">
          <ErrorState
            title={t("noLearnerTitle")}
            body={t("noLearnerBody")}
            onRetry={() => router.push("/onboarding/learner/new")}
            retryLabel={t("noLearnerCta")}
            onGetHelp={() => undefined}
          />
        </div>
      </div>
    );
  }
  if (loaded.status === "loading") {
    return (
      <div className="theme-cool font-rounded grid min-h-screen place-items-center bg-canvas-cool px-6">
        <Loading label={t("saving")} />
      </div>
    );
  }
  if (loaded.status === "error") {
    return (
      <div className="theme-cool font-rounded grid min-h-screen place-items-center bg-canvas-cool px-6">
        <div className="w-full max-w-md">
          <ErrorState onRetry={loaded.reload} onGetHelp={() => undefined} />
        </div>
      </div>
    );
  }

  const section = SECTIONS[step - 1];
  const isMulti = (q: Q) => q.multi;
  const isAnswered = (q: Q) => {
    const v = answers[q.id];
    return q.multi ? Array.isArray(v) && v.length > 0 : typeof v === "string" && !!v;
  };

  const toggle = (q: Q, opt: string) => {
    setErrors((e) => {
      const n = new Set(e);
      n.delete(q.id);
      return n;
    });
    setAnswers((prev) => {
      if (q.multi) {
        const cur = (prev[q.id] as string[]) ?? [];
        return { ...prev, [q.id]: cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt] };
      }
      return { ...prev, [q.id]: opt };
    });
  };

  const advance = async () => {
    const unanswered = section.questions.filter((q) => !isAnswered(q)).map((q) => q.id);
    if (unanswered.length) {
      setErrors(new Set(unanswered));
      return;
    }
    setSaveState("saving");
    const sectionData: Answers = {};
    section.questions.forEach((q) => (sectionData[q.id] = answers[q.id]));
    const res = await api.patchAssessmentSection(learnerId, section.key, sectionData);
    setSaveState(res.status === "success" ? "saved" : "error");
    if (res.status !== "success") return;
    if (step < TOTAL) {
      const next = step + 1;
      setStep(next);
      setUrlStep(next);
      window.scrollTo({ top: 0 });
    } else {
      router.push(`/onboarding/baseline?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}`);
    }
  };

  const back = () => {
    if (step <= 1) return;
    const prev = step - 1;
    setStep(prev);
    setUrlStep(prev);
  };

  return (
    <div className="theme-cool font-rounded flex min-h-screen flex-col bg-[radial-gradient(ellipse_80%_50%_at_70%_0%,#ECE7FB_0%,transparent_60%)] text-ink">
      {/* topbar */}
      <header className="border-b border-subtle bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1400px] items-center justify-between px-6 sm:px-9">
          <img src="/assets/aivo-logo-purple.png" alt="AIVO Learning" className="h-[30px] w-auto" />
          <div className="flex items-center gap-4">
            <span className="hidden text-[15px] font-bold text-muted sm:inline">
              {t("stepLabel", { current: step, total: TOTAL })}
            </span>
            <div className="flex gap-1.5">
              {Array.from({ length: TOTAL }).map((_, i) => (
                <span
                  key={i}
                  className={cn("h-[7px] w-9 rounded-full", i < step ? "bg-primary" : "bg-[#E2DCF0]")}
                />
              ))}
            </div>
          </div>
          <Link href="/parent/home" className="text-[15px] font-bold text-muted">
            {t("saveExit")}
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] flex-1 px-6 pb-[130px] pt-10 sm:px-9">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,660px)_1fr]">
          <div>
            <span className="mb-5 inline-block rounded-full bg-teal-50 px-[18px] py-2 text-sm font-bold text-teal-600">
              {t(`sections.${section.key}.eyebrow`)}
            </span>
            <h1 className="font-heading text-[40px] font-bold leading-[1.05] tracking-tight text-ink sm:text-[52px]">
              {t(`sections.${section.key}.title`)}
            </h1>
            <p className="mb-6 mt-4 max-w-[560px] text-lg leading-relaxed text-muted">
              {t(`sections.${section.key}.sub`)}
            </p>
            <div className="mb-8 flex max-w-[600px] gap-3 rounded-[18px] bg-primary/5 p-5">
              <Info className="mt-0.5 size-[22px] shrink-0 text-primary" aria-hidden />
              <p className="text-[15px] leading-relaxed text-[#4B4364]">
                <b className="text-primary-dark">{t(`sections.${section.key}.infoLead`)}</b>{" "}
                {t(`sections.${section.key}.info`)}
              </p>
            </div>

            {section.questions.map((q) => (
              <div key={q.id} className="mb-8">
                <h3 className="font-heading text-[23px] font-semibold text-ink">
                  {t(`sections.${section.key}.${q.labelKey}`)}
                </h3>
                <p className="mb-4 mt-1 text-[15px] text-muted-faint">{t(q.helper)}</p>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {q.opts.map((opt) => {
                    const selected = q.multi
                      ? ((answers[q.id] as string[]) ?? []).includes(opt)
                      : answers[q.id] === opt;
                    const Icon = q.icons ? ICONS[opt] : null;
                    return (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggle(q, opt)}
                        className={cn(
                          "flex w-full items-center gap-3.5 rounded-[18px] border-[1.5px] bg-white p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                          selected ? "border-primary shadow-[0_3px_10px_rgba(60,40,110,0.08)]" : "border-subtle shadow-[0_3px_10px_rgba(60,40,110,0.03)] hover:border-primary-light",
                        )}
                      >
                        {Icon && (
                          <span className={cn("grid size-11 shrink-0 place-items-center rounded-full", selected ? "bg-primary/15" : "bg-[#F4F1FB]")}>
                            <Icon className="size-[21px] text-primary" aria-hidden />
                          </span>
                        )}
                        <span className={cn("flex-1 text-base font-bold", selected ? "text-primary-dark" : "text-ink")}>
                          {t(`options.${opt}`)}
                        </span>
                        <span
                          className={cn(
                            "grid size-[26px] shrink-0 place-items-center rounded-full",
                            selected ? "bg-primary" : "border-2 border-[#D8D0EA] bg-white",
                          )}
                        >
                          {selected && <Check className="size-3.5 text-white" strokeWidth={3.4} aria-hidden />}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {errors.has(q.id) && <FieldError>{t("selectAll")}</FieldError>}
              </div>
            ))}
          </div>

          {/* mascot */}
          <div className="sticky top-8 hidden flex-col items-center pt-2.5 lg:flex">
            <div className="relative w-[300px]">
              <div className="animate-pop-in rounded-[20px_20px_20px_4px] bg-white p-5 text-[15px] font-semibold leading-relaxed text-[#4B4364] shadow-[0_12px_30px_rgba(60,40,110,0.1)]">
                {t(`sections.${section.key}.say`)}
              </div>
              <img src="/assets/cloud-coach.png" alt="" className="mx-auto -mt-1.5 block h-auto w-[150px] animate-floaty" aria-hidden />
            </div>
          </div>
        </div>
      </main>

      {/* footer */}
      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-subtle bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-6 py-4 sm:px-9">
          <button
            type="button"
            onClick={back}
            className={cn("flex items-center gap-2 text-base font-bold text-muted", step === 1 && "invisible")}
          >
            <ChevronLeft className="size-[18px]" aria-hidden /> {tRoot("back")}
          </button>
          <div className="flex items-center gap-2 text-sm font-bold">
            {saveState === "saving" ? (
              <span className="flex items-center gap-1.5 text-muted">
                <Loader2 className="size-4 animate-spin" aria-hidden /> {t("saving")}
              </span>
            ) : saveState === "error" ? (
              <span className="text-error">{t("saveError")}</span>
            ) : (
              <span className="flex items-center gap-1.5 text-green-600">
                <CheckCircle2 className="size-[17px]" aria-hidden /> {t("autosaved")}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={advance}
            className="flex items-center gap-2.5 rounded-full bg-gradient-primary px-8 py-3.5 text-[17px] font-bold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {step === TOTAL ? t("startDiscovery") : t("saveContinue")}
            <ArrowRight className="size-[19px]" aria-hidden />
          </button>
        </div>
      </footer>
    </div>
  );
}
