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
  if (!learnerId || (role !== "parent" && role !== "teacher")) return null;
  return (
    <Button
      label="View discovery assessment results"
      act={() => open(learnerId)}
    />
  );
}

const supportLabels: Record<DiscoverySupport, string> = {
  readDirections: "Read directions aloud",
  readPassage: "Read passages when permitted",
  largeText: "Larger text",
  quietLayout: "Quiet layout",
  breaks: "Breaks",
  untimed: "Extra time",
  aac: "Communication device",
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
        label="Correct my reported information"
        disabled={busy}
        expanded={open}
        act={() => setOpen((v) => !v)}
      />
      {open && (
        <>
          <Body>
            Change your reported preferences here. Aivo preserves the learner’s
            measured results and prepares a new version for review.
          </Body>
          <Field
            label="My reported interest or setting"
            maxLength={96}
            value={theme}
            onChange={setTheme}
          />
          {(Object.keys(supportLabels) as DiscoverySupport[]).map((k) => (
            <Option
              key={k}
              label={supportLabels[k]}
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
            label="Save my correction"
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
      <Surface section="Discovery results" title="Select an authorized learner">
        <Body>Open the learner from your family or class roster.</Body>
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
  const api = React.useMemo(
    () => nativeDiscoveryClient(learnerId),
    [learnerId],
  );
  const [state, setState] = React.useState<DiscoveryReviewState | null>(null);
  const [notice, setNotice] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const [repeat, setRepeat] = React.useState(false);
  const [run, setRun] = React.useState(false);
  const { role, setScreen } = useApp();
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
        message: "This report changed. Reopen the learner’s current results.",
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
        if (r.status === "ready")
          setNotice("Approval recorded for this profile version.");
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
        if (r.status === "awaiting_review")
          setNotice(
            "Your correction is saved. Review the new profile version before approving it.",
          );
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
          setNotice("Reopen the current results before sharing.");
          return;
        }
        if (action === "share")
          await Share.share({
            title: "Aivo discovery results",
            message: reportText(r.report, r.context),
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
      if (live.current)
        setNotice(
          "We could not finish. Open the current report and try again.",
        );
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
      <Surface section="Learning profile" title="Discovery results">
        <Card>
          {!state ? (
            <Body>Opening the learner’s results…</Body>
          ) : state.status === "unavailable" ? (
            <Notice>{state.message}</Notice>
          ) : (
            <Body>
              {state.status === "preparing"
                ? "Aivo is building the profile and assessment report. You can come back here."
                : state.status === "needs_evidence"
                  ? "This assessment needs more evidence. There is no profile available for approval."
                  : "There are no completed discovery results to review yet."}
            </Body>
          )}
          <Button label="Refresh results" act={() => void load()} />
        </Card>
      </Surface>
    );
  const context = "context" in state ? state.context : undefined;
  const frozen = Boolean(reportId) || state.status === "archived";
  return (
    <Surface
      screenId="FN3"
      section="Learning profile"
      title={report.learnerName + "’s discovery results"}
    >
      <Card hero>
        <H2>
          {frozen
            ? "Archived assessment report"
            : state.status === "ready"
              ? "Approved learning profile"
              : state.status === "awaiting_review"
                ? "Review before learning begins"
                : "Evidence so far"}
        </H2>
        <Body>
          Enrolled grade {report.enrolledGrade} ·{" "}
          {new Date(report.completedAt).toLocaleDateString()}
        </Body>
        <Body>
          {report.profileVersion === null
            ? "More observations are needed before a learning profile can be approved."
            : "Profile version " +
              report.profileVersion +
              ". Levels are reported by skill; each row shows the evidence behind it."}
        </Body>
      </Card>
      {report.rows.map((row) => (
        <Card key={row.key}>
          <Body small>{row.domain}</Body>
          <H2>{row.strand}</H2>
          <Body>
            {resultStatus[row.status]} · {row.result}
          </Body>
          <Body>Evidence · {row.evidence}</Body>
          <Body>Confidence · {row.confidence}</Body>
          <Body>Next step · {row.nextStep}</Body>
          {row.measurement && (
            <Body small>
              Measurement scale · {row.measurement.scaleKey}, version{" "}
              {row.measurement.scaleVersion}
            </Body>
          )}
          {!!row.sourceRefs.length && (
            <Body small>Sources · {row.sourceRefs.join(", ")}</Body>
          )}
        </Card>
      ))}
      {context && context.fields.length > 0 && (
        <Card>
          <H2>Where the profile information came from</H2>
          {context.fields.map((f, i) => (
            <View key={i}>
              <Body>
                {f.field} · {f.value}
              </Body>
              <Body small>Source · {f.source}</Body>
            </View>
          ))}
        </Card>
      )}
      {context && context.conflicts.length > 0 && (
        <Card>
          <H2>Different reports</H2>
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
          <H2>Learning supports</H2>
          {report.supports.map((v, i) => (
            <Body key={i}>{v}</Body>
          ))}
        </Card>
      )}
      <Card>
        <Button
          label="Print results in browser"
          disabled={busy}
          act={() => void act("print")}
        />
        <Body small>
          The browser opens this learner’s report. Sign in if asked, then choose
          Print results.
        </Body>
        <Button
          label="Share full results"
          disabled={busy}
          act={() => void act("share")}
        />
        {!frozen &&
          state.status === "awaiting_review" &&
          (confirm ? (
            <View style={{ gap: 8 }}>
              <Body>
                Approve version {report.profileVersion} so this learner can
                begin personalized lessons?
              </Body>
              <Button
                primary
                label={busy ? "Saving approval…" : "Confirm approval"}
                disabled={busy}
                act={() => void act("approve")}
              />
              <Button
                label="Keep reviewing"
                disabled={busy}
                act={() => setConfirm(false)}
              />
            </View>
          ) : (
            <Button
              primary
              label="Approve this learning profile"
              disabled={busy}
              act={() => setConfirm(true)}
            />
          ))}
        {!frozen &&
          (state.status === "ready" || state.status === "needs_evidence") &&
          (repeat ? (
            <View style={{ gap: 8 }}>
              <Body>
                Start a new assessment for this learner? The earlier report
                stays in the record.
              </Body>
              <Button
                label="Confirm new assessment"
                disabled={busy}
                act={() => void act("repeat")}
              />
              <Button
                label="Cancel"
                disabled={busy}
                act={() => setRepeat(false)}
              />
            </View>
          ) : (
            <Button
              label="Start a new assessment"
              disabled={busy}
              act={() => setRepeat(true)}
            />
          ))}
        <Button
          label="Refresh results"
          disabled={busy}
          act={() => void load()}
        />
        {!!notice && <Notice>{notice}</Notice>}
      </Card>
    </Surface>
  );
}
