"use client";

import { useEffect, useId, useState } from "react";
import {
  FormSection,
  LearnerIdentity,
  LearnerRecord,
  Notice,
  ReviewQueue,
  StatusCard,
  Stepper,
  WorkspaceState,
} from "@/components/adult-workspace/patterns/WorkspaceParts";
import { DecisionGroup, Proposal } from "@/components/adult-workspace/patterns/Proposal";
import {
  DataEntry,
  SupportLevelBar,
  type Trial,
} from "@/components/adult-workspace/patterns/SupportEvidence";
import styles from "@/components/adult-workspace/patterns/patterns.module.css";
import { catalogs } from "../admin-dashboards/catalog";
import { words } from "./catalog";

const initialTrials: Trial[] = ["alone", "prompt", "shown", "alone", "unobserved"].map((levelId, i) => ({
  levelId,
  observer: "K.",
  localTime: `2026-12-14T09:0${i}`,
}));

export function AdultPatternsGallery({ locale }: { locale: string }) {
  const language = Object.hasOwn(words, locale) ? (locale as keyof typeof words) : "en";
  return <Preview key={language} language={language} />;
}

/** Isolated gallery data. All edits live here and disappear on reload. */
function Preview({ language }: { language: keyof typeof words }) {
  const id = useId();
  const t = words[language];
  const { copy, labels, states } = catalogs[language];
  const [selected, setSelected] = useState("goal");
  const [trials, setTrials] = useState(initialTrials);
  const [announcement, setAnnouncement] = useState("");
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState("");
  const [read, setRead] = useState<keyof typeof dataStates>("ready");
  const dataStates = {
    ready: t.ready,
    loading: copy.loading,
    empty: states.empty,
    partial: states.partial,
    stale: states.stale,
    unavailable: states.unavailable,
    permission_limited: states.permission_limited,
    not_measured: t.notMeasured,
    not_enabled: t.disabled,
  };
  const levels = [
    { id: "alone", label: t.alone, pattern: "solid", observed: true },
    { id: "prompt", label: t.prompt, pattern: "stripe", observed: true },
    { id: "shown", label: t.shown, pattern: "dot", observed: true },
    { id: "unobserved", label: t.unobserved, pattern: "outline", observed: false },
  ] as const;
  const clock = new Intl.DateTimeFormat(language, {
    timeZone: "UTC",
    dateStyle: "medium",
    timeStyle: "long",
  });
  const at = "2026-12-14T09:30:00.000Z";
  const source = { source: t.note, period: t.group, asOf: { at, label: clock.format(new Date(at)) } };
  const history = trials.map(({ levelId, localTime, observer }, index) => {
    const when = new Date(localTime + "Z");
    return {
      id: String(index),
      level: levels.find((item) => item.id === levelId)!,
      observer,
      at: when.toISOString(),
      dateLabel: clock.format(when),
      setting: t.group,
      source: t.note,
      status: t.recorded,
    };
  });
  const sample = <Notice status={{ label: copy.soon, tone: "warn" }}>{t.goal}</Notice>;
  const retry = (
    <div className={styles.actions}>
      <button type="button" onClick={() => setRead("ready")}>
        {copy.retry}
      </button>
    </div>
  );

  function showRead() {
    switch (read) {
      case "ready":
        return <WorkspaceState state="ready">{sample}</WorkspaceState>;
      case "partial":
      case "stale":
        return (
          <WorkspaceState state={read} message={dataStates[read]} retry={retry} {...source}>
            {sample}
          </WorkspaceState>
        );
      case "unavailable":
        return <WorkspaceState state={read} message={states.unavailable} retry={retry} />;
      default:
        return <WorkspaceState state={read} message={dataStates[read]} />;
    }
  }

  useEffect(() => {
    if (note === saved) return;
    const timeout = setTimeout(() => setSaved(note), 500);
    return () => clearTimeout(timeout);
  }, [note, saved]);

  return (
    <section
      lang={language}
      dir={language === "ar" ? "rtl" : "ltr"}
      aria-labelledby={id}
      className={styles.gallery}
      id="adult-patterns"
    >
      <h2 id={id}>{t.heading}</h2>
      <p>
        {copy.sample} · {t.preview}
      </p>
      <Stepper
        label={t.record}
        current="observe"
        steps={[
          { id: "record", label: t.record },
          { id: "observe", label: t.evidence },
          { id: "decision", label: t.decision },
        ]}
      />
      <div className={styles.split}>
        <LearnerRecord
          identity={<LearnerIdentity name="S. R." portrait={{ initials: "SR" }} />}
          label={t.record}
          selected={selected}
          onSelect={setSelected}
          items={[
            { id: "goal", label: t.goal, panel: t.suggest },
            { id: "evidence", label: t.evidence, panel: t.why },
          ]}
        />
        <ReviewQueue header={{ title: copy.reviews }} source={source}>
          {sample}
        </ReviewQueue>
      </div>
      <div className={styles.split}>
        <DataEntry
          title={t.goal}
          levels={levels}
          observer="K."
          localTime="2026-12-14T09:10"
          labels={{
            observer: t.observer,
            date: labels.date + " (UTC)",
            record: t.log,
            undo: t.undo,
            failed: t.failed,
            retry: copy.retry,
          }}
          announcement={announcement}
          onRecord={async (trial) => {
            setTrials((previous) => [...previous, trial]);
            setAnnouncement(
              [t.recorded, levels.find((item) => item.id === trial.levelId)?.label, trial.observer].join(
                " · ",
              ),
            );
          }}
          onUndo={
            trials.length > initialTrials.length
              ? async () => {
                  setTrials((previous) => previous.slice(0, -1));
                  setAnnouncement(t.undone);
                }
              : undefined
          }
        />
        <SupportLevelBar
          history={history}
          title={t.level}
          labels={labels}
          states={states}
          {...source}
          columns={t}
          format={new Intl.NumberFormat(language).format}
        />
      </div>
      <div className={styles.split}>
        <Proposal
          title={t.goal}
          origin={{ type: "ai", label: t.ai }}
          decider={t.decider}
          changes={[{ id: "card", text: t.suggest }]}
          rationale={t.why}
          source={source}
        >
          <DecisionGroup
            revision="sample"
            label={t.decision}
            subject={"S. R. · " + t.suggest}
            choices={{
              agree: { label: t.agree, consequence: t.preview },
              ask: { label: t.ask, consequence: t.preview, reason: t.ask },
              decline: { label: t.decline, consequence: t.preview },
            }}
            cancel={t.cancel}
            confirm={t.confirm}
            failed={t.failed}
            onConfirm={async (decision) => t[decision] + " · " + t.saved}
          />
        </Proposal>
        <div className={styles.stack}>
          <FormSection
            title={t.note}
            save={
              note === saved
                ? { state: "saved", message: note ? t.saved : copy.sample }
                : { state: "dirty", message: t.dirty }
            }
          >
            <label>
              {t.note}
              <textarea value={note} onChange={(event) => setNote(event.currentTarget.value)} />
            </label>
          </FormSection>
          <StatusCard
            title={copy.states}
            action={
              <select
                aria-label={copy.states}
                value={read}
                onChange={(event) => setRead(event.target.value as keyof typeof dataStates)}
              >
                {Object.entries(dataStates).map(([key, value]) => (
                  <option key={key} value={key}>
                    {value}
                  </option>
                ))}
              </select>
            }
          >
            {showRead()}
          </StatusCard>
        </div>
      </div>
    </section>
  );
}
