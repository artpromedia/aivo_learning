"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  parseDiscoveryAnswer,
  parseDiscoveryDraft,
  type DiscoveryPlayerState,
  type DiscoveryAnswer,
  type DiscoverySupport,
  type DiscoveryStartOptions,
  type DiscoverySubmission,
} from "@aivo/aivo-intelligence-contracts";
import { grantConsent } from "@/lib/api";
import { AiUseDisclosure } from "@/components/consent/AiUseDisclosure";
import {
  aiDisclosureEvidenceRef,
  ENROLLMENT_CONSENT_SCOPE,
} from "@/lib/consent/enrollment-ai-consent";
import { ActivityEditor } from "./ActivityEditor";
import { Frame, ReadAloud } from "./Frame";
import { browserDiscoveryClient } from "./service";
import { supportChoices } from "./supports";
import styles from "./Discovery.module.css";

type Context = "parent" | "learner" | "school_proctor";
type Props = {
  learnerId: string;
  name: string;
  context: Context;
  home: string;
  preparation: DiscoveryStartOptions;
  legacy: React.ReactNode;
  alternate: React.ReactNode;
  canOpenTeamPreparation?: boolean;
};
const readingDirection: Record<string, string> = {
  choice: "Choose your response. Then select Send my work.",
  highlight: "Mark the parts you choose. Then select Send my work.",
  order: "Arrange the steps. Use Earlier and Later. Then select Send my work.",
  group: "Choose a group for each item.",
  draw: "Draw in the space or describe your work.",
  speech:
    "Share your words with your keyboard, dictation or communication device.",
  text: "Write your response. You can edit it before sending.",
  number: "Enter your number.",
  numberLine: "Move the marker or enter your number.",
};

export function DiscoveryLearner({
  learnerId,
  name,
  context,
  home,
  preparation,
  legacy,
  alternate,
  canOpenTeamPreparation = false,
}: Props) {
  const client = React.useMemo(
    () => browserDiscoveryClient(learnerId),
    [learnerId],
  );
  const [state, setState] = React.useState<DiscoveryPlayerState>();
  const [step, setStep] = React.useState<"welcome" | "theme" | "supports">(
    "welcome",
  );
  const [repeatId, setRepeatId] = React.useState<string>();
  const [band, setBand] = React.useState<"young" | "middle" | "older">(
    "middle",
  );
  const introductionApplied = React.useRef(false);
  const [theme, setTheme] = React.useState("");
  const [supports, setSupports] = React.useState<DiscoverySupport[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [draft, setDraft] = React.useState<DiscoveryAnswer | null>(null);
  const [breakOpen, setBreakOpen] = React.useState(false);
  const [attested, setAttested] = React.useState(false);
  const t = useTranslations("assessmentEcosystem.baseline");
  const active = React.useRef(true);
  const lock = React.useRef(false);
  const lastActivity = React.useRef<string | undefined>(undefined);
  const pending = React.useRef<DiscoverySubmission | null>(null);
  const resuming = React.useRef(false);
  const pausedRequest = React.useRef<{
    sessionId: string;
    draft?: { activityId: string; answer: DiscoveryAnswer };
  } | null>(null);
  const retryState = React.useRef<"read" | "start" | "answer" | "pause">(
    "read",
  );
  const sync = React.useCallback(
    async (op: () => Promise<DiscoveryPlayerState>) => {
      if (lock.current || !learnerId) return;
      lock.current = true;
      setBusy(true);
      setError("");
      try {
        const next = await op();
        if (!active.current) return;
        if (
          next.status === "not_started" &&
          next.introduction &&
          !introductionApplied.current
        ) {
          introductionApplied.current = true;
          setBand(next.introduction.band);
          setTheme(next.introduction.theme ?? "");
        }
        if (next.status === "activity") {
          const key = next.sessionId + "/" + next.activity.id;
          if (lastActivity.current !== key || resuming.current) {
            pending.current = null;
            setDraft(next.draft ?? null);
            resuming.current = false;
          }
          lastActivity.current = key;
        }
        if (next.status === "activity") setRepeatId(undefined);
        if (
          next.status === "unavailable" &&
          (next.reason === "permission" || next.reason === "consent")
        ) {
          pending.current = null;
          pausedRequest.current = null;
          setDraft(null);
          retryState.current = "read";
        }
        setState(next);
      } catch {
        if (active.current)
          setError(
            "We couldn’t confirm that update. Check your connection and try again.",
          );
      } finally {
        lock.current = false;
        if (active.current) setBusy(false);
      }
    },
    [learnerId],
  );
  const refresh = React.useCallback(
    () => sync(() => client.state()),
    [client, sync],
  );
  React.useEffect(() => {
    active.current = true;
    void refresh();
    return () => {
      active.current = false;
    };
  }, [refresh]);
  React.useEffect(() => {
    if (
      state?.status !== "loading_activity" &&
      state?.status !== "preparing" &&
      state?.status !== "awaiting_review"
    )
      return;
    const poll = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = window.setInterval(
      poll,
      state?.status === "loading_activity" ? 3500 : 8000,
    );
    window.addEventListener("focus", poll);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", poll);
    };
  }, [state?.status, refresh]);
  function begin() {
    if (state?.status === "paused") resuming.current = true;
    retryState.current = "start";
    setBreakOpen(false);
    void sync(() =>
      client.start({
        ...preparation,
        ...(repeatId ? { repeatSessionId: repeatId } : {}),
        ...(theme.trim() ? { theme: theme.trim() } : {}),
        supports,
      }),
    );
  }
  function send(answer: DiscoveryAnswer) {
    if (state?.status !== "activity" || lock.current) return;
    try {
      parseDiscoveryAnswer(answer, state.activity);
    } catch {
      setError("Check your response before sending.");
      return;
    }
    const submission = pending.current ?? {
      sessionId: state.sessionId,
      activityId: state.activity.id,
      attemptId: crypto.randomUUID(),
      answer,
    };
    pending.current = submission;
    retryState.current = "answer";
    void sync(() => client.answer(submission));
  }
  function retry() {
    if (retryState.current === "answer" && pending.current) {
      const submission = pending.current;
      void sync(() => client.answer(submission));
    } else if (retryState.current === "pause" && pausedRequest.current) {
      const saved = pausedRequest.current;
      void sync(() => client.pause(saved.sessionId, saved.draft));
    } else if (retryState.current === "start") begin();
    else void refresh();
  }
  async function consent() {
    if (!attested || lock.current || context !== "parent") return;
    await sync(async () => {
      // The one enrollment consent (owner decision 2026-12-03): the
      // disclosure above the agreement names the AI use and the third-party
      // provider, so agreeing records `third_party_ai` with the base scope.
      const result = await grantConsent(
        learnerId,
        undefined,
        "in_app_attestation",
        {
          scope: ENROLLMENT_CONSENT_SCOPE,
          evidenceRef: aiDisclosureEvidenceRef("web/discovery#guardian-consent"),
        },
      );
      if (result.status !== "success") throw new Error("Consent was not saved");
      setStep("welcome");
      return client.state();
    });
  }
  const homeLink = (
    <Link className={styles.secondary} href={home}>
      Back to home
    </Link>
  );
  const errorBox = error && (
    <div role="alert" className={styles.notice}>
      {error}{" "}
      <button disabled={busy} onClick={retry}>
        Try again
      </button>
    </div>
  );
  const settings =
    state?.status === "activity" ? state.activity.supports : supports;
  const frame = (
    id: string,
    title: string,
    children: React.ReactNode,
    label?: string,
  ) => (
    <Frame
      id={id}
      title={title}
      label={label}
      large={settings.includes("largeText")}
      quiet={settings.includes("quietLayout")}
    >
      {children}
      {errorBox}
      {busy && <small role="status">Updating…</small>}
    </Frame>
  );
  if (!learnerId) return frame("DA1", "Choose a learner first", homeLink);
  if (!state)
    return frame(
      "DA1",
      "Opening discovery",
      <p role="status">Checking your place…</p>,
    );
  if (state.status === "legacy") return <>{legacy}</>;
  if (state.status === "alternate") {
    if (state.pathway !== "team_observations") return <>{alternate}</>;
    const source =
      preparation.preparationSource ??
      (context === "school_proctor" ? "district" : undefined);
    const href =
      "/discovery-preparation/" +
      encodeURIComponent(learnerId) +
      (source ? "?source=" + encodeURIComponent(source) : "");
    return frame(
      "DA-observations",
      "Share what helps you communicate",
      <>
        <p>
          An adult can share observations about how you communicate and respond.
          Your parent or teacher can open discovery preparation to add them.
        </p>
        <div className={styles.actions}>
          {canOpenTeamPreparation && context !== "learner" && (
            <Link className={styles.primary} href={href}>
              Open discovery preparation
            </Link>
          )}
          {homeLink}
        </div>
      </>,
    );
  }
  if (state.status === "unavailable") {
    if (state.reason === "consent" && context === "parent")
      return frame(
        "DA3",
        t("consentGate.title", { name: name || "your child" }),
        <>
          <p>{t("consentGate.body", { name: name || "your child" })}</p>
          <ul>
            <li>{t("consentGate.point1", { name: name || "your child" })}</li>
            <li>{t("consentGate.point2")}</li>
            <li>{t("consentGate.point3")}</li>
          </ul>
          <AiUseDisclosure />
          <label className={styles.option}>
            <input
              type="checkbox"
              checked={attested}
              onChange={(e) => setAttested(e.target.checked)}
            />
            {t("consentGate.attest", { name: name || "your child" })}
          </label>
          <button
            className={styles.primary}
            disabled={!attested || busy}
            onClick={() => void consent()}
          >
            {t("consentGate.cta")}
          </button>
          {homeLink}
        </>,
      );
    return frame(
      "FN5",
      "Discovery needs a moment",
      <>
        <p role="status">{state.message}</p>
        {state.retryable && (
          <button
            disabled={busy}
            onClick={state.reason === "conflict" ? () => void refresh() : retry}
          >
            Try again
          </button>
        )}
        {state.retryable && retryState.current !== "read" && (
          <button disabled={busy} onClick={() => void refresh()}>
            Check current status
          </button>
        )}
        {homeLink}
      </>,
    );
  }
  if (
    state.status === "not_started" ||
    (repeatId &&
      (state.status === "needs_evidence" || state.status === "ready"))
  ) {
    const welcome =
      (band === "young"
        ? "Let’s explore"
        : band === "older"
          ? "Find your starting point"
          : "Let’s find your starting point") +
      (name ? ", " + name : "") +
      (band === "young" ? "!" : ".");
    if (step === "welcome")
      return frame(
        "DA1",
        welcome,
        <>
          <div className={styles.hero}>
            <div>
              <p>
                {band === "young"
                  ? "Listen, point and show your ideas. You can stop to rest."
                  : band === "older"
                    ? "Try a few different kinds of work so your first lessons start in the right place. You can return across visits."
                    : "Try a few things in your own way. What you show us helps Aivo choose where your lessons begin."}
              </p>
              <div className={styles.actions}>
                <button
                  className={styles.primary}
                  onClick={() => setStep("theme")}
                >
                  Get started
                </button>
                {homeLink}
              </div>
            </div>
            <img
              src="/assets/discovery/discovery-studio-table.webp"
              alt="Drawing compass, wooden blocks and colored paper on an explorer’s map"
            />
          </div>
          <div className={styles.panels}>
            <section>
              <h2>Your visit</h2>
              <ol>
                <li>Get ready</li>
                <li>Try activities</li>
                <li>Finish</li>
              </ol>
            </section>
            <section>
              <h2>Ready for you</h2>
              <p>Take your time. Pause whenever you need to.</p>
              <ReadAloud
                label="Listen to directions"
                text="Get ready, try activities and finish. You can pause whenever you need to."
              />
            </section>
          </div>
        </>,
      );
    if (step === "theme")
      return frame(
        "DA2",
        band === "young" ? "Choose what you like" : "Make this visit yours",
        <>
          <p>
            Pick a story setting or skip. Some activities use everyday stories
            for everyone.
          </p>
          <div className={styles.panels}>
            <section>
              <h2>Story setting</h2>
              <div className={styles.tools}>
                {["Trains", "Building blocks", "Everyday stories"].map(
                  (setting) => (
                    <button
                      key={setting}
                      type="button"
                      aria-pressed={theme === setting}
                      onClick={() => setTheme(setting)}
                    >
                      {setting}
                    </button>
                  ),
                )}
              </div>
              <label>
                Your own setting
                <input
                  type="text"
                  maxLength={96}
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                />
              </label>
            </section>
            <section>
              <h2>Your supports</h2>
              <div className={styles.choices}>
                {supportChoices.map(([code, label]) => (
                  <label className={styles.option} key={code}>
                    <input
                      type="checkbox"
                      checked={supports.includes(code)}
                      onChange={(e) =>
                        setSupports(
                          e.target.checked
                            ? [...supports, code]
                            : supports.filter((s) => s !== code),
                        )
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            </section>
          </div>
          <div className={styles.actions}>
            <button
              className={styles.primary}
              onClick={() => setStep("supports")}
            >
              Continue
            </button>
            <button onClick={() => setStep("welcome")}>Back</button>
          </div>
        </>,
      );
    return frame(
      "DA3",
      band === "young" ? "Show what you notice" : "Here’s how to explore",
      <>
        <p>
          {band === "older"
            ? "Work at a comfortable pace. You can type, mark evidence, or use the number line."
            : "Read or listen to the directions. Show an idea, move a marker, or write a little."}
        </p>
        <div className={styles.panels}>
          <section>
            <h2>When you’re working</h2>
            <ul>
              <li>Try the activity on the screen.</li>
              <li>Choose “I’m not sure” whenever you need it.</li>
              <li>You can take a break and return another day.</li>
            </ul>
          </section>
          <section>
            <h2>This visit</h2>
            <p>One activity at a time. Your submitted work saves as you go.</p>
            <ReadAloud
              label="Listen to directions"
              text="Try the activity on the screen. If you are not sure, tell us. You can pause and come back later."
            />
          </section>
        </div>
        <div className={styles.actions}>
          <button className={styles.primary} disabled={busy} onClick={begin}>
            I’m ready to begin
          </button>
          <button disabled={busy} onClick={() => setStep("theme")}>
            Change settings
          </button>
          {homeLink}
        </div>
      </>,
    );
  }
  if (state.status === "paused")
    return frame(
      "DA10",
      "Your place is saved",
      <>
        <p>
          You can return to the last activity you opened. Your submitted work is
          saved.
        </p>
        <div className={styles.actions}>
          <button className={styles.primary} disabled={busy} onClick={begin}>
            Continue discovery
          </button>
          {homeLink}
        </div>
      </>,
    );
  if (state.status === "activity") {
    const { activity } = state;
    let savedDraft: { activityId: string; answer: DiscoveryAnswer } | undefined;
    if (draft && draft.kind !== "unavailable") {
      try {
        savedDraft = {
          activityId: activity.id,
          answer: parseDiscoveryDraft(draft, activity),
        };
      } catch {
        /* Keep invalid local input editable. */
      }
    }
    if (breakOpen)
      return frame(
        "DA9",
        "Take your time",
        <>
          <p>
            {savedDraft
              ? "Save my place keeps this unfinished response for your account. You can edit it when you come back."
              : "Only the work you already sent will be saved. Choose Keep working if you want to finish this response first."}
          </p>
          <div className={styles.actions}>
            <button
              className={styles.primary}
              onClick={() => setBreakOpen(false)}
            >
              Keep working
            </button>
            <button
              disabled={busy}
              onClick={() => {
                retryState.current = "pause";
                pausedRequest.current = {
                  sessionId: state.sessionId,
                  draft: savedDraft,
                };
                void sync(() => client.pause(state.sessionId, savedDraft));
              }}
            >
              Save my place
            </button>
          </div>
        </>,
      );
    const valid = (() => {
      try {
        parseDiscoveryAnswer(draft, activity);
        return true;
      } catch {
        return false;
      }
    })();
    // The design IDs annotate the preview's subject examples. They never choose an editor.
    const subject = (activity.domain + " " + activity.strand).toLowerCase();
    const screen = /number sense|fraction/.test(subject)
      ? "DA6"
      : /math|numeracy|algebra|calculus/.test(subject)
        ? "DA5"
        : /writing|composition/.test(subject)
          ? "DA7"
          : /science|biology|physic|chemistr/.test(subject)
            ? "DA8"
            : /reading|literacy|english language/.test(subject)
              ? "DA4"
              : "DA-activity";
    return frame(
      screen,
      activity.prompt,
      <>
        <p className={styles.progress}>
          {state.completed} {state.completed === 1 ? "activity" : "activities"}{" "}
          completed
        </p>
        {activity.passage && (
          <div className={styles.passage}>{activity.passage}</div>
        )}
        <div className={styles.tools}>
          {activity.supports.includes("readDirections") && (
            <ReadAloud
              label="Listen to directions"
              text={readingDirection[activity.interaction.kind]}
            />
          )}
          {activity.supports.includes("readPassage") && (
            <ReadAloud
              label="Listen to the question"
              text={[activity.passage, activity.prompt]
                .filter(Boolean)
                .join(" ")}
            />
          )}
        </div>
        <fieldset
          disabled={busy || !!pending.current}
          className={styles.editor}
        >
          <ActivityEditor
            key={activity.id}
            activity={activity}
            value={draft}
            onChange={setDraft}
          />
        </fieldset>
        {pending.current && !busy && (
          <button onClick={retry}>Retry sending this work</button>
        )}
        <div className={styles.actions}>
          <button
            className={styles.primary}
            disabled={!valid || busy || !!pending.current}
            onClick={() => draft && send(draft)}
          >
            Send my work
          </button>
          <button
            disabled={busy || !!pending.current}
            onClick={() => setBreakOpen(true)}
          >
            Take a break
          </button>
        </div>
        <div className={styles.tools}>
          <button
            disabled={busy || !!pending.current}
            onClick={() => send({ kind: "unavailable", reason: "skip" })}
          >
            I’m not sure
          </button>
          <button
            disabled={busy || !!pending.current}
            onClick={() =>
              send({ kind: "unavailable", reason: "access_barrier" })
            }
          >
            I can’t use this activity
          </button>
        </div>
      </>,
      activity.domain + " · " + activity.strand,
    );
  }
  if (state.status === "loading_activity")
    return frame(
      "DA4",
      "Checking your next step",
      <>
        <p role="status">Saving your work and checking what comes next.</p>
        <button disabled={busy} onClick={() => void refresh()}>
          Check status
        </button>
      </>,
    );
  const reviewHref =
    "/profile-review/" +
    encodeURIComponent(learnerId) +
    "?sessionId=" +
    encodeURIComponent(state.sessionId);
  const repeatButton =
    context !== "learner" &&
    (state.status === "needs_evidence" || state.status === "ready") ? (
      <button
        type="button"
        onClick={() => {
          setRepeatId(state.sessionId);
          setStep("welcome");
          setDraft(null);
          pending.current = null;
        }}
      >
        Prepare another discovery visit
      </button>
    ) : null;
  if (state.status === "ready")
    return frame(
      "DA11",
      "Your learning path is ready",
      <>
        <p>Your learning profile has been approved.</p>
        <Link
          className={styles.primary}
          href={context === "learner" ? "/learner" : reviewHref}
        >
          {context === "learner" ? "Go to Today" : "Open discovery results"}
        </Link>
        {repeatButton}
        {homeLink}
      </>,
    );
  if (state.status === "needs_evidence")
    return frame(
      "FN5",
      "We saved what you shared",
      <>
        <p>
          There isn’t enough evidence to set your learning path yet. Your
          grown-up can review the results.
        </p>
        {context !== "learner" && (
          <Link href={reviewHref}>Open discovery results</Link>
        )}
        {repeatButton}
        {homeLink}
      </>,
    );
  return frame(
    "FN1",
    state.status === "preparing"
      ? "Getting your learning path ready"
      : "Your work is ready for review",
    <>
      <p role="status">
        {state.status === "preparing"
          ? "Your activities are complete. Aivo is preparing your results."
          : "Your parent or assigned teacher will review your results before you begin learning."}
      </p>
      <div className={styles.actions}>
        {context !== "learner" && (
          <Link className={styles.primary} href={reviewHref}>
            Open discovery results
          </Link>
        )}
        {homeLink}
      </div>
    </>,
  );
}
