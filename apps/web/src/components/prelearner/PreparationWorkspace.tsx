"use client";
import * as React from "react";
import { useTranslations } from "next-intl";
import {
  createDraftSession,
  createDraftTransport,
  createPrelearnerApi,
  roleLabels,
  type Scope,
  type Source,
  type Task,
} from "@aivo/prelearner";
import {
  usePreparation,
  type PreparationEntry,
} from "@aivo/prelearner/controller";
import { browserDraftStorage } from "@/lib/prelearner/draftStorage";
import { useScreenHistory } from "./useScreenHistory";
import { Coordinator } from "./Coordinator";
import { ReviewOwnerBoundary } from "@/components/iep/OfficialReviewOwner";
import { Respondent } from "./Respondent";
import { RequestAccess, Learner } from "./AccessAndLearner";
import { Button, Card, Heading, Recovery, Shell } from "./UI";
import "./preparation.css";

export type WebPrincipal = {
  userId: string;
  tenantId: string;
  role: string;
  homeHref: string;
};
export type WebEntry =
  | { kind: "link"; token: string }
  | {
      kind: "coordinator" | "learner";
      learnerId: string;
      source: Source | null;
    };
const fetchPrivate = (path: string, init: RequestInit) =>
  fetch(path, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
    referrerPolicy: "no-referrer",
  });
const api = createPrelearnerApi(fetchPrivate);
const transport = createDraftTransport(fetchPrivate);
export function PreparationUnavailable({ homeHref }: { homeHref: string }) {
  return (
    <Shell screen="EX1">
      <Recovery
        title="Account access is unavailable"
        description="Your signed-in account does not have an active workspace for this request."
        homeHref={homeHref}
      />
    </Shell>
  );
}
function Anonymous({ token }: { token: string }) {
  const [checked, setChecked] = React.useState(false);
  return (
    <Shell screen={checked ? "R1" : "R0"}>
      <RequestAccess
        token={token}
        homeHref="/signin"
        flow={{
          screen: checked ? "R1" : "R0",
          link: checked ? { status: "sign_in" } : null,
          loading: false,
          actions: {
            openLink: async () => setChecked(true),
            home: async () => setChecked(false),
          },
        }}
      />
    </Shell>
  );
}
function Connected({
  entry,
  principal,
  adultFlow = false,
}: {
  adultFlow?: boolean;
  entry: PreparationEntry;
  principal: WebPrincipal;
}) {
  async function openDraft(task: Task) {
    if (
      task.tenantId !== principal.tenantId ||
      task.respondentId !== principal.userId
    )
      throw new Error("Request identity changed");
    const session = createDraftSession(task, browserDraftStorage, transport);
    if (typeof navigator !== "undefined") session.setOnline(navigator.onLine);
    try {
      await session.open();
      return session;
    } catch (e) {
      session.dispose();
      throw e;
    }
  }
  const translate = useTranslations("assessmentEcosystem");
  const f = usePreparation({
    api,
    translate,
    identityKey: JSON.stringify([
      principal.tenantId,
      principal.userId,
      principal.role,
    ]),
    entry,
    openDraft,
  });
  useScreenHistory(f, entry);
  React.useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void f.actions.revalidate();
    };
    const online = () => f.actions.setOnline(navigator.onLine);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", online);
    window.addEventListener("offline", online);
    window.addEventListener("pageshow", restore);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", online);
      window.removeEventListener("offline", online);
      window.removeEventListener("pageshow", restore);
    };
  }, [f.actions]);
  React.useEffect(() => {
    if (
      !f.draft?.dirty ||
      !["saving-device", "device-error"].includes(f.draft.status)
    )
      return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [f.draft?.status, f.draft?.dirty]);
  const privateScreen = !["R0", "R1", "EX1"].includes(f.screen);
  const nav = privateScreen
    ? entry.kind === "coordinator" && f.board
      ? "coordinator"
      : entry.kind === "learner"
        ? "learner"
        : f.task
          ? "respondent"
          : undefined
    : undefined;
  const me = f.board?.requests.find((r) => r.self)?.person;
  const identity =
    nav && me
      ? { name: me.name, role: roleLabels[me.role], actorRole: me.role }
      : nav && f.task
        ? {
            name: f.task.respondentName,
            role: roleLabels[f.task.role],
            actorRole: f.task.role,
          }
        : undefined;
  async function navigate(action: () => Promise<void>) {
    const { screen } = f.actions.getSnapshot();
    if (screen === "R3" || screen === "R4") {
      await f.actions.saveExit();
      if (f.actions.getSnapshot().screen !== "R2") return;
    }
    await action();
  }
  function myAssessment() {
    if (f.screen === "R3" || f.screen === "R4") {
      void f.actions.saveExit();
    } else if (entry.kind === "coordinator" && !f.task) {
      void f.actions.own();
    }
  }
  const loadingFirst =
    f.loading &&
    !f.board &&
    !f.task &&
    !f.learner &&
    !["R0", "R1"].includes(f.screen);
  return (
    <Shell
      screen={f.screen}
      adultFlow={adultFlow}
      identity={identity}
      nav={nav}
      scopeName={
        privateScreen
          ? f.board?.sourceName ||
            f.task?.sourceName ||
            (entry.kind === "learner" ? "My discovery" : undefined)
          : undefined
      }
      onBoard={() => void navigate(f.actions.home)}
      onOwn={
        nav === "coordinator" && !f.board?.collectionAuthorized
          ? undefined
          : myAssessment
      }
      onPlan={
        f.board?.collectionAuthorized
          ? () =>
              void navigate(async () => {
                if (f.actions.getSnapshot().task) await f.actions.home();
                if (f.actions.getSnapshot().board) await f.actions.showPlan();
              })
          : undefined
      }
      onLearner={() => void navigate(f.actions.home)}
    >
      {f.error && f.screen !== "EX1" && (
        <div className="pf-alert" role="alert">
          {f.error}{" "}
          {!(f.screen === "R3" || f.screen === "R4") && (
            <Button onClick={f.actions.reload}>Try again</Button>
          )}
        </div>
      )}
      {f.notice && (
        <p className="notice" role="status">
          {f.notice}
        </p>
      )}
      {loadingFirst ? (
        <p role="status">Loading your workspace…</p>
      ) : f.screen === "EX1" ? (
        <Recovery
          title={
            f.link?.status === "expired"
              ? "This request link has expired"
              : f.link?.status === "revoked"
                ? "Access to this request has ended"
                : "Access and recovery"
          }
          description={f.error || f.notice || undefined}
          homeHref={principal.homeHref}
          retry={f.actions.reload}
        />
      ) : f.screen.startsWith("CO") ? (
        <ReviewOwnerBoundary owner={principal}>
          <Coordinator flow={f} homeHref={principal.homeHref} />
        </ReviewOwnerBoundary>
      ) : f.screen.startsWith("LW") && entry.kind === "learner" ? (
        <Learner flow={f} scope={entry.scope} homeHref={principal.homeHref} />
      ) : entry.kind === "link" && ["R0", "R1"].includes(f.screen) ? (
        <RequestAccess
          flow={f}
          token={entry.token}
          copy={adultFlow ? (key) => translate(`adultFlow.${key}`) : undefined}
          homeHref={principal.homeHref}
        />
      ) : (
        <Respondent flow={f} homeHref={principal.homeHref} />
      )}
    </Shell>
  );
}
function Scoped({
  entry,
  principal,
}: {
  entry: Exclude<WebEntry, { kind: "link" }>;
  principal: WebPrincipal;
}) {
  const [resolved, setResolved] = React.useState<Scope | null>(null),
    [error, setError] = React.useState(false),
    [retry, setRetry] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    setResolved(null);
    setError(false);
    const source = entry.source;
    if (!source) return;
    api
      .findScope(entry.learnerId, source)
      .then((s) => {
        if (active) {
          if (
            (s.learnerId === entry.learnerId ||
              (entry.kind === "learner" &&
                entry.learnerId === principal.userId)) &&
            s.source === source &&
            s.tenantId === principal.tenantId
          )
            setResolved(s);
          else setError(true);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [
    entry.learnerId,
    entry.kind,
    entry.source,
    principal.tenantId,
    principal.userId,
    retry,
  ]);
  if (!entry.source)
    return (
      <Shell screen={entry.kind === "learner" ? "LW1" : "CO1"}>
        <Heading
          eyebrow="Discovery preparation"
          title="Choose your workspace"
          subtitle="Open the discovery round you want to return to."
        />
        <Card>
          <div className="actions">
            {(["family", "district"] as const).map((s) => (
              <a
                key={s}
                className="btn secondary recovery-link"
                href={
                  "/discovery-preparation/" +
                  encodeURIComponent(entry.learnerId) +
                  "?source=" +
                  s
                }
              >
                {s === "family" ? "Family account" : "School account"}
              </a>
            ))}
          </div>
        </Card>
      </Shell>
    );
  if (error)
    return (
      <Shell screen="EX1">
        <Recovery
          title="Discovery preparation is unavailable"
          description="This workspace could not open the selected round."
          homeHref={principal.homeHref}
          retry={() => setRetry((n) => n + 1)}
        />
      </Shell>
    );
  if (!resolved)
    return (
      <Shell screen={entry.kind === "learner" ? "LW1" : "CO1"}>
        <p role="status">Opening your discovery round…</p>
      </Shell>
    );
  return (
    <Connected
      entry={{ kind: entry.kind, scope: resolved }}
      principal={principal}
    />
  );
}
export function PreparationWorkspace({
  entry,
  principal,
  adultFlow = false,
}: {
  adultFlow?: boolean;
  entry: WebEntry;
  principal: WebPrincipal | null;
}) {
  if (entry.kind === "link")
    return principal ? (
      <Connected entry={entry} principal={principal} adultFlow={adultFlow} />
    ) : (
      <Anonymous token={entry.token} />
    );
  if (!principal)
    return (
      <Shell screen="EX1">
        <Recovery homeHref="/signin" />
      </Shell>
    );
  return (
    <Scoped
      key={JSON.stringify([
        principal.userId,
        principal.tenantId,
        principal.role,
        entry.learnerId,
        entry.source,
      ])}
      entry={entry}
      principal={principal}
    />
  );
}
