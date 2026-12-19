"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { Check, Lock } from "lucide-react";
import { IntlClientProvider } from "@/i18n/IntlClientProvider";
import { useLocale, useMessages, useTranslations, type AbstractIntlMessages } from "next-intl";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { BRAIN_STEPS, type BrainStep } from "@/lib/journey/onboarding-stepper";
import type { StepState } from "./Stepper";
import styles from "./SetupFrame.module.css";

const Presentation = createContext(false);
export const useSetupPresentation = () => useContext(Presentation);

// B1.13 applies to product prose. Consent, legal notices, plan names, and
// learner-supplied values must remain verbatim. Work on catalogue templates
// before ICU interpolation, only inside the switched onboarding tree.
const productCopy = new Set([
  "addLearner.gradeHelp", "addLearner.dobTooYoung", "addLearner.dobTooOld",
  "assessment.inviteeThanksBody", "assessment.sections.focus.sub", "assessment.sections.interests.sub",
  "assessment.sections.comfort.info", "assessment.sections.goals.sub", "assessment.sections.goals.info",
  "assessment.sections.services.info", "assessment.sections.writing.info",
  "brainReview.inControlBody", "brainReview.removedNote", "brainReview.removalsSent",
  "brainReview.sendToAivo", "brainReview.contextSent", "brainReview.changesRequested",
  "brainReview.sensoryNone", "brainReview.pacingNotAssessedSub",
  "school.subtitle", "school.homeschoolNote", "school.statusPacingNotConnected",
  "officialRecord.neverAutoBody",
]);

function setupCopy(messages: AbstractIntlMessages, prefix = ""): AbstractIntlMessages {
  return Object.fromEntries(Object.entries(messages).map(([key, value]) => {
    const path = prefix + key;
    if (typeof value !== "string") return [key, setupCopy(value, path + ".")];
    if (!productCopy.has(path)) return [key, value];
    // Learning ends in a consonant in Korean, changing the topic/subject particles.
    const text = value.replace(/\bAivo\b(?! Learning)/g, "Aivo Learning")
      .replaceAll("Aivo Learning는", "Aivo Learning은")
      .replaceAll("Aivo Learning가", "Aivo Learning이");
    return [key, text];
  }));
}

export function SetupPresentation({ children }: { children: ReactNode }) {
  const messages = useMessages();
  const locale = useLocale();
  const localized = useMemo(() => {
    const onboarding = messages.onboarding;
    return onboarding && typeof onboarding === "object"
      ? { ...messages, onboarding: setupCopy(onboarding) }
      : messages;
  }, [messages]);
  return (
    <Presentation.Provider value>
      <IntlClientProvider locale={locale} messages={localized}>{children}</IntlClientProvider>
    </Presentation.Provider>
  );
}

const stages = ["aboutYou", "addLearner", "plan", "assessment", "ready"] as const;
type Stage = (typeof stages)[number];

interface Progress {
  current: Stage;
  learnerConfirmed?: boolean;
  planConfirmed?: boolean;
}

function SetupProgress({ current, learnerConfirmed, planConfirmed }: Progress) {
  const t = useTranslations("onboarding.steps");
  const status = useTranslations("parent.journey.stepper");
  const numbers = new Intl.NumberFormat(useLocale());
  // The parent session is the only fact every deep link proves.
  function stateFor(stage: Stage): StepState {
    if (stage === current) return "active";
    if (stage === "aboutYou" || (stage === "addLearner" && learnerConfirmed) || (stage === "plan" && planConfirmed)) {
      return "done";
    }
    return stages.indexOf(stage) < stages.indexOf(current) ? "visited" : "todo";
  }
  return (
    <ol aria-label={status("label")} className={styles.steps}>
      {stages.map((stage, index) => {
        const state = stateFor(stage);
        return (
          <li key={stage} aria-current={stage === current ? "step" : undefined}>
            <span aria-hidden="true" className={styles.number}>
              {state === "done" ? <Check size={18} /> : numbers.format(index + 1)}
            </span>
            <span>{t(stage)}<span className="sr-only">, {status(`states.${state}`)}</span></span>
          </li>
        );
      })}
    </ol>
  );
}

/** Keep the server's assessment and baseline evidence visible on the review
 * and build screens. These are details of Ready, the fifth stage. */
export function AssessmentDetails({ states }: { states: Record<BrainStep, StepState> }) {
  const label = useTranslations("onboarding.brainReview.stepper");
  const status = useTranslations("parent.journey.stepper.states");
  return (
    <dl className={styles.details}>
      {BRAIN_STEPS.filter((step) => step !== "ready").map((step) => (
        <div key={step}><dt>{label(step)}</dt><dd>{status(states[step])}</dd></div>
      ))}
    </dl>
  );
}

type Props = {
  children: ReactNode;
  progress?: Progress;
  secure?: string;
  learner?: boolean;
  exit?: ReactNode;
  onExit?: () => void;
  main?: boolean;
};

export function SetupFrame(props: Props) {
  return useSetupPresentation() ? <AccessSetup {...props} /> : <>{props.children}</>;
}

function AccessSetup({ children, progress, secure, learner, exit, onExit, main }: Props) {
  const t = useTranslations("onboarding");
  return (
    <div className={`theme-warm aivo-access ${styles.frame}`} data-access-frame={learner ? "learner" : "adult"}>
      <header className="aivo-access-header">
        <AivoLogo className="h-auto min-w-0" />
        <div className={styles.actions}>
          <LanguageSwitcher variant="light" compact="belowSm" />
          {exit !== undefined ? exit : !learner && (
            <Link href="/parent/home" onClick={onExit}>{t("maybeLater")}</Link>
          )}
        </div>
      </header>
      {progress && <SetupProgress {...progress} />}
      {secure && <p className={styles.secure}><Lock size={16} aria-hidden />{secure}</p>}
      {main ? <main id="main-content">{children}</main> : children}
    </div>
  );
}
