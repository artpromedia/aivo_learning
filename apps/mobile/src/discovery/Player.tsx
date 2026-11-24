import * as React from "react";
import { AppState, Image, View } from "react-native";
import * as Crypto from "expo-crypto";
import {
  Body,
  Button,
  Card,
  Field,
  H2,
  Option,
  s,
} from "@mobile/preparation/Parts";
import { Text } from "@mobile/components/ApprovedType";
import { useApp } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { speak, stopSpeaking } from "@mobile/speak";
import { useProtectedSession } from "@mobile/focus/useProtectedSession";
import type {
  DiscoveryClient,
  DiscoveryPlayerState,
  DiscoverySupport,
} from "@aivo/aivo-intelligence-contracts";
import type { BaselineProps } from "@mobile/screens/Baseline";
import { nativeDraftStorage } from "@mobile/lib/prelearner/draftStorage";
import type {
  DiscoveryWork,
  DiscoveryWorkScope,
} from "@mobile/lib/prelearner/secureDraftChunks";
import { nativeDiscoveryClient } from "./client";
import { ActivityEditor } from "./ActivityEditor";
import { freshWork, validAnswer, portableDraft } from "./work";
import { Notice, Surface } from "./Surface";
import { useOpenReview } from "./Review";

type Item = Extract<DiscoveryPlayerState, { status: "activity" }>;
type Failure = Extract<DiscoveryPlayerState, { status: "unavailable" }>;
const options: [DiscoverySupport, string][] = [
  ["readDirections", "Read directions aloud"],
  ["readPassage", "Read passages aloud when allowed"],
  ["largeText", "Larger reading text"],
  ["quietLayout", "Fewer controls on screen"],
  ["breaks", "Breaks between items"],
  ["untimed", "Take my time"],
  ["aac", "Use my communication device"],
];
function WorkItem({
  row,
  scope,
  api,
  update,
  pauseExit,
}: {
  row: Item;
  scope: DiscoveryWorkScope;
  api: DiscoveryClient;
  update: (next: DiscoveryPlayerState) => void;
  pauseExit: () => void;
}) {
  const [work, setWork] = React.useState<DiscoveryWork | null>(null);
  const current = React.useRef<DiscoveryWork | null>(null);
  const active = React.useRef(true);
  const pending = React.useRef(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState("");
  const [tools, setTools] = React.useState(false);
  const [readVersion, refresh] = React.useReducer((x) => x + 1, 0);
  const key = JSON.stringify(scope);
  React.useEffect(() => {
    let valid = true;
    active.current = true;
    void nativeDraftStorage
      .readWork(scope)
      .then((data) => {
        if (!valid) return;
        const published = row.draft;
        const next = data ?? {
          ...freshWork(Crypto.randomUUID()),
          ...(published
            ? {
                answer: published,
                numberText:
                  published.kind === "number" || published.kind === "numberLine"
                    ? String(published.value)
                    : "",
              }
            : {}),
        };
        current.current = next;
        setWork(next);
        setNotice("");
      })
      .catch(() => {
        if (valid)
          setNotice(
            "Your saved work could not open. Unlock this device and try again.",
          );
      });
    return () => {
      valid = false;
      active.current = false;
      clearTimeout(timer.current);
      stopSpeaking();
    };
  }, [key, readVersion]); // Scoped component is keyed by actor, learner, session and item.
  function store(next: DiscoveryWork) {
    return nativeDraftStorage.writeWork(scope, next);
  }
  function edit(patch: Partial<DiscoveryWork>) {
    if (!current.current || current.current.submitted || pending.current)
      return;
    const next = { ...current.current, ...patch, stamp: undefined };
    current.current = next;
    setWork(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void store(next).catch(() => {
        if (active.current)
          setNotice(
            "Your work is open here. This device could not save a copy yet.",
          );
      });
    }, 350);
  }
  React.useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" && current.current && !pending.current) {
        clearTimeout(timer.current);
        void store(current.current).catch(() => {
          if (active.current)
            setNotice("The device could not save these changes.");
        });
      }
    });
    return () => subscription.remove();
  }, [key]);
  async function perform(mode: "answer" | "barrier" | "skip" | "pause") {
    if (!current.current || pending.current) return;
    const answer =
      mode === "skip" || mode === "barrier"
        ? {
            kind: "unavailable" as const,
            reason:
              mode === "skip" ? ("skip" as const) : ("access_barrier" as const),
          }
        : validAnswer(row.activity, current.current);
    if (mode !== "pause" && !answer) return;
    if (current.current.submitted && mode !== "answer") return;
    pending.current = true;
    setBusy(true);
    setNotice("");
    clearTimeout(timer.current);
    try {
      const next = {
        ...current.current,
        stamp: undefined,
        ...(mode === "pause" ? {} : { submitted: true, answer }),
      };
      await store(next);
      if (!active.current) return;
      current.current = next;
      setWork(next);
      const draft =
        mode === "pause" ? portableDraft(row.activity, next) : undefined;
      const state =
        mode === "pause"
          ? await api.pause(
              row.sessionId,
              draft
                ? { activityId: row.activity.id, answer: draft }
                : undefined,
            )
          : await api.answer({
              sessionId: row.sessionId,
              activityId: row.activity.id,
              attemptId: next.attemptId,
              answer: answer!,
            });
      if (state.status === "unavailable") {
        if (state.reason === "permission" || state.reason === "consent") {
          await nativeDraftStorage.removeWork(scope);
          if (active.current) update(state);
          return;
        }
        if (active.current) setNotice(state.message);
        return;
      }
      if (
        mode !== "pause" &&
        (state.status !== "activity" || state.activity.id !== row.activity.id)
      ) {
        await nativeDraftStorage.removeWork(scope);
      }
      if (!active.current) return;
      if (mode === "pause" && state.status === "paused") pauseExit();
      else update(state);
    } catch {
      if (active.current)
        setNotice(
          "We could not confirm the save. Keep this screen open and try again.",
        );
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }
  const { activity } = row;
  const directions =
    "Work on this item, then send your response. You can take a break.";
  const quiet = activity.supports.includes("quietLayout");
  return (
    <Surface
      screenId={"discovery-item-" + activity.interaction.kind}
      section="My discovery"
      title={activity.strand}
    >
      <Body small>
        {activity.domain} · {row.completed} responses saved
      </Body>
      <Card hero>
        <Text
          accessibilityRole="header"
          style={[
            s.h2,
            activity.supports.includes("largeText") && { fontSize: 30 },
          ]}
        >
          {activity.prompt}
        </Text>
        {activity.passage && (
          <Text
            style={[
              s.body,
              activity.supports.includes("largeText") && { fontSize: 24 },
            ]}
          >
            {activity.passage}
          </Text>
        )}
        {activity.supports.includes("readDirections") && (
          <Button label="Hear directions" act={() => speak(directions)} />
        )}
        {activity.supports.includes("readPassage") && (
          <Button
            label="Hear this item"
            act={() =>
              speak(
                [activity.prompt, activity.passage].filter(Boolean).join(". "),
              )
            }
          />
        )}
      </Card>
      <Card>
        <H2>Your work</H2>
        {work ? (
          <ActivityEditor activity={activity} work={work} change={edit} />
        ) : (
          <Body>Opening your work…</Body>
        )}
        {!!notice && <Notice>{notice}</Notice>}
        {!work && !!notice && (
          <Button label="Retry opening work" act={refresh} />
        )}
        <Button
          primary
          label={
            busy
              ? "Saving…"
              : work?.submitted
                ? "Retry this response"
                : "Send my response"
          }
          disabled={busy || !work || !validAnswer(activity, work)}
          act={() => void perform("answer")}
        />
        {work?.submitted && (
          <Body small>
            We’re checking the same response. You can retry safely.
          </Body>
        )}
      </Card>
      {quiet && (
        <Button
          label="Work options"
          expanded={tools}
          act={() => setTools((v) => !v)}
        />
      )}
      {(!quiet || tools) && (
        <View style={s.row}>
          <Button
            label="Save and take a break"
            disabled={!work || busy || work.submitted}
            act={() => void perform("pause")}
          />
          <Button
            label="I can’t use this activity"
            disabled={!work || busy || work.submitted}
            act={() => void perform("barrier")}
          />
          <Button
            label="Skip this item"
            disabled={!work || busy || work.submitted}
            act={() => void perform("skip")}
          />
        </View>
      )}
    </Surface>
  );
}

type PlayerProps = BaselineProps & {
  legacy: React.ReactNode;
  consent: (done: () => void) => React.ReactNode;
};
export function GeneratedPlayer({
  learnerId,
  name,
  audience,
  preparation,
  onOutcome,
  legacy,
  consent,
  initialPhase,
}: PlayerProps) {
  const { role, currentUser, setScreen, navigate } = useApp();
  const openReview = useOpenReview();
  const api = React.useMemo(
    () => nativeDiscoveryClient(learnerId),
    [learnerId],
  );
  const [state, setState] = React.useState<DiscoveryPlayerState | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [justPaused, setJustPaused] = React.useState(false);
  const [consenting, setConsenting] = React.useState(false);
  const [supports, setSupports] = React.useState<DiscoverySupport[]>([]);
  const [theme, setTheme] = React.useState("");
  const [page, setPage] = React.useState<"welcome" | "choices" | "directions">(
    "welcome",
  );
  const [consentOK, setConsentOK] = React.useState(false);
  const serial = React.useRef(0),
    locked = React.useRef(false);
  const commit = React.useCallback(
    (s: DiscoveryPlayerState) => setState(s),
    [],
  );
  const read = React.useCallback(async () => {
    if (locked.current) return;
    const ticket = ++serial.current;
    const next = await api.state();
    if (ticket === serial.current) setState(next);
  }, [api]);
  React.useEffect(() => {
    void read();
    return () => {
      serial.current++;
      stopSpeaking();
    };
  }, [read]);
  React.useEffect(() => {
    if (
      state?.status !== "preparing" &&
      state?.status !== "loading_activity" &&
      state?.status !== "awaiting_review"
    )
      return;
    const id = setInterval(() => {
      if (AppState.currentState === "active") void read();
    }, 6000);
    return () => clearInterval(id);
  }, [state?.status, read]);
  const sessionId = state && "sessionId" in state ? state.sessionId : null;
  const focus = useProtectedSession({
    sessionType: "baseline_assessment",
    learnerId,
    sessionRef: sessionId,
    active:
      state?.status === "activity" ||
      state?.status === "loading_activity" ||
      state?.status === "preparing",
  });
  React.useEffect(() => {
    if (state?.status === "ready" || state?.status === "awaiting_review")
      void focus.complete();
    if (state?.status === "unavailable") void focus.exit();
  }, [state?.status, focus]);
  async function start() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    const ticket = ++serial.current;
    try {
      setJustPaused(false);
      const next = await api.start({
        ...(state?.status === "paused"
          ? {}
          : { supports, ...(theme.trim() ? { theme: theme.trim() } : {}) }),
        ...(preparation
          ? {
              preparationSource: preparation.source,
              preparationCycle: preparation.cycleId,
            }
          : {}),
        ...(role === "teacher" ? { schoolProctor: true } : {}),
      });
      if (ticket === serial.current) setState(next);
    } finally {
      locked.current = false;
      if (ticket === serial.current) setBusy(false);
    }
  }
  const leave = () =>
    onOutcome({
      kind: "savedForLater",
      learnerId,
      sessionId,
      pause: state?.status === "paused" ? "server_paused" : "not_started",
    });
  if (consenting && role === "parent")
    return (
      <>
        {consent(() => {
          setConsentOK(true);
          setConsenting(false);
          void start();
        })}
      </>
    );
  if (state?.status === "alternate" && state.pathway === "team_observations") {
    return (
      <Surface section="My discovery" title="Learning through observation">
        <Card hero>
          <Body>
            Your team can record how you communicate and learn in familiar
            activities. These observations do not assign a grade level.
          </Body>
          {(role === "parent" || role === "teacher") && (
            <Button
              primary
              label="Open the observation workspace"
              act={() =>
                navigate("discovery-preparation", {
                  detail: { kind: "learner", id: learnerId, title: "" },
                  intent: navIntent({
                    screen: "discovery-preparation",
                    role,
                    canonicalPath:
                      "/discovery-preparation/" + encodeURIComponent(learnerId),
                    params: { learnerId },
                    query: preparation ? { source: preparation.source } : {},
                  }),
                })
              }
            />
          )}
          <Button
            label="Return to my workspace"
            act={() => setScreen("home")}
          />
        </Card>
      </Surface>
    );
  }
  if (state?.status === "legacy" || state?.status === "alternate")
    return <>{legacy}</>;
  if (!state)
    return (
      <Surface section="My discovery" title="Opening discovery">
        <Body>Checking your learning workspace…</Body>
      </Surface>
    );
  if (state.status === "unavailable") {
    const issue: Failure = state;
    return (
      <Surface
        section="My discovery"
        title={
          issue.reason === "consent"
            ? "Permission is needed"
            : "Discovery is unavailable"
        }
      >
        <Card>
          <Notice>{issue.message}</Notice>
          {issue.reason === "consent" && role === "parent" && (
            <Button
              primary
              label="Review guardian consent"
              act={() => setConsenting(true)}
            />
          )}
          {issue.retryable && (
            <Button label="Check again" act={() => void read()} />
          )}
          <Button
            label="Return to my workspace"
            act={() => onOutcome({ kind: "unavailable", learnerId })}
          />
        </Card>
      </Surface>
    );
  }
  if (state.status === "activity") {
    if (!currentUser?.userId || !currentUser.tenantId)
      return (
        <Surface section="My discovery" title="Your account needs to reconnect">
          <Button label="Return to my workspace" act={leave} />
        </Surface>
      );
    const scope: DiscoveryWorkScope = {
      tenantId: currentUser.tenantId,
      respondentId: currentUser.userId,
      actorRole: role,
      learnerId,
      sessionId: state.sessionId,
      activityId: state.activity.id,
    };
    return (
      <WorkItem
        key={JSON.stringify(scope)}
        scope={scope}
        row={state}
        api={api}
        update={commit}
        pauseExit={() => {
          setJustPaused(true);
          commit({ status: "paused", sessionId: state.sessionId });
          void focus.exit();
        }}
      />
    );
  }
  if (state.status === "paused")
    return (
      <Surface
        screenId={justPaused ? "DA9" : "DA10"}
        section="My discovery"
        title={justPaused ? "Take a break" : "Your saved place"}
      >
        <Card hero>
          <H2>{justPaused ? "Your place is saved" : "Welcome back"}</H2>
          <Body>
            Your submitted responses are saved. Resume to open your unfinished
            activity.
          </Body>
        </Card>
        <Button
          primary
          label={busy ? "Opening…" : "Resume discovery"}
          disabled={busy}
          act={() => void start()}
        />
        <Button label="Return to my workspace" act={leave} />
      </Surface>
    );
  if (state.status === "not_started") {
    const childName = currentUser?.userId === learnerId ? name : "";
    const band = state.introduction?.band;
    const prefix =
      band === "young"
        ? "Let’s explore"
        : band === "older"
          ? "Find your starting point"
          : "Let’s find your starting point";
    const welcomeTitle =
      prefix +
      (childName ? ", " + childName : "") +
      (band === "young" ? "!" : ".");
    if (page === "welcome")
      return (
        <Surface screenId="DA1" section="My discovery" title={welcomeTitle}>
          <Card hero>
            <Image
              source={require("../../assets/discovery/studio-table.png")}
              resizeMode="cover"
              accessible={false}
              style={{ width: "100%", height: 148, borderRadius: 12 }}
            />
            <Body>
              {band === "young"
                ? "Listen, point, or show an idea. You can stop to rest."
                : band === "older"
                  ? "Try a few different kinds of work so your first lessons start in the right place. You can return across visits."
                  : "Try a few things in your own way. What you show us helps Aivo choose where your lessons begin."}
            </Body>
            <Button primary label="Get ready" act={() => setPage("choices")} />
          </Card>
          <Card>
            <H2>Your visit</H2>
            <Body>1. Get ready 2. Try activities 3. Finish</Body>
            <Body small>You can take your time and return across visits.</Body>
          </Card>
          <Button label="Return to my workspace" act={leave} />
        </Surface>
      );
    if (page === "choices")
      return (
        <Surface
          screenId="DA2"
          section="My discovery"
          title="Make this visit yours"
        >
          <Card>
            <H2>Story setting</H2>
            {state.introduction?.theme && (
              <Body>
                A setting already chosen for you · {state.introduction.theme}
              </Body>
            )}
            {[
              {
                label: "Trains",
                art: require("../../assets/discovery/trains.png"),
              },
              {
                label: "Building blocks",
                art: require("../../assets/discovery/blocks.png"),
              },
              {
                label: "Everyday stories",
                art: require("../../assets/discovery/everyday.png"),
              },
            ].map(({ label, art }) => (
              <View key={label} style={s.row}>
                <Image
                  source={art}
                  resizeMode="contain"
                  accessible={false}
                  style={{ width: 72, height: 50 }}
                />
                <Option
                  radio
                  checked={theme === label}
                  label={label}
                  act={() => setTheme(theme === label ? "" : label)}
                />
              </View>
            ))}
            <Field
              label="Something I like (optional)"
              maxLength={96}
              value={theme}
              onChange={setTheme}
            />
            <Body small>
              Leave this empty to use the settings already selected for you.
            </Body>
          </Card>
          <Card>
            <H2>My learning supports</H2>
            <Body small>
              Your team’s required supports still apply. Aivo checks which
              choices fit each activity.
            </Body>
            {options.map(([key, label]) => (
              <Option
                key={key}
                label={label}
                checked={supports.includes(key)}
                act={() =>
                  setSupports((v) =>
                    v.includes(key) ? v.filter((x) => x !== key) : [...v, key],
                  )
                }
              />
            ))}
          </Card>
          <Button primary label="Continue" act={() => setPage("directions")} />
          <Button label="Back" act={() => setPage("welcome")} />
        </Surface>
      );
    return (
      <Surface
        screenId="DA3"
        section="My discovery"
        title="Here’s how to explore"
      >
        <Card hero>
          <H2>Show your thinking</H2>
          <Body>
            {band === "young"
              ? "You can pick, draw, or say what you think. Send it when you feel ready."
              : "You might choose evidence, move a marker, draw, or write a little. Check your response and send it when you’re ready."}
          </Body>
        </Card>
        <Card>
          <H2>Need a different way?</H2>
          <Body>
            Use the work options if an activity gets in your way. You can save
            your place and take a break.
          </Body>
        </Card>
        <Button
          primary
          label={busy ? "Opening…" : "Start discovery"}
          disabled={busy}
          act={() => {
            if (
              initialPhase === "guardianConsent" &&
              role === "parent" &&
              !consentOK
            )
              setConsenting(true);
            else void start();
          }}
        />
        <Button label="Back to my choices" act={() => setPage("choices")} />
      </Surface>
    );
  }
  if (state.status === "loading_activity")
    return (
      <Surface section="My discovery" title="Checking your next step">
        <Card hero>
          <Body>
            Your response is saved. Aivo is checking which activity comes next.
          </Body>
        </Card>
        <Button label="Check again" act={() => void read()} />
        <Button label="Return to my workspace" act={() => setScreen("home")} />
      </Surface>
    );
  const title =
    state.status === "ready"
      ? "Your learning path is ready"
      : state.status === "preparing"
        ? "Getting your learning path ready"
        : state.status === "needs_evidence"
          ? "Your work is saved"
          : "Your work is ready for review";
  return (
    <Surface
      screenId={
        state.status === "preparing"
          ? "FN1"
          : state.status === "ready"
            ? "FN4"
            : "DA11"
      }
      section="My discovery"
      title={title}
    >
      <Card hero>
        <Body>
          {state.status === "preparing"
            ? "Aivo is putting your responses together. You can leave and come back."
            : state.status === "awaiting_review"
              ? "Your parent or assigned teacher will check the results before you start learning."
              : state.status === "needs_evidence"
                ? "Aivo needs more evidence before it can choose a starting point. Your team can review what you showed."
                : "Your profile has been approved. Your next activity is on Today."}
        </Body>
      </Card>
      {(role === "parent" || role === "teacher") && (
        <Button
          primary
          label="Open discovery results"
          act={() => openReview(learnerId, state.sessionId)}
        />
      )}
      {state.status === "ready" && role === "learner" && (
        <Button primary label="Open Today" act={() => setScreen("home")} />
      )}
      {state.status !== "ready" && (
        <Button label="Check status" act={() => void read()} />
      )}
      <Button
        label={
          audience === "learner" ? "Return to Today" : "Return to my workspace"
        }
        act={() => setScreen("home")}
      />
    </Surface>
  );
}
