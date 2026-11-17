"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Check } from "lucide-react";
import type { CeremonyState } from "@aivo/tutor-surface-protocol";
import { LEARNER_STAGE_TOKENS } from "@aivo/design-tokens";
import { markCeremonyPresented, shouldPlayCeremony } from "@aivo/stage-runtime/learner/recognition";
import { LearnerPresentationContext } from "@/hooks/useLearnerPresentation";
import { useCompletionRecognition } from "@/hooks/useCompletionRecognition";
import type { CompleteLessonShellResult } from "@/lib/api/lesson-shell";
import { useQuietCelebration } from "../recognition/QuietCelebration";
import { StageAction } from "./StageAction";
import styles from "./MasteryCeremony.module.css";

const markerStore = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
};

export function MasteryCeremony({ state, accountId, quiet = false, reducedMotion = false, minimumTarget = 56, early = false, showXp = false }: {
  state: CeremonyState; accountId: string; quiet?: boolean; reducedMotion?: boolean; minimumTarget?: number; early?: boolean; showXp?: boolean;
}) {
  const t = useTranslations("learner.recognition.ceremony");
  const locale = useLocale();
  const router = useRouter();
  const heading = React.useRef<HTMLHeadingElement>(null);
  const headingId = React.useId();
  const [play, setPlay] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  React.useEffect(() => { if (quiet || reducedMotion) setPlay(false); }, [quiet, reducedMotion]);
  const receipt = state.kind === "received" || state.kind === "granted" ? state.receipt : null;
  const completionId = receipt?.completionId;
  const sessionId = receipt?.sessionId ?? (state.kind === "saving" || state.kind === "resume-needed" ? state.sessionId : "");
  const outcome = state.kind === "saving" ? state.queued ? t("local") : t("saving")
    : state.kind === "resume-needed" ? t("resume")
    : state.kind === "received" && state.grant === "pending" ? t("pending")
    : receipt?.masteryStatus === "mastered" ? t("mastered") : receipt?.masteryStatus === "pending" ? t("practicePending") : t("practice");
  React.useLayoutEffect(() => { heading.current?.focus(); }, []);
  React.useEffect(() => {
    setPlay(false);
    if (!completionId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const fresh = await shouldPlayCeremony(markerStore, accountId, completionId);
      if (cancelled) return;
      const marked = await markCeremonyPresented(markerStore, accountId, completionId);
      if (cancelled || !fresh || !marked) return;
      setAnnouncement(outcome);
      setPlay(!quiet && !reducedMotion);
      timer = setTimeout(() => setPlay(false), LEARNER_STAGE_TOKENS.motion.panel);
    })();
    return () => { cancelled = true; clearTimeout(timer); };
  // Outcome/grant changes for the same receipt are deliberately silent.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, completionId]);
  const target = Math.max(minimumTarget, early ? 64 : 56);
  return <section data-learner-stage="" data-quiet={quiet} data-reduced-motion={reducedMotion} aria-labelledby={headingId}
    className={`${styles.panel} ${play && !quiet && !reducedMotion ? styles.crossfade : ""}`} onAnimationEnd={() => setPlay(false)} style={{ "--ceremony-target": `${target}px` } as React.CSSProperties}>
    {!quiet && <Check aria-hidden="true" className={styles.icon} />}
    <h1 id={headingId} ref={heading} tabIndex={-1}>{t("title")}</h1>
    <p>{outcome}</p>
    <span className={styles.srOnly} aria-live="polite" aria-atomic="true">{announcement}</span>
    {state.kind === "granted" && <div>
      <p>{t("stars", { count: state.grant.effortStars })}</p>
      {showXp && state.grant.xpAwarded !== undefined && <p>{t("xp", { count: state.grant.xpAwarded })}</p>}
      {state.grant.earnedCardIds.length > 0 ? <p>{t("card")}</p> : state.grant.avatarUnlockIds.length > 0 ? <p>{t("avatar")}</p> : null}
    </div>}
    <StageAction actionId="ceremony-done" label={t("done")} primary minimumTarget={target} onPress={() => router.push("/learner")}>{t("done")}</StageAction>
    <nav className={styles.secondary} aria-label={t("more")}>
      {sessionId && <Link href={`/learner/lessons/${encodeURIComponent(sessionId)}`}>{t("review")}</Link>}
      <Link href="/learner/rewards">{t("collection")}</Link>
    </nav>
    {receipt && <details><summary>{t("receipt")}</summary><dl className={styles.receipt} aria-label={t("receipt")}>
      <div><dt>{t("completedAtLabel")}</dt><dd>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(receipt.completedAt))}</dd></div>
      <div><dt>{t("outcomeLabel")}</dt><dd>{outcome}</dd></div>
      {state.kind === "granted" && <>
        <div><dt>{t("starsLabel")}</dt><dd>{state.grant.effortStars}</dd></div>
        {showXp && state.grant.xpAwarded !== undefined && <div><dt>{t("xpLabel")}</dt><dd>{state.grant.xpAwarded}</dd></div>}
        <div><dt>{t("cardsLabel")}</dt><dd>{state.grant.earnedCardIds.length}</dd></div>
        <div><dt>{t("avatarsLabel")}</dt><dd>{state.grant.avatarUnlockIds.length}</dd></div>
      </>}
    </dl></details>}
  </section>;
}

export function CompletionCeremony({ accountId, learnerId, sessionId, result }: { accountId: string; learnerId: string; sessionId: string; result?: CompleteLessonShellResult | null }) {
  const state = useCompletionRecognition(accountId, learnerId, sessionId, result);
  const presentation = React.useContext(LearnerPresentationContext);
  const celebration = useQuietCelebration({ learnerId });
  return <MasteryCeremony key={`${accountId}:${sessionId}`} accountId={accountId} state={state}
    quiet={celebration.quiet || (celebration.ageBand === "g68" && celebration.stored == null)} reducedMotion={celebration.reduceMotion}
    minimumTarget={presentation?.density.hitTarget} early={celebration.ageBand === "prek2"} showXp={presentation?.resolution.state === "known" && celebration.ageBand !== "prek2"} />;
}
