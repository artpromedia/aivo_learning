"use client";

/**
 * ScratchPadPractice — the standalone practice tool (learner dashboard).
 *
 * Number practice, alphabet practice (locale-aware glyph sets — Arabic,
 * Devanagari, accented Latin… never Latin-assumed), sentence practice, free
 * drawing, math/science notebooks, and journal — each opens a durable
 * scratch pad session with the right mode + template, autosaves, and
 * submits. K–5 handwriting practice adds trace guides with a fading ladder.
 */
import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import * as api from "@/lib/api";
import {
  NUMBER_GLYPHS,
  glyphSetForLocale,
  type ScratchPadAutosavePayload,
  type ScratchPadMode,
} from "@aivo/scratch-pad";
import type { ScratchPadCreateResult } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";
import { ScratchPadCanvas } from "./ScratchPadCanvas";

const PRACTICE_MODES: Array<{ key: string; mode: ScratchPadMode; i18n: string; glyphs?: "numbers" | "letters" }> = [
  { key: "numbers", mode: "number_writing", i18n: "practice.numbers", glyphs: "numbers" },
  { key: "letters", mode: "letter_writing", i18n: "practice.letters", glyphs: "letters" },
  { key: "sentences", mode: "sentence_writing", i18n: "practice.sentences" },
  { key: "drawing", mode: "free_draw", i18n: "practice.drawing" },
  { key: "mathNotebook", mode: "math_scratch", i18n: "practice.mathNotebook" },
  { key: "scienceNotebook", mode: "science_diagram", i18n: "practice.scienceNotebook" },
  { key: "journal", mode: "reflection_journal", i18n: "practice.journal" },
];

export function ScratchPadPractice({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.scratchPad");
  const locale = useLocale();
  const [selected, setSelected] = React.useState(PRACTICE_MODES[3]); // free drawing default
  const [glyph, setGlyph] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<ScratchPadCreateResult | null>(null);
  const [status, setStatus] = React.useState<"pick" | "opening" | "drawing" | "submitted" | "error">("pick");
  const [summary, setSummary] = React.useState("");

  const glyphSet = glyphSetForLocale(locale);
  const glyphChoices =
    selected.glyphs === "numbers" ? NUMBER_GLYPHS : selected.glyphs === "letters" ? glyphSet.glyphs : null;

  async function start(modeEntry: (typeof PRACTICE_MODES)[number], chosenGlyph?: string) {
    setSelected(modeEntry);
    setGlyph(chosenGlyph ?? null);
    setStatus("opening");
    const result = await api.createScratchPadSession(learnerId, {
      mode: modeEntry.mode,
      prompt: chosenGlyph ? t("practice.tracePrompt", { glyph: chosenGlyph }) : t(`${modeEntry.i18n}` as never),
      subjectId: modeEntry.mode === "number_writing" || modeEntry.mode === "math_scratch" ? "math" : undefined,
    });
    if (result.status === "success" && result.data) {
      setOpen(result.data);
      setStatus("drawing");
    } else {
      setStatus("error");
    }
  }

  const handleAutosave = React.useCallback(
    async (payload: ScratchPadAutosavePayload): Promise<boolean> => {
      if (!open) return true;
      const result = await api.autosaveScratchPad(open.session.id, payload as unknown as Record<string, unknown>);
      return result.status === "success";
    },
    [open],
  );

  async function handleSubmit() {
    if (!open) return;
    const result = await api.submitScratchPad(open.session.id);
    if (result.status === "success" && result.data) {
      setStatus("submitted");
      setSummary(result.data.description ?? "");
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_240px]">
      <div>
        <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t("practice.pickerLabel")}>
          {PRACTICE_MODES.map((entry) => (
            <button
              key={entry.key}
              type="button"
              aria-pressed={selected.key === entry.key && status !== "pick"}
              onClick={() => (entry.glyphs ? (setSelected(entry), setStatus("pick"), setGlyph(null)) : void start(entry))}
              className={cn(
                "rounded-pill px-3.5 py-2 text-[13px] font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                selected.key === entry.key ? "bg-gradient-primary text-white" : "bg-card text-muted hover:bg-primary/5",
              )}
            >
              {t(entry.i18n as never)}
            </button>
          ))}
        </div>

        {glyphChoices && status === "pick" && (
          <div className="mb-3 rounded-[18px] bg-card p-4 shadow-sm">
            <div className="mb-2 text-[13px] font-bold text-muted" dir={glyphSet.rtl && selected.glyphs === "letters" ? "rtl" : "ltr"}>
              {t("practice.chooseGlyph")}
            </div>
            <div className="flex flex-wrap gap-1.5" dir={glyphSet.rtl && selected.glyphs === "letters" ? "rtl" : "ltr"}>
              {glyphChoices.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => void start(selected, g)}
                  className="grid size-11 place-items-center rounded-[10px] bg-primary/5 font-heading text-[20px] font-bold text-primary-dark hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        )}

        {status === "opening" && (
          <p className="rounded-[18px] bg-card p-6 text-sm font-semibold text-muted shadow-sm" aria-live="polite">
            {t("opening")}
          </p>
        )}
        {status === "error" && (
          <p className="rounded-[18px] bg-card p-6 text-sm font-semibold text-red-600 shadow-sm" aria-live="polite">
            {t("openError")}
          </p>
        )}
        {(status === "drawing" || status === "submitted") && open && (
          <ScratchPadCanvas
            sessionId={open.session.id}
            pageId={open.pageId}
            template={open.session.template as never}
            adaptation={open.adaptation as never}
            traceGlyph={glyph ?? undefined}
            disabled={status === "submitted"}
            onAutosave={handleAutosave}
            onSubmit={() => void handleSubmit()}
          />
        )}
        {status === "submitted" && (
          <p className="mt-3 rounded-[12px] bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800" aria-live="polite">
            {t("practice.saved")} {summary}
          </p>
        )}
      </div>
      <div className="rounded-[18px] bg-card p-[18px] shadow-sm">
        <div className="mb-2 font-heading text-sm font-bold text-ink">{t("practice.aboutTitle")}</div>
        <p className="text-[12.5px] leading-relaxed text-muted">{t("practice.aboutBody")}</p>
      </div>
    </div>
  );
}
