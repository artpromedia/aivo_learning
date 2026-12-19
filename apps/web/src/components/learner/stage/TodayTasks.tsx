"use client";
import { useState } from "react";
import { BookOpen, CheckCircle2, Compass, Leaf } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import type { TodayTask } from "@aivo/tutor-surface-protocol";
import { todayCompletedTasks, todayDayDisposition } from "@aivo/stage-runtime/learner/today";
import type { TodayTasksProps } from "@/lib/today-task-props";
export type { TodayTasksProps } from "@/lib/today-task-props";
import { StageAudioButton } from "./StageAudioControls";
import { sharedWebStageAudio } from "./webMediaPort";
import { StageAction } from "./StageAction";
import { SubjectIcon } from "./SubjectIcon";
import styles from "./TodayTasks.module.css";
import { openHelp } from "@/lib/help";


const TODAY_AUDIO_STAGE = { sessionId: "today", problemId: "primary", revision: 0 };
export function TodayTasks({ vm, onActivate, onTaskFocus, onRefresh, onChoose, choices, choiceBusy, pending, loading, failure, workAttention, syncPending, onRetrySync, minimumTarget = 56, pictureFirst, theme = "light", secondary }: TodayTasksProps) {
  const t = useTranslations("todayTasks");
  const tStage = useTranslations("learnerStage");
  const locale = useLocale();
  const [more, setMore] = useState(false);
  const [retryShown, setRetryShown] = useState(false);
  const primary = vm?.primary;
  const disposition = todayDayDisposition(vm, failure);
  const completed = todayCompletedTasks(vm);
  const nonWork = !primary || primary.target.kind === "calm" || primary.target.kind === "browse";
  const stopping = (disposition === "finished" || disposition === "deferred") && nonWork;
  const blocked = disposition === "unavailable" && nonWork;
  const visibleAdditional = (vm?.additional ?? []).filter((task) => !stopping || task.state !== "completed");
  const spoken = disposition === "finished" ? t("finished") : disposition === "deferred" ? t("deferred") : primary?.title ?? t("title");
  const date = vm?.civilDay ? new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${vm.civilDay}T12:00:00Z`)) : null;
  const artwork = (task: TodayTask) => "tutorId" in task.target ? <SubjectIcon tutorId={task.target.tutorId} className={styles.avatar} /> : task.target.kind === "discovery" ? <Compass aria-hidden className={styles.avatar} /> : task.target.kind === "calm" ? <Leaf aria-hidden className={styles.avatar} /> : <BookOpen aria-hidden className={styles.avatar} />;
  const label = (task: TodayTask) => task.target.kind === "resume" ? t("resume") : task.target.kind === "choice" ? t("choose") : t("start");
  const canStart = (task: TodayTask) => (task.state === "ready" || task.state === "in-progress") && vm?.availability !== "cached" && vm?.availability !== "unavailable";
  const taskAction = (task: TodayTask, main = false) => task.target.kind === "choice" ? (
    <div className={styles.choice} aria-busy={choiceBusy}>
      {(choices[task.id] ?? []).map((choice) => <StageAction key={choice.id} actionId={`today-choice-${choice.id}`} label={choice.title}
        primary={main} minimumTarget={Math.max(minimumTarget, main ? 64 : 56)} disabled={choiceBusy || !canStart(task)}
        onFocus={() => onTaskFocus?.(task.id)} onPress={() => onChoose(task, choice.id)}>{choice.title}</StageAction>)}
      {!(choices[task.id]?.length) && <StageAction actionId={`today-choice-retry-${task.id}`} label={t("retry")} minimumTarget={minimumTarget} onPress={onRefresh}>{t("retry")}</StageAction>}
    </div>
  ) : <StageAction actionId={`today-start-${task.id}`} label={`${label(task)}: ${task.title}`} primary={main}
    minimumTarget={Math.max(minimumTarget, main ? 64 : 56)} disabled={!canStart(task)} onFocus={() => onTaskFocus?.(task.id)} onPress={() => onActivate(task)}>{label(task)}</StageAction>;
  return <section data-learner-stage="" data-theme={theme} data-testid="today-tasks" aria-labelledby="today-heading" className={styles.root} style={{ "--today-target": `${Math.max(56, minimumTarget)}px` } as React.CSSProperties}>
    <header className={styles.header}><div><p className={styles.greeting}>{t("greeting")}</p><h1 id="today-heading">{t("title")}</h1>{date && <time dateTime={vm!.civilDay!} className={styles.date}>{date}</time>}</div>
      <StageAudioButton audio={sharedWebStageAudio().audio} stage={TODAY_AUDIO_STAGE} minimumTarget={Math.max(56, minimumTarget)} guidance={{ cueId: "today-primary", segment: { id: "today-primary", locale: /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(locale) ? locale : "en", text: spoken.slice(0, 600), captionText: spoken.slice(0, 600), source: "tts" }, availability: "manual", a11yLabel: t("replay") }} />

    </header>
    {primary && !stopping && !blocked ? <article className={styles.primary} data-testid="today-primary">
      <div className={styles.identity}>
        <div className={pictureFirst ? `${styles.art} ${styles.pictureArt}` : styles.art}>{artwork(primary)}</div>
        <div className={styles.details}><h2 className={pictureFirst ? styles.srOnly : styles.taskTitle} tabIndex={pictureFirst ? undefined : 0}>{primary.title}</h2></div>
      </div>
      {taskAction(primary, true)}
    </article> : stopping ? <article className={styles.primary} data-testid={disposition === "finished" ? "today-finished" : "today-deferred"} data-disposition={disposition}>
      <div className={styles.identity}>
        <div className={pictureFirst ? `${styles.art} ${styles.pictureArt}` : styles.art}>{disposition === "finished" ? <CheckCircle2 aria-hidden className={styles.avatar} /> : <Leaf aria-hidden className={styles.avatar} />}</div>
        <div className={styles.details}>
          <h2 className={styles.taskTitle} tabIndex={0}>{disposition === "finished" ? t("finished") : t("deferred")}</h2>
          {disposition === "finished" && <p>{t("finishedDetail")}</p>}
        </div>
      </div>
      {completed.length > 0 && <ul className={styles.doneList} aria-label={t("finishedCount", { count: completed.length })}>
        {completed.map((task) => <li key={task.id} data-testid={`today-done-${task.id}`}><span className={styles.doneArt}>{artwork(task)}</span><span className={pictureFirst ? styles.srOnly : undefined}>{task.title}</span><CheckCircle2 aria-hidden className={styles.doneMark} /></li>)}
      </ul>}
    </article> : <article className={styles.primary} data-testid="today-empty">
      <div className={styles.identity}><BookOpen aria-hidden className={styles.avatar} /><p>{failure || vm?.availability === "unavailable" || vm?.availability === "partial" || vm?.availability === "cached" ? t("unavailable") : pending ? t("pending") : loading ? null : t("empty")}</p></div>
      {(retryShown || !loading || pending) && <StageAction actionId="today-refresh" label={t("retry")} primary minimumTarget={Math.max(minimumTarget, 64)} onPress={() => { setRetryShown(true); onRefresh(); }}>{t("retry")}</StageAction>}
    </article>}
    {!pictureFirst && !!visibleAdditional.length && <div className={styles.taskRow}>{visibleAdditional.slice(0, 2).map((task) => <article key={task.id} className={styles.task}><div className={styles.smallArt}>{artwork(task)}</div><h2>{task.title}</h2>{taskAction(task)}</article>)}</div>}
    <div className={styles.status} role="status" aria-live="polite">
      {failure ? t("unavailable") : vm?.availability === "cached" ? t("cached", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(vm.asOf)) }) : vm?.availability === "partial" ? t("partial") : null}
      {pending && !failure && <span>{t("pending")}</span>}
      {workAttention && <p>{t("workStatus")}</p>}
    </div>
    {failure && primary && <StageAction actionId="today-recover" label={t("retry")} minimumTarget={minimumTarget} onPress={onRefresh}>{t("retry")}</StageAction>}
    {syncPending && <div className={styles.sync} role="status"><p>{t("sync")}</p><StageAction actionId="today-sync" label={t("retry")} minimumTarget={minimumTarget} onPress={onRetrySync}>{t("retry")}</StageAction></div>}
    <div className={styles.footer}>
    {!pictureFirst && <nav className={styles.secondary} aria-label={t("more")}>
      <Link href="/learner/work">{t("work")}</Link><Link href="/learner/calm">{t("calm")}</Link>
    </nav>}
    {pictureFirst && <div className={styles.support} role="group" aria-label={tStage("help")} data-testid="today-support">
      <Link href="/learner/calm" data-testid="today-break"><Leaf aria-hidden className={styles.supportIcon} /><span>{t("calm")}</span></Link>
      <StageAction actionId="today-help-direct" label={tStage("help")} minimumTarget={Math.max(minimumTarget, 64)} onPress={openHelp}>{tStage("help")}</StageAction>
    </div>}
    <StageAction actionId="today-more" label={t("more")} expanded={more} controls="today-more-tasks" minimumTarget={minimumTarget} onPress={() => setMore((value) => !value)}>{t("more")}</StageAction>
    </div>
    <div id="today-more-tasks" hidden={!more} className={styles.moreContent}>
      {more && <>
      {pictureFirst && primary && <h2>{primary.title}</h2>}
      <nav className={styles.moreLinks} aria-label={t("more")}><Link href="/learner/work">{t("work")}</Link>{!pictureFirst && <Link href="/learner/calm">{t("calm")}</Link>}</nav>
      {visibleAdditional.slice(pictureFirst ? 0 : 2).map((task) => <article key={task.id} className={styles.task}><div className={styles.smallArt}>{artwork(task)}</div><h2>{task.title}</h2>{taskAction(task)}</article>)}
      <Link href="/learner/stages" className={styles.more}>{t("browse")}</Link>
      {!pictureFirst && <StageAction actionId="today-help" label={tStage("help")} minimumTarget={minimumTarget} onPress={openHelp}>{tStage("help")}</StageAction>}
      {secondary}
      </>}
    </div>
  </section>;
}
