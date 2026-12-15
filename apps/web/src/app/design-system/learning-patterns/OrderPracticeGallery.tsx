"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { LESSON_STAGES, type ClientStep } from "@aivo/lesson-shell/client";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { CloudCoachStrip } from "@/components/primitives/CloudCoachStrip";
import { OrderPractice } from "@/components/learner/stage/kit/OrderPractice";
import styles from "@/components/learner/stage/kit/OrderPractice.module.css";

/** Local gallery fixture. No lesson session, answer key, scoring or persistence. */
export default function OrderPracticeGallery({ initialState }: { initialState: Record<string, string> }) {
  const t = useTranslations("learningPatterns");
  const lesson = useTranslations("learner.lesson");
  const subjects = useTranslations("subjectNames");
  const help = useTranslations("domain.wholeLearner");
  const { register, ls } = initialState;
  const band = register === "g35" || register === "g68" || register === "g912" ? register : "prek2";
  const step: ClientStep = {
    id: "gallery-plant-order",
    kind: "order",
    purpose: "practice",
    stage: "practice",
    prompt: t("prompts.sequence"),
    items: [
      { t: t("sequence.sprout") }, { t: t("sequence.seed") },
      { t: t("sequence.fruit") }, { t: t("sequence.flower") },
    ],
  };
  const path = (
    <ol className={styles.path} aria-label={lesson("myLesson")}>
      {LESSON_STAGES.map((stage) => (
        <li key={stage} aria-current={stage === step.stage ? "step" : undefined}>
          {lesson(`stages.${stage}`)}
        </li>
      ))}
    </ol>
  );

  return (
    <main className={styles.gallery}>
      <header className={styles.header}>
        <AivoLogo className={styles.logo} />
        {path}
        <details>
          <summary>{lesson("stepOf", { current: LESSON_STAGES.indexOf(step.stage) + 1, total: LESSON_STAGES.length })}</summary>
          {path}
        </details>
      </header>
      <OrderPractice
        step={step}
        register={band}
        fallback={<h1>{step.prompt}</h1>}
      />
      <CloudCoachStrip
        subject={subjects("science")}
        message={help("routineHelp")}
        pose="pointing"
        quiet={ls === "1"}
        teen={band === "g912"}
        size={72}
      />
    </main>
  );
}
