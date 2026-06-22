"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Volume2, RotateCcw, Check, Mic, Send } from "lucide-react";
import type { Tutor } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useSpeech, useSpeechRecognition } from "@/lib/useSpeech";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { useToast } from "@/components/primitives/Toast";

type ChatMsg = { id: number; from: "learner" | "tutor"; text: string };

const LEARNER_ID = "noah";

// PHASE-3: lesson content (correct option / number-line answer) comes from the
// tutoring service; the visible strings live in learner.stage.t.* (i18n).
const STAGE: Record<string, { answer?: number; min?: number; max?: number; figure?: string }> = {
  nova: { answer: 7, min: 0, max: 8 },
  spark: { figure: "🦋" },
};

export default function TutorStagePage() {
  const { tutorId } = useParams<{ tutorId: string }>();
  const t = useTranslations("learner.stage");
  const tStages = useTranslations("learner.stages");
  const tt = useTranslations("tutors");
  const tc = useTranslations("common");
  const router = useRouter();
  const { toast } = useToast();

  const tutors = useResult(() => api.listTutorsForLearner(LEARNER_ID), [LEARNER_ID]);
  const [picked, setPicked] = React.useState(false);
  const [reply, setReply] = React.useState<string>("");
  const [composer, setComposer] = React.useState("");
  const [messages, setMessages] = React.useState<ChatMsg[]>([]);
  const { speak } = useSpeech();
  const { start: startMic, stop: stopMic, listening, supported: micSupported } = useSpeechRecognition((text) => setComposer(text));

  const tutor: Tutor | undefined = tutors.data?.find((x) => x.id === tutorId);

  if (tutors.status === "loading") {
    return <div className="grid place-items-center py-24"><Loading label={tc("states.loading")} /></div>;
  }
  if (tutors.status === "error") {
    return <div className="mx-auto max-w-md py-16"><ErrorState onRetry={tutors.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} /></div>;
  }
  if (!tutor || !tutor.unlocked) {
    return (
      <div className="mx-auto max-w-md py-16">
        <PermissionDenied
          title={tutor ? tStages("lockedTitle", { tutor: tt(tutor.id) }) : tc("states.notFoundTitle")}
          body={tutor ? tStages("lockedBody", { tutor: tt(tutor.id) }) : tc("states.notFoundBody")}
          actionLabel={tStages("back")}
          actionHref="/learner/stages"
        />
      </div>
    );
  }

  const meta = STAGE[tutor.id] ?? {};
  const isNumberLine = tutor.surface === "number_line";
  const correctIndex = 0; // design lists the correct option first
  const onCorrect = () => {
    setPicked(true);
    toast("⭐ +1", { tone: "success" });
    window.setTimeout(() => router.push("/learner/stages"), 1300);
  };
  const onWrong = () => setPicked(true);

  const choices = isNumberLine ? [] : (["a", "b", "c"] as const).map((k, i) => ({
    label: t(`t.${tutor.id}.${k}`),
    correct: i === correctIndex,
  }));

  const chips: { key: "notSure" | "explain" | "letsTry"; reply: string }[] = [
    { key: "notSure", reply: t("replyUnsure") },
    { key: "explain", reply: t("replyExplain") },
    { key: "letsTry", reply: t("replyTry") },
  ];

  const promptText = `${t(`t.${tutor.id}.prompt`)} ${t(`t.${tutor.id}.sub`)}`;

  const send = () => {
    const text = composer.trim();
    if (!text) return;
    if (listening) stopMic();
    const id = Date.now();
    setMessages((m) => [
      ...m,
      { id, from: "learner", text },
      { id: id + 1, from: "tutor", text: t("replyTry") },
    ]);
    setComposer("");
  };

  const toggleMic = () => (listening ? stopMic() : startMic());

  return (
    <div
      className="pt-2"
      style={{ background: `radial-gradient(ellipse 80% 40% at 50% 0%, color-mix(in srgb, ${tutor.color} 9%, transparent) 0%, transparent 55%)` }}
    >
      <div className="mx-auto max-w-[780px] px-6 pb-16">
        {/* sprint progress */}
        <div className="mb-[18px] flex items-center gap-4 rounded-[18px] border border-subtle bg-white px-5 py-4 shadow-card">
          <Link href="/learner/stages" aria-label={t("back")} className="text-primary">
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <div>
            <div className="text-sm font-extrabold" style={{ color: tutor.color }}>
              {tt(tutor.id)} · {tt(`subjects.${tutor.subject}`)}
            </div>
            <div className="text-[12.5px] text-muted-faint">{t("sprint", { step: 3, total: 4 })}</div>
          </div>
          <div className="ml-auto flex items-center gap-1.5" aria-hidden>
            <span className="grid size-6 place-items-center rounded-full bg-teal-500 text-[12px] text-white">✓</span>
            <span className="h-[3px] w-5 bg-teal-500" />
            <span className="grid size-6 place-items-center rounded-full bg-teal-500 text-[12px] text-white">✓</span>
            <span className="h-[3px] w-5 bg-[#C9C2DC]" />
            <span className="size-[26px] rounded-full bg-primary ring-4 ring-primary/15" />
            <span className="h-[3px] w-5 bg-[#E0DAEE]" />
            <span className="size-6 rounded-full border-2 border-[#E0DAEE] bg-white" />
          </div>
          <img src="/assets/cloud-coach.png" alt="" className="h-11 w-auto shrink-0" aria-hidden />
        </div>

        {/* coach bubble */}
        <div className="mb-4 flex gap-3">
          <img src="/assets/cloud-coach.png" alt="" className="size-[46px] shrink-0 self-start" aria-hidden />
          <div className="rounded-[4px_18px_18px_18px] border border-subtle bg-white px-5 py-[18px] shadow-[0_8px_22px_rgba(60,40,110,0.06)]">
            <div className="font-heading text-[19px] font-semibold leading-snug text-ink">{t(`t.${tutor.id}.prompt`)}</div>
            <div className="mt-1.5 text-base font-semibold text-muted">{t(`t.${tutor.id}.sub`)}</div>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <button type="button" onClick={() => speak(promptText)} className="inline-flex items-center gap-1.5 rounded-pill bg-[#F4F1FB] px-3.5 py-1.5 text-[12.5px] font-bold text-primary">
                <Volume2 className="size-3.5" aria-hidden /> {t("readAloud")}
              </button>
              <button type="button" onClick={() => speak(promptText)} className="inline-flex items-center gap-1.5 rounded-pill bg-[#F4F1FB] px-3.5 py-1.5 text-[12.5px] font-bold text-primary">
                <RotateCcw className="size-3.5" aria-hidden /> {t("hearAgain")}
              </button>
            </div>
          </div>
        </div>

        {/* surface */}
        <div className="mb-[18px] ml-[58px]">
          {isNumberLine ? (
            <div className="rounded-[20px] border border-subtle bg-white px-6 py-7 shadow-[0_10px_28px_rgba(60,40,110,0.07)]">
              <div className="mb-[18px] text-sm font-extrabold text-ink">{t("useNumberLine")}</div>
              <div className="relative mx-2 my-6 h-1 rounded-full bg-[#E2DCF0]">
                <div className="absolute inset-x-0 -top-3 flex justify-between">
                  {Array.from({ length: (meta.max ?? 8) - (meta.min ?? 0) + 1 }).map((_, idx) => {
                    const n = (meta.min ?? 0) + idx;
                    const sel = picked && n === meta.answer;
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={picked}
                        onClick={() => (n === meta.answer ? onCorrect() : onWrong())}
                        className="flex min-h-[44px] flex-col items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                      >
                        <span
                          className="rounded-full border-[3px] bg-white"
                          style={{
                            width: sel ? 26 : 20,
                            height: sel ? 26 : 20,
                            background: sel ? "#10B981" : "#fff",
                            borderColor: sel ? "#10B981" : tutor.color,
                          }}
                        />
                        <span className="font-heading text-base font-semibold" style={{ color: sel ? "#10B981" : "#5B5470" }}>{n}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              {meta.figure && <div className="mb-2 text-center text-[84px] leading-none">{meta.figure}</div>}
              {choices.map((o, i) => {
                const showCorrect = picked && o.correct;
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={picked}
                    onClick={() => (o.correct ? onCorrect() : onWrong())}
                    className={cn(
                      "flex min-h-[44px] items-center gap-4 rounded-[20px] border-2 px-[22px] py-[18px] text-left shadow-[0_6px_18px_rgba(60,40,110,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                      showCorrect ? "border-emerald-500 bg-emerald-50" : picked ? "border-[#EFEAFA] bg-[#FBFAFE]" : "border-[#EFEAFA] bg-white hover:border-primary-light",
                    )}
                  >
                    <span className="flex-1 font-heading text-xl font-semibold text-ink">{o.label}</span>
                    {showCorrect && (
                      <span className="grid size-[30px] place-items-center rounded-full bg-emerald-500">
                        <Check className="size-4 text-white" strokeWidth={3.4} aria-hidden />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* answer chips */}
        <div className="mb-4 ml-[58px] flex flex-wrap gap-2.5">
          {chips.map((c) => (
            <button key={c.key} type="button" onClick={() => setReply(c.reply)} className="rounded-[14px] bg-[#EAF7EF] px-4 py-2.5 text-[13.5px] font-bold text-teal-600">
              {t(c.key)}
            </button>
          ))}
          <button type="button" onClick={() => router.push("/learner/calm")} className="rounded-[14px] bg-[#F4F1FB] px-4 py-2.5 text-[13.5px] font-bold text-primary">
            {t("needBreak")}
          </button>
        </div>

        {reply && (
          <div className="mb-4 ml-[58px] flex animate-pop-in gap-3">
            <img src="/assets/cloud-coach.png" alt="" className="size-10 shrink-0 self-start" aria-hidden />
            <div className="max-w-[560px] rounded-[4px_16px_16px_16px] border border-[#E6DFF6] bg-[#F6F1FE] px-4 py-3.5 text-[14.5px] font-semibold leading-relaxed text-[#3A2E5E]">
              {reply}
            </div>
          </div>
        )}

        {/* chat thread (learner-typed + tutor replies) */}
        {messages.map((m) =>
          m.from === "learner" ? (
            <div key={m.id} className="mb-4 ml-[58px] flex animate-pop-in justify-end">
              <div className="max-w-[560px] rounded-[16px_16px_4px_16px] bg-gradient-primary px-4 py-3.5 text-[14.5px] font-semibold leading-relaxed text-white">
                {m.text}
              </div>
            </div>
          ) : (
            <div key={m.id} className="mb-4 ml-[58px] flex animate-pop-in gap-3">
              <img src="/assets/cloud-coach.png" alt="" className="size-10 shrink-0 self-start" aria-hidden />
              <div className="max-w-[560px] rounded-[4px_16px_16px_16px] border border-[#E6DFF6] bg-[#F6F1FE] px-4 py-3.5 text-[14.5px] font-semibold leading-relaxed text-[#3A2E5E]">
                {m.text}
              </div>
            </div>
          ),
        )}

        {/* break card */}
        <div className="mb-[18px] ml-[58px] flex items-center gap-3.5 rounded-[18px] border border-[#E6DFF6] bg-[#F4F1FB] px-[18px] py-3.5">
          <img src="/assets/cloud-coach.png" alt="" className="h-11 w-auto shrink-0" aria-hidden />
          <div className="flex-1">
            <div className="text-sm font-extrabold text-primary-dark">{t("breakTitle")}</div>
            <div className="text-[13px] text-[#5B4A86]">{t("breakBody")}</div>
          </div>
          <Link href="/learner/calm" className="whitespace-nowrap rounded-[11px] border border-primary-light/60 bg-white px-4 py-2 text-[13px] font-extrabold text-primary">
            {t("takeBreak")}
          </Link>
        </div>

        {/* composer */}
        <div className="ml-[58px] flex items-center gap-3">
          {micSupported && (
            <button
              type="button"
              onClick={toggleMic}
              aria-label="Voice"
              aria-pressed={listening}
              className={cn(
                "grid size-12 shrink-0 place-items-center rounded-full bg-gradient-primary",
                listening && "ring-4 ring-primary/25 motion-safe:animate-pulse",
              )}
            >
              <Mic className="size-5 text-white" aria-hidden />
            </button>
          )}
          <div className="flex flex-1 items-center gap-2 rounded-pill border border-subtle bg-white py-1.5 pl-[18px] pr-1.5">
            <input
              value={composer}
              onChange={(e) => setComposer(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); send(); } }}
              placeholder={t("composer")}
              className="h-[38px] flex-1 border-none bg-transparent font-rounded text-[15px] text-ink outline-none placeholder:text-muted-faint"
            />
            <button type="button" onClick={send} aria-label="Send" className="grid size-10 place-items-center rounded-full bg-gradient-primary">
              <Send className="size-[18px] text-white" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
