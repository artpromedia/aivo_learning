"use client";
/**
 * E2E-13: say which language literacy lessons use.
 *
 * Literacy is option A: reading, writing and speech lessons are taught in
 * English, and menus, buttons and messages follow the person's language
 * settings. The wording comes from `language.literacy` and its keys from the
 * policy (src/lib/literacy/literacy-language.ts), so it cannot say more than
 * the policy does. Callers decide when to show it with
 * `showsLiteracyLanguageInSettings` / `showsLiteracyLanguageInLesson`.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Info } from "lucide-react";
import { LITERACY_MESSAGE_KEYS as K } from "@/lib/literacy/literacy-language";

/** Settings > Language & region: what the language choices above do not change. */
export function LiteracyLanguageSettingsNote() {
  const t = useTranslations("language.literacy");
  const language = t(K.languageName);
  return (
    <section
      data-testid="literacy-language-note"
      aria-labelledby="literacy-language-title"
      className="mt-6 rounded-lg border border-slate-200 bg-white p-6"
    >
      <h3 id="literacy-language-title" className="font-heading text-lg font-bold text-slate-900">
        {t(K.title)}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-slate-600">
        {t(K.statement, { language })} {t(K.settingsDetail)}
      </p>
    </section>
  );
}

/** In a literacy lesson: the lesson is in English; the learner's menus are not. */
export function LiteracyLanguageLessonNote({ yourLanguage }: { yourLanguage: string }) {
  const t = useTranslations("language.literacy");
  const language = t(K.languageName);
  return (
    <p
      role="status"
      data-testid="lesson-literacy-language"
      className="mb-3 flex items-start gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-2.5 text-sm font-bold text-cyan-900"
    >
      <Info className="mt-px size-4 shrink-0" aria-hidden />
      <span>
        {t(K.statement, { language })} {t(K.lessonDetail, { yourLanguage })}
      </span>
    </p>
  );
}
