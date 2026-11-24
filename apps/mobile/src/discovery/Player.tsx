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
import { useTranslations } from "@mobile/i18n";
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
/** Support id → its label key in the mobileDiscovery overlay namespace. */
const options: [DiscoverySupport, string][] = [
  ["readDirections", "supports.readDirections"],
  ["readPassage", "supports.readPassage"],
  ["largeText", "supports.largeText"],
  ["quietLayout", "supports.quietLayout"],
  ["breaks", "supports.breaks"],
  ["untimed", "supports.untimed"],
  ["aac", "supports.aac"],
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
  const t = useTranslations("mobileDiscovery");
  const tp = useTranslations("mobilePreparation");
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
        if (valid) setNotice(t("player.savedWorkCouldNotOpen"));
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
        if (active.current) setNotice(t("player.copyNotSavedYet"));
      });
    }, 350);
  }
  React.useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" && current.current && !pending.current) {
        clearTimeout(timer.current);
        void store(current.current).catch(() => {
          if (active.current) setNotice(t("player.changesNotSaved"));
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
      if (active.current) setNotice(t("player.saveNotConfirmed"));
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }
  const { activity } = row;
  const directions = t("player.itemDirections");
  const quiet = activity.supports.includes("quietLayout");
  return (
    <Surface
      screenId={"discovery-item-" + activity.interaction.kind}
      section={tp("myDiscovery")}
      title={activity.strand}
    >
      <Body small>
        {t("player.responsesSaved", { domain: activity.domain, count: row.completed })}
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
          <Button label={t("player.hearDirections")} act={() => speak(directions)} />
        )}
        {activity.supports.includes("readPassage") && (
          <Button
            label={t("player.hearThisItem")}
            act={() =>
              speak(
                [activity.prompt, activity.passage].filter(Boolean).join(". "),
              )
            }
          />
        )}
      </Card>
      <Card>
        <H2>{t("player.yourWork")}</H2>
        {work ? (
          <ActivityEditor activity={activity} work={work} change={edit} />
        ) : (
          <Body>{t("player.openingYourWork")}</Body>
        )}
        {!!notice && <Notice>{notice}</Notice>}
        {!work && !!notice && (
          <Button label={t("player.retryOpeningWork")} act={refresh} />
        )}
        <Button
          primary
          label={
            busy
              ? t("player.saving")
              : work?.submitted
                ? t("player.retryThisResponse")
                : t("player.sendMyResponse")
          }
          disabled={busy || !work || !validAnswer(activity, work)}
          act={() => void perform("answer")}
        />
        {work?.submitted && (
          <Body small>{t("player.checkingSameResponse")}</Body>
        )}
      </Card>
      {quiet && (
        <Button
          label={t("player.workOptions")}
          expanded={tools}
          act={() => setTools((v) => !v)}
        />
      )}
      {(!quiet || tools) && (
        <View style={s.row}>
          <Button
            label={t("player.saveAndBreak")}
            disabled={!work || busy || work.submitted}
            act={() => void perform("pause")}
          />
          <Button
            label={t("player.cannotUseActivity")}
            disabled={!work || busy || work.submitted}
            act={() => void perform("barrier")}
          />
          <Button
            label={t("player.skipThisItem")}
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
  const t = useTranslations("mobileDiscovery");
  const tp = useTranslations("mobilePreparation");
  const openReview = useOpenReview();
  const tClient = useTranslations("mobileDiscovery.client");
  // The client's identity must follow only the learner: a host could hand the
  // tree an unmemoized translator, and a client rebuilt per render would
  // re-run the read effect forever. The ref always resolves current copy.
  const tClientRef = React.useRef(tClient);
  tClientRef.current = tClient;
  const api = React.useMemo(
    () =>
      nativeDiscoveryClient(learnerId, (key, values) =>
        tClientRef.current(key, values),
      ),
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
      <Surface section={tp("myDiscovery")} title={t("player.observationTitle")}>
        <Card hero>
          <Body>{t("player.observationBody")}</Body>
          {(role === "parent" || role === "teacher") && (
            <Button
              primary
              label={t("player.openObservationWorkspace")}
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
            label={tp("access.returnToMyWorkspace")}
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
      <Surface section={tp("myDiscovery")} title={t("player.openingDiscovery")}>
        <Body>{t("player.checkingWorkspace")}</Body>
      </Surface>
    );
  if (state.status === "unavailable") {
    const issue: Failure = state;
    return (
      <Surface
        section={tp("myDiscovery")}
        title={
          issue.reason === "consent"
            ? t("player.permissionNeeded")
            : t("player.discoveryUnavailable")
        }
      >
        <Card>
          <Notice>{issue.message}</Notice>
          {issue.reason === "consent" && role === "parent" && (
            <Button
              primary
              label={t("player.reviewGuardianConsent")}
              act={() => setConsenting(true)}
            />
          )}
          {issue.retryable && (
            <Button label={tp("checkAgain")} act={() => void read()} />
          )}
          <Button
            label={tp("access.returnToMyWorkspace")}
            act={() => onOutcome({ kind: "unavailable", learnerId })}
          />
        </Card>
      </Surface>
    );
  }
  if (state.status === "activity") {
    if (!currentUser?.userId || !currentUser.tenantId)
      return (
        <Surface section={tp("myDiscovery")} title={t("player.accountReconnect")}>
          <Button label={tp("access.returnToMyWorkspace")} act={leave} />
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
        section={tp("myDiscovery")}
        title={justPaused ? t("player.takeABreak") : t("player.yourSavedPlace")}
      >
        <Card hero>
          <H2>{justPaused ? t("player.placeSaved") : t("player.welcomeBack")}</H2>
          <Body>{t("player.resumeBody")}</Body>
        </Card>
        <Button
          primary
          label={busy ? t("player.opening") : t("player.resumeDiscovery")}
          disabled={busy}
          act={() => void start()}
        />
        <Button label={tp("access.returnToMyWorkspace")} act={leave} />
      </Surface>
    );
  if (state.status === "not_started") {
    const childName = currentUser?.userId === learnerId ? name : "";
    const band = state.introduction?.band;
    const welcomeTitle = childName
      ? t(
          band === "young"
            ? "player.welcomeYoungNamed"
            : band === "older"
              ? "player.welcomeOlderNamed"
              : "player.welcomeNamed",
          { name: childName },
        )
      : t(
          band === "young"
            ? "player.welcomeYoung"
            : band === "older"
              ? "player.welcomeOlder"
              : "player.welcome",
        );
    if (page === "welcome")
      return (
        <Surface screenId="DA1" section={tp("myDiscovery")} title={welcomeTitle}>
          <Card hero>
            <Image
              source={require("../../assets/discovery/studio-table.png")}
              resizeMode="cover"
              accessible={false}
              style={{ width: "100%", height: 148, borderRadius: 12 }}
            />
            <Body>
              {band === "young"
                ? t("player.introYoung")
                : band === "older"
                  ? t("player.introOlder")
                  : t("player.intro")}
            </Body>
            <Button primary label={t("player.getReady")} act={() => setPage("choices")} />
          </Card>
          <Card>
            <H2>{t("player.yourVisit")}</H2>
            <Body>{t("player.visitSteps")}</Body>
            <Body small>{t("player.takeYourTime")}</Body>
          </Card>
          <Button label={tp("access.returnToMyWorkspace")} act={leave} />
        </Surface>
      );
    if (page === "choices")
      return (
        <Surface
          screenId="DA2"
          section={tp("myDiscovery")}
          title={t("player.makeVisitYours")}
        >
          <Card>
            <H2>{t("player.storySetting")}</H2>
            {state.introduction?.theme && (
              <Body>
                {t("player.settingChosen", { theme: state.introduction.theme })}
              </Body>
            )}
            {[
              {
                label: t("player.themeTrains"),
                art: require("../../assets/discovery/trains.png"),
              },
              {
                label: t("player.themeBlocks"),
                art: require("../../assets/discovery/blocks.png"),
              },
              {
                label: t("player.themeEveryday"),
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
              label={t("player.somethingILike")}
              maxLength={96}
              value={theme}
              onChange={setTheme}
            />
            <Body small>{t("player.leaveEmpty")}</Body>
          </Card>
          <Card>
            <H2>{t("player.myLearningSupports")}</H2>
            <Body small>{t("player.requiredSupportsApply")}</Body>
            {options.map(([key, label]) => (
              <Option
                key={key}
                label={t(label)}
                checked={supports.includes(key)}
                act={() =>
                  setSupports((v) =>
                    v.includes(key) ? v.filter((x) => x !== key) : [...v, key],
                  )
                }
              />
            ))}
          </Card>
          <Button primary label={t("player.continue")} act={() => setPage("directions")} />
          <Button label={t("player.back")} act={() => setPage("welcome")} />
        </Surface>
      );
    return (
      <Surface
        screenId="DA3"
        section={tp("myDiscovery")}
        title={t("player.howToExplore")}
      >
        <Card hero>
          <H2>{t("player.showYourThinking")}</H2>
          <Body>
            {band === "young" ? t("player.thinkingYoung") : t("player.thinking")}
          </Body>
        </Card>
        <Card>
          <H2>{t("player.needDifferentWay")}</H2>
          <Body>{t("player.workOptionsHint")}</Body>
        </Card>
        <Button
          primary
          label={busy ? t("player.opening") : t("player.startDiscovery")}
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
        <Button label={t("player.backToChoices")} act={() => setPage("choices")} />
      </Surface>
    );
  }
  if (state.status === "loading_activity")
    return (
      <Surface section={tp("myDiscovery")} title={t("player.checkingNextStep")}>
        <Card hero>
          <Body>{t("player.responseSavedNext")}</Body>
        </Card>
        <Button label={tp("checkAgain")} act={() => void read()} />
        <Button label={tp("access.returnToMyWorkspace")} act={() => setScreen("home")} />
      </Surface>
    );
  const pathIsReady = state.status === "ready";
  const title =
    state.status === "ready"
      ? t("player.pathReady")
      : state.status === "preparing"
        ? t("player.pathPreparing")
        : state.status === "needs_evidence"
          ? t("player.workSaved")
          : t("player.workReadyForReview");
  return (
    <Surface
      screenId={
        state.status === "preparing"
          ? "FN1"
          : state.status === "ready"
            ? "FN4"
            : "DA11"
      }
      section={tp("myDiscovery")}
      title={title}
    >
      <Card hero>
        <Body>
          {state.status === "preparing"
            ? t("player.preparingBody")
            : state.status === "awaiting_review"
              ? t("player.awaitingReviewBody")
              : state.status === "needs_evidence"
                ? t("player.needsEvidenceBody")
                : t("player.approvedBody")}
        </Body>
      </Card>
      {(role === "parent" || role === "teacher") && (
        <Button
          primary
          label={t("player.openDiscoveryResults")}
          act={() => openReview(learnerId, state.sessionId)}
        />
      )}
      {pathIsReady && role === "learner" && (
        <Button primary label={t("player.openToday")} act={() => setScreen("home")} />
      )}
      {!pathIsReady && (
        <Button label={t("player.checkStatus")} act={() => void read()} />
      )}
      <Button
        label={
          audience === "learner"
            ? t("player.returnToToday")
            : tp("access.returnToMyWorkspace")
        }
        act={() => setScreen("home")}
      />
    </Surface>
  );
}
