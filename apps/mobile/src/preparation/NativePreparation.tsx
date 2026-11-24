import * as React from "react";
import { AppState, BackHandler, View } from "react-native";
import * as Crypto from "expo-crypto";
import * as Speech from "expo-speech";
import {
  createDraftSession,
  createDraftTransport,
  createPrelearnerApi,
  screenInfo,
  PrelearnerError,
  type Source,
  type Task,
} from "@aivo/prelearner";
import {
  usePreparation,
  type PreparationEntry,
} from "@aivo/prelearner/controller";
import { apiUrl, authHeaders } from "@/lib/api/wire/base";
import { useApp } from "@mobile/AppContext";
import { nativeDraftStorage } from "@mobile/lib/prelearner/draftStorage";
import { ensureFreshToken } from "@mobile/auth";
import { Baseline } from "@mobile/screens/Baseline";
import { useTranslations } from "@mobile/i18n";
import { Body, Button, Card, Frame, H2, Heading, s } from "./Parts";
import { Coordinator } from "./Coordinator";
import { Respondent, type Flow } from "./Respondent";
import { matchesRequestedRound } from "./resolvedRound";

async function nativeRequest(
  path: string,
  init: RequestInit,
): Promise<Response> {
  if (!path.startsWith("/api/prelearner/"))
    throw new Error("Invalid assessment resource.");
  const headers = new Headers(init.headers);
  const fresh = await ensureFreshToken();
  if (fresh === "fresh" || fresh === "refreshed")
    for (const [k, v] of Object.entries(authHeaders())) headers.set(k, v);
  else if (fresh === "stale")
    throw new Error("Reconnect to verify your account.");
  return fetch(apiUrl(path), { ...init, headers, credentials: "omit" });
}
const api = createPrelearnerApi(nativeRequest);
const drafts = createDraftTransport(nativeRequest);
async function openDraft(t: Task) {
  const d = createDraftSession(t, nativeDraftStorage, drafts);
  try {
    await d.open();
    return d;
  } catch (e) {
    d.dispose();
    throw e;
  }
}
function Learner({ f, scored }: { f: Flow; scored: () => void }) {
  const t = useTranslations("mobilePreparation");
  const [support, setSupport] = React.useState("");
  if (f.screen === "LW1") {
    const state = f.learner?.status;
    return (
      <Card hero>
        <Heading
          kicker="My discovery"
          title={
            state === "ready"
              ? "Ready when you are."
              : state === "started"
                ? "Your discovery is ready to continue."
                : "Your discovery is getting ready."
          }
          description={
            state === "ready"
              ? "Let’s find out how you like to learn. You can take your time."
              : state === "started"
                ? "You can go back to your starting activity."
                : "You can come back later. There is nothing you need to do right now."
          }
        />
        {state === "ready" || state === "started" ? (
          <Button
            primary
            label={
              state === "started" ? "Continue discovery" : "Start my discovery"
            }
            disabled={f.loading}
            act={() => void f.actions.start()}
          />
        ) : (
          <Button label={t("checkAgain")} act={() => void f.actions.reload()} />
        )}
      </Card>
    );
  }
  const act = f.activity;
  if (!act) return null;
  return (
    <>
      <Heading
        kicker="My discovery"
        title={act.title}
        description="Let’s try one together."
      />
      <Card>
        <Body small>Opening activity</Body>
        <H2>{act.display}</H2>
        <Body>{act.prompt}</Body>
        <View style={s.row}>
          {act.options.map((o) => (
            <Button
              label={o.label}
              key={o.id}
              primary
              disabled={f.loading}
              act={() => void f.actions.answer(o.id)}
            />
          ))}
        </View>
        {f.feedback ? <Body>{f.feedback}</Body> : null}
        {act.supports.map((v) => (
          <Button key={v.id} label={v.label} act={() => setSupport(v.text)} />
        ))}
        <Button
          label={t("learner.readAloud")}
          act={() => {
            setSupport(act.spoken);
            void Speech.stop()
              .then(() =>
                Speech.speak(act.spoken, {
                  onError: () => setSupport(act.spoken),
                }),
              )
              .catch(() => setSupport(act.spoken));
          }}
        />
        {support ? <Body>{support}</Body> : null}
        {f.feedback ? (
          <Button
            primary
            label={t("learner.continueToDiscovery")}
            act={scored}
          />
        ) : null}
      </Card>
      <Button
        label={t("learner.backToMyDiscovery")}
        act={() => void f.actions.home()}
      />
    </>
  );
}

function Journey({
  entry,
  identityKey,
  exit,
  authenticate,
}: {
  entry: PreparationEntry;
  identityKey: string;
  exit: () => void;
  authenticate: (create: boolean) => void;
}) {
  const f = usePreparation({
    api,
    identityKey,
    entry,
    openDraft,
    mutationId: Crypto.randomUUID,
  });
  const { currentUser, registerNavGuard } = useApp();
  const t = useTranslations("mobilePreparation");
  const tActions = useTranslations("common.actions");
  const [scored, setScored] = React.useState(false);
  const [privateScreen, setPrivateScreen] = React.useState(
    AppState.currentState === "background" ||
      AppState.currentState === "inactive",
  );
  const draft = f.draft;
  React.useEffect(
    () =>
      registerNavGuard("preparation-draft", () =>
        draft?.status === "device-error" || draft?.status === "saving-device"
          ? "Your latest edit has not been saved on this device."
          : null,
      ),
    [draft?.status, registerNavGuard],
  );
  React.useEffect(() => {
    let active = true,
      seq = 0;
    const sub = AppState.addEventListener("change", (s) => {
      const generation = ++seq;
      if (s === "active") {
        void f.actions.revalidate().finally(() => {
          if (active && generation === seq) setPrivateScreen(false);
        });
      } else if (s === "background" || s === "inactive") {
        setPrivateScreen(true);
        void Speech.stop();
      }
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void f.actions.revalidate();
    }, 30000);
    return () => {
      active = false;
      sub.remove();
      clearInterval(timer);
      void Speech.stop();
    };
  }, [f.actions]);
  const leave = () => {
    if (f.screen === "R3" || f.screen === "R4") {
      void f.actions.saveExit();
    } else exit();
  };
  React.useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (f.screen === "R3" || f.screen === "R4") {
        void f.actions.saveExit();
        return true;
      }
      if (f.screen === "CO2" || f.screen === "CO3" || f.screen === "CO4") {
        void f.actions.home();
        return true;
      }
      if (entry.kind === "link") {
        exit();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [entry.kind, exit, f.screen, f.actions]);
  async function navigate(action: () => Promise<void>) {
    if (f.screen === "R3" || f.screen === "R4") {
      await f.actions.saveExit();
      if (f.actions.getSnapshot().screen !== "R2") return;
    }
    await action();
  }
  const summary = () => {
    if (f.screen === "R3" || f.screen === "R4") void f.actions.saveExit();
    else if (entry.kind === "coordinator" && !f.task) void f.actions.own();
  };
  const nav =
    f.screen === "EX1" ||
    f.screen === "R0" ||
    f.screen === "R1" ? undefined : entry.kind === "coordinator" && f.board ? (
      <>
        <Button
          label={t("nav.board")}
          selected={["CO1", "CO2", "CO3"].includes(f.screen)}
          act={() => void navigate(f.actions.home)}
        />
        {f.board.collectionAuthorized ? (
          <>
            <Button
              label={t("nav.myAssessment")}
              selected={f.screen.startsWith("R")}
              act={summary}
            />
            <Button
              label={t("nav.discoveryPlan")}
              selected={f.screen === "CO4"}
              act={() =>
                void navigate(async () => {
                  if (f.actions.getSnapshot().task) await f.actions.home();
                  if (f.actions.getSnapshot().board) await f.actions.showPlan();
                })
              }
            />
          </>
        ) : null}
      </>
    ) : entry.kind === "learner" && f.learner ? (
      <Button
        label={t("myDiscovery")}
        selected
        act={() => void f.actions.home()}
      />
    ) : f.task ? (
      <Button label={t("nav.myAssessment")} selected act={summary} />
    ) : undefined;
  if (privateScreen)
    return (
      <View
        style={s.page}
        accessible
        accessibilityLabel={t("access.paused")}
      />
    );
  if (
    scored &&
    f.screen === "LW2" &&
    entry.kind === "learner" &&
    currentUser &&
    f.learner?.status === "started"
  )
    return (
      <Baseline
        learnerId={entry.scope.learnerId}
        name={currentUser.firstName ?? ""}
        audience="learner"
        preparation={{
          source: entry.scope.source,
          cycleId: entry.scope.cycleId,
        }}
        onOutcome={exit}
      />
    );
  return (
    <Frame
      id={f.screen}
      title={screenInfo[f.screen][0]}
      home={leave}
      alert={f.error}
      notice={f.notice}
      busy={f.loading}
      nav={nav}
    >
      {f.screen.startsWith("CO") ? (
        <Coordinator key={f.screen + f.selectedRequestId} f={f} />
      ) : f.screen.startsWith("R") ? (
        <Respondent
          key={f.screen + f.task?.requestId + f.task?.revision}
          f={f}
          exit={exit}
          authenticate={authenticate}
        />
      ) : f.screen.startsWith("LW") ? (
        <Learner key={f.screen} f={f} scored={() => setScored(true)} />
      ) : (
        <Card>
          <Heading kicker="Account access" title={t("access.title")} />
          <Button label={t("access.returnToMyWorkspace")} primary act={exit} />
          <Button label={t("checkAgain")} act={() => void f.actions.reload()} />
        </Card>
      )}
      {f.error && f.screen !== "EX1" ? (
        <Button label={tActions("tryAgain")} act={() => void f.actions.reload()} />
      ) : null}
    </Frame>
  );
}

type SourceRecord = { entry: PreparationEntry; label: string };
function FindRound({
  id,
  sponsor,
  identity,
  viewer,
  tenantId,
  subjectId,
  exit,
}: {
  id: string;
  tenantId: string;
  subjectId: string;
  sponsor?: Source;
  identity: string;
  viewer: "coordinator" | "learner";
  exit: () => void;
}) {
  const t = useTranslations("mobilePreparation");
  const tActions = useTranslations("common.actions");
  const [rounds, setRounds] = React.useState<SourceRecord[]>([]),
    [entry, setEntry] = React.useState<PreparationEntry | null>(null),
    [loading, setLoading] = React.useState(true),
    [unsettled, setUnsettled] = React.useState(false),
    [waiting, setWaiting] = React.useState(false),
    [tryNo, retry] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    setLoading(true);
    setEntry(null);
    setRounds([]);
    const sources: Source[] = sponsor ? [sponsor] : ["family", "district"];
    void Promise.allSettled(
      sources.map((source) => api.findScope(id, source)),
    ).then((rows) => {
      if (!live) return;
      const choices: SourceRecord[] = [];
      let retryable = false,
        missing = false;
      rows.forEach((r, i) => {
        if (r.status === "rejected") {
          if (
            r.reason instanceof PrelearnerError &&
            r.reason.code === "conflict"
          )
            missing = true;
          else if (
            !(
              r.reason instanceof PrelearnerError &&
              r.reason.code === "forbidden"
            )
          )
            retryable = true;
          return;
        }
        const sc = r.value;
        if (
          !matchesRequestedRound(
            sc,
            tenantId,
            id,
            sources[i],
            subjectId,
            viewer,
          )
        ) {
          retryable = true;
          return;
        }
        choices.push({
          entry: { kind: viewer, scope: sc },
          label: sources[i] === "family" ? "Family account" : "School account",
        });
      });
      setRounds(choices);
      setUnsettled(retryable);
      setWaiting(
        !retryable && missing && !choices.length && viewer === "learner",
      );
      if (choices.length === 1 && !retryable) setEntry(choices[0].entry);
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [id, sponsor, viewer, tenantId, subjectId, tryNo]);
  if (entry)
    return (
      <Journey
        key={JSON.stringify(entry)}
        entry={entry}
        identityKey={identity}
        exit={exit}
        authenticate={exit}
      />
    );
  return (
    <Frame
      id={viewer === "learner" ? "LW1" : "CO1"}
      title={t("discoveryPreparation")}
      home={exit}
      busy={loading}
    >
      {!loading ? (
        <Card>
          <H2>
            {rounds.length
              ? "Choose your discovery round"
              : waiting
                ? "Your discovery is getting ready."
                : "Discovery preparation is unavailable"}
          </H2>
          {rounds.length ? (
            rounds.map((r) => (
              <Button
                key={r.label}
                label={r.label}
                act={() => setEntry(r.entry)}
              />
            ))
          ) : (
            <>
              <Body>
                {waiting
                  ? "You can come back later. There is nothing you need to do right now."
                  : "Return to your workspace or try again."}
              </Body>
              <Button
                label={tActions("tryAgain")}
                act={() => retry((n) => n + 1)}
              />
            </>
          )}
          {unsettled && rounds.length > 0 ? (
            <>
              <Body>
                Another discovery round could not be checked. You can retry or
                choose the available round.
              </Body>
              <Button
                label={t("access.checkOtherAccount")}
                act={() => retry((n) => n + 1)}
              />
            </>
          ) : null}
        </Card>
      ) : null}
    </Frame>
  );
}
export function NativePreparation({
  token,
  close,
  authenticate,
}: {
  token?: string;
  close?: () => void;
  authenticate?: (create: boolean) => void;
}) {
  const { currentUser, role, detail, intent, setScreen } = useApp();
  const t = useTranslations("mobilePreparation");
  const exit = close ?? (() => setScreen("home"));
  const identity = JSON.stringify([
    currentUser?.tenantId,
    currentUser?.userId,
    role,
  ]);
  if (token)
    return (
      <Journey
        key={identity + token}
        entry={{ kind: "link", token }}
        identityKey={identity}
        exit={exit}
        authenticate={authenticate ?? exit}
      />
    );
  const id =
    intent?.params.learnerId ??
    detail?.id ??
    (role === "learner" ? currentUser?.userId : null);
  const requested = intent?.query.source;
  if (
    !currentUser?.tenantId ||
    !id ||
    (role === "learner" && id !== currentUser.userId) ||
    (role === "parent" && requested === "district") ||
    (role === "teacher" && requested === "family") ||
    !["parent", "teacher", "learner"].includes(role)
  )
    return (
      <Frame id="EX1" title={t("access.title")} home={exit}>
        <Heading kicker="Account access" title={t("access.chooseLearner")} />
        <Button label={t("returnToWorkspace")} act={exit} />
      </Frame>
    );
  const source =
    role === "teacher"
      ? "district"
      : role === "parent"
        ? "family"
        : requested === "family" || requested === "district"
          ? requested
          : undefined;
  return (
    <FindRound
      key={identity + id + source}
      id={id}
      identity={identity}
      tenantId={currentUser.tenantId}
      subjectId={currentUser.userId}
      sponsor={source}
      viewer={role === "learner" ? "learner" : "coordinator"}
      exit={exit}
    />
  );
}
