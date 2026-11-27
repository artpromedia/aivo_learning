import * as React from "react";
import { AppState, Share, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { Baseline } from "@mobile/screens/Baseline";
import {
  Body,
  Button,
  Card,
  H2,
  Field,
  Option,
} from "@mobile/preparation/Parts";
import { useApp } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { navIntent } from "@mobile/routeParity";
import type {
  DiscoveryReviewState,
  DiscoveryReviewContext,
  DiscoverySupport,
} from "@aivo/aivo-intelligence-contracts";
import { nativeDiscoveryClient } from "./client";
import { Notice, Surface } from "./Surface";
import { reportMatches, reportText, resultStatus } from "./report";

export function useOpenReview() {
  const { navigate, role } = useApp();
  return React.useCallback(
    (learnerId: string, sessionId?: string) => {
      if (role !== "parent" && role !== "teacher") return;
      const screen = "discovery-review";
      navigate(screen, {
        detail: { kind: "learner", id: learnerId, title: "" },
        intent: navIntent({
          role,
          screen,
          canonicalPath: "/profile-review/" + encodeURIComponent(learnerId),
          params: { learnerId },
          query: sessionId ? { sessionId } : {},
        }),
      });
    },
    [navigate, role],
  );
}
export function DiscoveryReviewEntry({ learnerId }: { learnerId: string }) {
  const { role } = useApp(),
    open = useOpenReview();
  const t = useTranslations("mobileDiscovery.review");
  if (!learnerId || (role !== "parent" && role !== "teacher")) return null;
  return (
    <Button
      label={t("viewResults")}
      act={() => open(learnerId)}
    />
  );
}

/** Support id → its label key in the mobileDiscovery.review overlay group. */
const supportLabels: Record<DiscoverySupport, string> = {
  readDirections: "supportReadDirections",
  readPassage: "supportReadPassage",
  largeText: "supportLargeText",
  quietLayout: "supportQuietLayout",
  breaks: "supportBreaks",
  untimed: "supportUntimed",
  aac: "supportAac",
};
type Edits = { theme?: string; supports?: DiscoverySupport[] };
function ReportedCorrection({
  context,
  busy,
  save,
}: {
  context: DiscoveryReviewContext;
  busy: boolean;
  save: (patch: Edits) => void;
}) {
  const t = useTranslations("mobileDiscovery.review");
  const [open, setOpen] = React.useState(false);
  const [theme, setTheme] = React.useState(context.editable.theme ?? "");
  const [supports, setSupports] = React.useState(context.editable.supports);
  const patch: Edits = {};
  if (theme.trim() && theme.trim() !== (context.editable.theme ?? ""))
    patch.theme = theme.trim();
  if (
    supports.length !== context.editable.supports.length ||
    supports.some((v) => !context.editable.supports.includes(v))
  )
    patch.supports = supports;
  return (
    <Card>
      <Button
        label={t("correctReported")}
        disabled={busy}
        expanded={open}
        act={() => setOpen((v) => !v)}
      />
      {open && (
        <>
          <Body>{t("correctionBody")}</Body>
          <Field
            label={t("reportedInterest")}
            maxLength={96}
            value={theme}
            onChange={setTheme}
          />
          {(Object.keys(supportLabels) as DiscoverySupport[]).map((k) => (
            <Option
              key={k}
              label={t(supportLabels[k])}
              checked={supports.includes(k)}
              act={() =>
                setSupports((s) =>
                  s.includes(k) ? s.filter((v) => v !== k) : [...s, k],
                )
              }
            />
          ))}
          <Button
            primary
            label={t("saveCorrection")}
            disabled={busy || !Object.keys(patch).length}
            act={() => save(patch)}
          />
        </>
      )}
    </Card>
  );
}

export function NativeDiscoveryReview({
  legacy,
}: {
  legacy?: React.ReactNode;
}) {
  const { role, intent, detail, currentUser } = useApp();
  const t = useTranslations("mobileDiscovery.review");
  const learnerId =
    intent?.learnerContext ||
    intent?.params.learnerId ||
    (detail?.kind === "learner" ? detail.id : "");
  if (
    (role !== "parent" && role !== "teacher") ||
    !currentUser?.userId ||
    !learnerId
  ) {
    return (
      <Surface section={t("sectionResults")} title={t("selectAuthorized")}>
        <Body>{t("openFromRoster")}</Body>
      </Surface>
    );
  }
  return (
    <Reader
      key={JSON.stringify([
        currentUser.tenantId,
        currentUser.userId,
        role,
        learnerId,
        intent?.query.sessionId,
        intent?.query.reportId,
      ])}
      learnerId={learnerId}
      sessionId={intent?.query.sessionId}
      reportId={intent?.query.reportId}
      legacy={legacy}
    />
  );
}
function Reader({
  learnerId,
  sessionId,
  reportId,
  legacy,
}: {
  learnerId: string;
  sessionId?: string;
  reportId?: string;
  legacy?: React.ReactNode;
}) {
  const tClient = useTranslations("mobileDiscovery.client");
  // Same stability rule as the player: the client follows only the learner.
  const tClientRef = React.useRef(tClient);
  tClientRef.current = tClient;
  const api = React.useMemo(
    () =>
      nativeDiscoveryClient(learnerId, (key, values) =>
        tClientRef.current(key, values),
      ),
    [learnerId],
  );
  const [state, setState] = React.useState<DiscoveryReviewState | null>(null);
  const [notice, setNotice] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [repeat, setRepeat] = React.useState(false);
  const [run, setRun] = React.useState(false);
  const { role, setScreen, navigate } = useApp();
  const t = useTranslations("mobileDiscovery.review");
  const live = React.useRef(false),
    seq = React.useRef(0),
    locked = React.useRef(false);
  function verify(next: DiscoveryReviewState): DiscoveryReviewState {
    if (
      "report" in next &&
      next.report &&
      (!reportMatches(next.report, learnerId, sessionId) ||
        (reportId && next.report.id !== reportId))
    ) {
      return {
        status: "unavailable",
        reason: "conflict",
        retryable: true,
        message: t("reportChanged"),
      };
    }
    return next;
  }
  const load = React.useCallback(async () => {
    if (locked.current) return;
    const ticket = ++seq.current;
    const next = await api.report(sessionId, reportId);
    if (live.current && ticket === seq.current) {
      setState(verify(next));
      setConfirm(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` resolves copy only; a per-render translator identity must not re-trigger loads
  }, [api, sessionId, learnerId, reportId]);
  React.useEffect(() => {
    live.current = true;
    void load();
    const listen = AppState.addEventListener("change", (s) => {
      if (s === "active") void load();
      else {
        ++seq.current;
        setState(null);
        setNotice("");
        setConfirm(false);
      }
    });
    return () => {
      live.current = false;
      seq.current++;
      listen.remove();
    };
  }, [load]);
  React.useEffect(() => {
    if (state?.status !== "preparing") return;
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void load();
    }, 6000);
    return () => clearInterval(interval);
  }, [load, state?.status]);
  async function act(
    action: "approve" | "share" | "print" | "repeat" | "correct",
    patch?: Edits,
  ) {
    if (locked.current || !state || !("report" in state) || !state.report)
      return;
    const original = state.report;
    if (
      (reportId || state.status === "archived") &&
      action !== "share" &&
      action !== "print"
    )
      return;
    locked.current = true;
    setBusy(true);
    setNotice("");
    ++seq.current;
    try {
      if (action === "approve" && state.status === "awaiting_review") {
        const r = verify(
          await api.approve({
            reportId: original.id,
            sessionId: original.sessionId,
            profileVersion: state.report.profileVersion,
          }),
        );
        if (!live.current || AppState.currentState === "background") return;
        setState(r);
        setConfirm(false);
        if (r.status === "ready") setNotice(t("approvalRecorded"));
      } else if (action === "correct") {
        if (
          !patch ||
          !("context" in state) ||
          !state.context?.canCorrect ||
          original.profileVersion === null
        )
          return;
        const r = verify(
          await api.correct(
            {
              reportId: original.id,
              sessionId: original.sessionId,
              profileVersion: original.profileVersion,
            },
            patch,
          ),
        );
        if (!live.current) return;
        setConfirm(false);
        setState(r);
        if (r.status === "awaiting_review") setNotice(t("correctionSaved"));
      } else if (action === "repeat") {
        if (state.status !== "ready" && state.status !== "needs_evidence")
          return;
        const next = await api.start({
          repeatSessionId: original.sessionId,
          ...(role === "teacher" ? { schoolProctor: true } : {}),
        });
        if (!live.current) return;
        if (next.status === "unavailable") {
          setNotice(next.message);
          setRepeat(false);
          return;
        }
        setRun(true);
        setRepeat(false);
      } else if (action === "share" || action === "print") {
        // Recheck authorization, report identity and version immediately before opening the OS sheet.
        const r = verify(await api.report(original.sessionId, reportId));
        if (!live.current || AppState.currentState === "background") return;
        setState(r);
        if (
          !("report" in r) ||
          !r.report ||
          r.report.id !== original.id ||
          r.report.profileVersion !== original.profileVersion
        ) {
          setNotice(t("reopenBeforeSharing"));
          return;
        }
        if (action === "share")
          await Share.share({
            title: t("shareTitle"),
            message: reportText(t, r.report, r.context),
          });
        else {
          const origin = new URL(
            process.env.EXPO_PUBLIC_WEB_ORIGIN ||
              "https://app.aivolearning.com",
          );
          if (
            origin.protocol !== "https:" ||
            origin.username ||
            origin.password ||
            origin.pathname !== "/" ||
            origin.hash ||
            origin.search
          )
            throw new Error("Invalid report origin");
          const url = new URL(
            "/profile-review/" + encodeURIComponent(learnerId),
            origin,
          );
          url.searchParams.set("sessionId", original.sessionId);
          url.searchParams.set("reportId", original.id);
          await WebBrowser.openBrowserAsync(url.href);
        }
      }
    } catch {
      if (live.current) setNotice(t("couldNotFinish"));
    } finally {
      locked.current = false;
      if (live.current) {
        setBusy(false);
        if (
          (action === "share" || action === "print") &&
          AppState.currentState === "active"
        )
          void load();
      }
    }
  }
  if (run)
    return (
      <Baseline
        learnerId={learnerId}
        name=""
        audience="learner"
        onOutcome={() => setScreen("home")}
      />
    );
  if (state?.status === "not_started" && !reportId && legacy)
    return <>{legacy}</>;
  const report = state && "report" in state ? state.report : null;
  if (!report || !state)
    return (
      <Surface section={t("sectionProfile")} title={t("resultsTitle")}>
        <Card>
          {!state ? (
            <Body>{t("openingResults")}</Body>
          ) : state.status === "unavailable" ? (
            <Notice>{state.message}</Notice>
          ) : (
            <Body>
              {state.status === "preparing"
                ? t("buildingReport")
                : state.status === "needs_evidence"
                  ? t("needsMoreEvidence")
                  : t("noCompletedResults")}
            </Body>
          )}
          <Button label={t("refreshResults")} act={() => void load()} />
        </Card>
      </Surface>
    );
  const context = "context" in state ? state.context : undefined;
  const frozen = Boolean(reportId) || state.status === "archived";
  return (
    <Surface
      screenId="FN3"
      section={t("sectionProfile")}
      title={t("learnerResults", { name: report.learnerName })}
    >
      <Card hero>
        <H2>
          {frozen
            ? t("archivedReport")
            : state.status === "ready"
              ? t("approvedProfile")
              : state.status === "awaiting_review"
                ? t("reviewBeforeLearning")
                : t("evidenceSoFar")}
        </H2>
        <Body>
          {t("enrolledGrade", {
            grade: report.enrolledGrade,
            date: new Date(report.completedAt).toLocaleDateString(),
          })}
        </Body>
        <Body>
          {report.profileVersion === null
            ? t("moreObservationsNeeded")
            : t("profileVersionBody", { version: report.profileVersion })}
        </Body>
      </Card>
      {report.rows.map((row) => (
        <Card key={row.key}>
          <Body small>{row.domain}</Body>
          <H2>{row.strand}</H2>
          <Body>
            {t(resultStatus[row.status])} · {row.result}
          </Body>
          <Body>{t("evidenceRow", { value: row.evidence })}</Body>
          <Body>{t("confidenceRow", { value: row.confidence })}</Body>
          <Body>{t("nextStepRow", { value: row.nextStep })}</Body>
          {row.measurement && (
            <Body small>
              {t("measurementScale", {
                key: row.measurement.scaleKey,
                version: row.measurement.scaleVersion,
              })}
            </Body>
          )}
          {!!row.sourceRefs.length && (
            <Body small>{t("sourcesRow", { value: row.sourceRefs.join(", ") })}</Body>
          )}
        </Card>
      ))}
      {context && context.fields.length > 0 && (
        <Card>
          <H2>{t("whereFrom")}</H2>
          {context.fields.map((f, i) => (
            <View key={i}>
              <Body>
                {f.field} · {f.value}
              </Body>
              <Body small>{t("sourceRow", { value: f.source })}</Body>
            </View>
          ))}
        </Card>
      )}
      {context && context.conflicts.length > 0 && (
        <Card>
          <H2>{t("differentReports")}</H2>
          {context.conflicts.map((f, i) => (
            <View key={i}>
              <H2>{f.field}</H2>
              {f.values.map((pair, j) => (
                <Body key={j}>
                  {pair.source} · {pair.value}
                </Body>
              ))}
            </View>
          ))}
        </Card>
      )}
      {!frozen && context?.canCorrect && report.profileVersion !== null && (
        <ReportedCorrection
          key={report.id + "/" + report.profileVersion}
          context={context}
          busy={busy}
          save={(patch) => void act("correct", patch)}
        />
      )}
      {!!report.supports.length && (
        <Card>
          <H2>{t("learningSupports")}</H2>
          {report.supports.map((v, i) => (
            <Body key={i}>{v}</Body>
          ))}
        </Card>
      )}
      <Card>
        <Button
          label={t("printResults")}
          disabled={busy}
          act={() => void act("print")}
        />
        <Body small>{t("printHint")}</Body>
        <Button
          label={t("shareResults")}
          disabled={busy}
          act={() => void act("share")}
        />
        {!frozen &&
          state.status === "awaiting_review" &&
          (confirm ? (
            <View style={{ gap: 8 }}>
              <Body>
                {t("approvePrompt", { version: report.profileVersion ?? "" })}
              </Body>
              <Button
                primary
                label={busy ? t("savingApproval") : t("confirmApproval")}
                disabled={busy}
                act={() => void act("approve")}
              />
              <Button
                label={t("keepReviewing")}
                disabled={busy}
                act={() => setConfirm(false)}
              />
            </View>
          ) : (
            <Button
              primary
              label={t("approveProfile")}
              disabled={busy}
              act={() => setConfirm(true)}
            />
          ))}
        {!frozen &&
          (state.status === "ready" || state.status === "needs_evidence") &&
          (repeat ? (
            <View style={{ gap: 8 }}>
              <Body>{t("repeatPrompt")}</Body>
              <Button
                label={t("confirmNewAssessment")}
                disabled={busy}
                act={() => void act("repeat")}
              />
              <Button
                label={t("cancel")}
                disabled={busy}
                act={() => setRepeat(false)}
              />
            </View>
          ) : (
            <Button
              label={t("startNewAssessment")}
              disabled={busy}
              act={() => setRepeat(true)}
            />
          ))}
        {state.status === "ready" && !frozen && role === "parent" && (
          <Button
            label={t("watchBrainBuild", { name: report.learnerName })}
            disabled={busy}
            act={() =>
              navigate("brain-clone-watch", {
                detail: { kind: "learner", id: learnerId, title: report.learnerName },
              })
            }
          />
        )}
        <Button
          label={t("refreshResults")}
          disabled={busy}
          act={() => void load()}
        />
        {!!notice && <Notice>{notice}</Notice>}
      </Card>
    </Surface>
  );
}
