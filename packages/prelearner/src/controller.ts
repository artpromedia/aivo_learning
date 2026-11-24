import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { ConstructAnswer, RoleAssessmentAnswers } from "./constructs.js";
import type { DraftSession, DraftView } from "./draft-session.js";
import { sameScope, sameRequest, receiptMatches } from "./discovery.js";
import { validateAnswers, visibleQuestions } from "./instrument.js";
import {
  PrelearnerError,
  type Translate,
  type Activity,
  type Board,
  type DiscoveryPlan,
  type LearnerView,
  type LinkView,
  type PrelearnerApi,
  type RequestOperation,
  type RequestScope,
  type Scope,
  type ScreenId,
  type Task,
} from "./types.js";

export type PreparationEntry =
  | { kind: "coordinator" | "learner"; scope: Scope }
  | { kind: "respondent"; request: RequestScope }
  | { kind: "link"; token: string };

export interface PreparationOptions {
  api: PrelearnerApi;
  /** Message resolver bound to the `assessmentEcosystem` catalog namespace. */
  translate: Translate;
  /** Stable authenticated session identity. Change on sign-out, role or tenant change. */
  identityKey: string;
  entry: PreparationEntry;
  /** Return an opened, authorized draft scoped to the supplied current task revision. */
  openDraft: (task: Task) => Promise<DraftSession>;
  mutationId?: () => string;
}
export interface PreparationDraftView extends DraftView {
  answers: RoleAssessmentAnswers;
  serverVersion: number;
}
export interface PreparationState {
  screen: ScreenId;
  loading: boolean;
  error: string | null;
  notice: string | null;
  board: Board | null;
  task: Task | null;
  learner: LearnerView | null;
  activity: Activity | null;
  plan: DiscoveryPlan | null;
  link: LinkView | null;
  selectedRequestId: string | null;
  reportId: string | null;
  draft: PreparationDraftView | null;
  feedback: string | null;
}
const empty = (screen: ScreenId): PreparationState => ({
  screen,
  loading: false,
  error: null,
  notice: null,
  board: null,
  task: null,
  learner: null,
  activity: null,
  plan: null,
  link: null,
  selectedRequestId: null,
  reportId: null,
  draft: null,
  feedback: null,
});

const entryScreen = (entry: PreparationEntry): ScreenId => {
  if (entry.kind === "coordinator") return "CO1";
  if (entry.kind === "learner") return "LW1";
  return entry.kind === "link" ? "R0" : "R2";
};
function denied(
  message = "This account cannot open that assessment.",
  key = "cannotOpen",
) {
  return new PrelearnerError("forbidden", message, undefined, key);
}
function mutationId() {
  // Hermes versions without randomUUID should inject the app's UUID generator.
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (globalThis.crypto?.getRandomValues) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
  }
  throw new PrelearnerError(
    "unavailable",
    "The device could not prepare this request. Reopen the app and try again.",
    undefined,
    "deviceCouldNotPrepare",
  );
}

/** Navigation and commands shared by both UIs. The server authorizes each operation. */
export class PreparationController {
  private state: PreparationState;
  private readonly listeners = new Set<() => void>();
  private epoch = 0;
  private busy = false;
  private live = true;
  private draftSession: DraftSession | null = null;
  private detachDraft: (() => void) | null = null;
  private activeRequest: RequestScope | null = null;
  private retryKeys = new Map<string, string>();

  private translate: Translate;
  constructor(private readonly options: PreparationOptions) {
    this.state = empty(entryScreen(options.entry));
    this.translate = options.translate;
  }
  /** The controller outlives locale switches; the hook hands it the current resolver. */
  setTranslate(translate: Translate) {
    this.translate = translate;
  }
  private t(key: string, values?: Record<string, string | number>) {
    return this.translate(key, values);
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.state;
  private update(values: Partial<PreparationState>) {
    if (!this.live) return;
    this.state = { ...this.state, ...values };
    this.listeners.forEach((fn) => fn());
  }
  private resetDraft() {
    this.detachDraft?.();
    this.detachDraft = null;
    this.draftSession?.dispose();
    this.draftSession = null;
  }
  activate() {
    this.live = true;
  }
  dispose() {
    this.live = false;
    this.epoch++;
    this.busy = false;
    this.resetDraft();
    this.activeRequest = null;
    this.retryKeys.clear();
    this.state = empty(entryScreen(this.options.entry));
  }
  private async perform(job: (current: () => boolean) => Promise<void>) {
    if (!this.live || this.busy) return;
    this.busy = true;
    const epoch = ++this.epoch;
    const current = () => this.live && epoch === this.epoch;
    this.update({ loading: true, error: null, notice: null });
    try {
      await job(current);
    } catch (error) {
      if (!current()) return;
      const known = error instanceof PrelearnerError ? error : undefined;
      const code = known?.code;
      const message = known
        ? known.messageKey
          ? this.t("preparation.errors." + known.messageKey)
          : known.message
        : this.t("preparation.errors.generic");
      if (code === "forbidden" || code === "unauthenticated") {
        const session = this.draftSession;
        if (code === "forbidden" && session)
          void session.revoke().catch(() => undefined);
        this.resetDraft();
        this.activeRequest = null;
        this.update({ ...empty("EX1"), error: message });
      } else this.update({ error: message });
    } finally {
      if (current()) {
        this.busy = false;
        this.update({ loading: false });
      }
    }
  }
  private scope() {
    const entry = this.options.entry;
    if (entry.kind === "coordinator" || entry.kind === "learner")
      return entry.scope;
    if (entry.kind === "respondent") return entry.request;
    if (this.activeRequest) return this.activeRequest;
    throw denied();
  }
  private async mutation<T>(
    signature: string,
    send: (id: string) => Promise<T>,
  ) {
    const id =
      this.retryKeys.get(signature) ??
      (this.options.mutationId ?? mutationId)();
    this.retryKeys.set(signature, id);
    const value = await send(id);
    this.retryKeys.delete(signature);
    return value;
  }
  private useBoard(board: Board, screen: ScreenId) {
    if (!sameScope(this.scope(), board)) throw denied();
    this.update({
      board,
      screen,
      task: null,
      draft: null,
      plan: null,
      reportId: null,
      feedback: null,
    });
  }
  private async useTask(
    task: Task,
    expected: RequestScope,
    current: () => boolean,
  ) {
    if (!current()) return;
    if (!sameRequest(task, expected) || !task.collectionAuthorized)
      throw denied();
    if (["declined", "expired", "revoked"].includes(task.status))
      throw denied("This request is closed. Ask your coordinator for help.", "requestClosed");
    if (task.status === "submitted" && !receiptMatches(task, task.receipt))
      throw denied("Your submission receipt could not be verified.", "receiptNotVerified");
    this.resetDraft();
    this.activeRequest = task;
    this.update({
      task,
      screen: task.status === "submitted" ? "R5" : "R2",
      draft: null,
      plan: null,
    });
    if (!task.consentedAt || task.status === "submitted") return;
    if (task.started) throw denied("This assessment round is closed.", "roundClosed");
    const session = await this.options.openDraft(task);
    if (!current()) {
      session.dispose();
      return;
    }
    this.draftSession = session;
    const refresh = () => {
      if (this.draftSession !== session || !this.live) return;
      const d = session.getSnapshot();
      if (d.status === "revoked" || d.status === "auth-required") {
        this.resetDraft();
        this.activeRequest = null;
        this.update({
          ...empty("EX1"),
          error:
            d.status === "revoked"
              ? this.t("preparation.errors.accessEnded")
              : this.t("preparation.errors.signInAgain"),
        });
        return;
      }
      this.update({
        draft: { ...d, answers: d.cells, serverVersion: d.version },
      });
    };
    this.detachDraft = session.subscribe(refresh);
    refresh();
  }
  reload = () =>
    this.perform(async (current) => {
      const e = this.options.entry,
        api = this.options.api;
      if (e.kind === "coordinator") {
        const b = await api.board(e.scope);
        if (current()) {
          this.resetDraft();
          this.useBoard(b, "CO1");
        }
      } else if (e.kind === "learner") {
        const learner = await api.learner(e.scope);
        if (current()) this.update({ ...empty("LW1"), learner });
      } else if (e.kind === "respondent") {
        await this.useTask(await api.task(e.request), e.request, current);
      } else if (e.kind === "link") {
        this.resetDraft();
        this.activeRequest = null;
        this.update(empty("R0"));
      }
    });
  home = () => this.reload();
  /** Refresh grants when a protected screen returns to the foreground. Retain local edits on transient failure. */
  revalidate = () =>
    this.perform(async (current) => {
      const { task, board, screen, selectedRequestId, reportId } = this.state;
      if (task) {
        const next = await this.options.api.task(task);
        if (!current()) return;
        if (
          !sameRequest(task, next) ||
          !next.collectionAuthorized ||
          ["declined", "expired", "revoked"].includes(next.status)
        )
          throw denied();
        if (next.status !== task.status || next.started !== task.started)
          await this.useTask(next, task, current);
        else this.update({ task: next });
      } else if (board) {
        const b = await this.options.api.board(this.scope());
        if (!current()) return;
        if (!sameScope(board, b)) throw denied();
        if (!b.collectionAuthorized || (screen === "CO2" && b.started))
          this.useBoard(b, "CO1");
        else if (
          screen === "CO4" ||
          (screen === "CO3" &&
            b.requests.some(
              (r) =>
                r.requestId === selectedRequestId && r.status === "submitted",
            ))
        ) {
          const plan = await this.options.api.plan(b);
          if (!current()) return;
          if (!sameScope(b, plan) || plan.reports.some((r) => !sameScope(b, r)))
            throw denied();
          this.update({
            board: b,
            plan,
            reportId: plan.reports.some((r) => r.requestId === reportId)
              ? reportId
              : null,
          });
        } else if (
          screen === "CO3" &&
          !b.requests.some((r) => r.requestId === selectedRequestId)
        )
          this.useBoard(b, "CO1");
        else this.update({ board: b, plan: null });
      } else if (this.options.entry.kind === "learner") {
        const learner = await this.options.api.learner(this.scope());
        if (!current()) return;
        if (learner.status === "waiting")
          this.update({ ...empty("LW1"), learner });
        else this.update({ learner });
      }
    });
  setOnline = (online: boolean) => this.draftSession?.setOnline(online);
  openLink = () =>
    this.perform(async (current) => {
      const e = this.options.entry;
      if (e.kind !== "link") throw denied();
      const previous = this.state.screen;
      const link = await this.options.api.inspectLink(e.token);
      if (!current()) return;
      if (
        ["expired", "revoked", "replaced", "declined", "unavailable"].includes(
          link.status,
        )
      ) {
        this.resetDraft();
        this.activeRequest = null;
        this.update({
          ...empty("EX1"),
          link,
          error: this.t(
            "preparation.errors.link" +
              {
                expired: "Expired",
                revoked: "Revoked",
                replaced: "Replaced",
                declined: "Declined",
                unavailable: "Unavailable",
              }[
                link.status as
                  | "expired"
                  | "revoked"
                  | "replaced"
                  | "declined"
                  | "unavailable"
              ],
          ),
        });
        return;
      }
      this.update({ screen: "R1", link });
      if (
        previous !== "R0" &&
        (link.status === "verified" || link.status === "used") &&
        link.request
      ) {
        await this.useTask(
          await this.options.api.task(link.request),
          link.request,
          current,
        );
      }
    });
  private coordinator() {
    const b = this.state.board;
    if (this.options.entry.kind !== "coordinator" || !b) throw denied();
    return b;
  }
  private changeable() {
    const b = this.coordinator();
    if (!b.collectionAuthorized)
      throw denied("The collection decision is pending.", "collectionPending");
    if (b.started)
      throw new PrelearnerError(
        "conflict",
        "Discovery has started. The respondent list is closed.",
        undefined,
        "respondentListClosed",
      );
    return b;
  }
  choose = () =>
    this.perform(async () => {
      this.changeable();
      this.update({ screen: "CO2", selectedRequestId: null });
    });
  send = (personIds: string[]) =>
    this.perform(async (current) => {
      const b = this.changeable();
      const ids = [...new Set(personIds)].sort();
      const active = new Set(
        b.requests
          .filter((r) => r.status !== "revoked" || r.accessLost)
          .map((r) => r.respondentId),
      );
      if (
        !ids.length ||
        ids.some((id) => !b.eligible.some((p) => p.id === id) || active.has(id))
      )
        throw new PrelearnerError(
          "invalid",
          "Choose eligible people who have not already been requested.",
          undefined,
          "chooseEligible",
        );
      const updated = await this.mutation(
        JSON.stringify(["request", b.version, ids]),
        (id) => this.options.api.request(b, ids, b.version, id),
      );
      if (current()) {
        this.useBoard(updated, "CO1");
        this.update({ notice: this.t("preparation.notices.requestsSent") });
      }
    });
  details = (id: string) =>
    this.perform(async (current) => {
      const b = this.coordinator(),
        r = b.requests.find((r) => r.requestId === id && !r.self);
      if (!b.collectionAuthorized || !r) throw denied();
      const plan =
        r.status === "submitted" ? await this.options.api.plan(b) : null;
      if (!current()) return;
      if (
        plan &&
        (!sameScope(b, plan) || plan.reports.some((row) => !sameScope(b, row)))
      )
        throw denied();
      this.update({ screen: "CO3", selectedRequestId: id, plan });
    });
  manage = (operation: RequestOperation) =>
    this.perform(async (current) => {
      const b = this.changeable(),
        r = b.requests.find(
          (r) => r.requestId === this.state.selectedRequestId,
        );
      if (
        !r ||
        r.self ||
        r.accessLost ||
        r.status === "submitted" ||
        r.status === "revoked"
      )
        throw denied();
      const allowed =
        operation === "withdraw" ||
        r.status === "draft" ||
        r.status === "requested" ||
        (operation === "resend" && r.status === "expired");
      if (!allowed)
        throw new PrelearnerError(
          "invalid",
          "This request cannot be changed in its current state.",
          undefined,
          "requestUnchangeable",
        );
      const updated = await this.mutation(
        JSON.stringify([operation, r.requestId, b.version]),
        (id) => this.options.api.modify(r, operation, b.version, id),
      );
      if (current()) {
        this.useBoard(updated, "CO3");
        this.update({
          notice:
            operation === "withdraw"
              ? this.t("preparation.notices.requestWithdrawn")
              : operation === "remind"
                ? this.t("preparation.notices.reminderSent")
                : this.t("preparation.notices.replacementSent"),
        });
      }
    });
  own = () =>
    this.perform(async (current) => {
      const b = this.coordinator(),
        r = b.requests.find(
          (r) => r.self && r.respondentId === b.coordinatorId,
        );
      if (!r || !b.collectionAuthorized) throw denied();
      await this.useTask(await this.options.api.task(r), r, current);
    });
  showPlan = (requestId?: string) =>
    this.perform(async (current) => {
      const b = this.coordinator();
      if (!b.collectionAuthorized) throw denied();
      const plan = await this.options.api.plan(b);
      if (
        !sameScope(b, plan) ||
        plan.reports.some((r) => !sameScope(b, r)) ||
        (requestId && !plan.reports.some((r) => r.requestId === requestId))
      )
        throw denied();
      if (current())
        this.update({ screen: "CO4", plan, reportId: requestId ?? null });
    });
  closeReport = () => {
    this.update({ reportId: null });
  };
  private task() {
    const t = this.state.task;
    if (
      !t ||
      !this.activeRequest ||
      !sameRequest(t, this.activeRequest) ||
      !t.collectionAuthorized
    )
      throw denied();
    return t;
  }
  begin = () =>
    this.perform(async (current) => {
      const t = this.task();
      if (t.started || t.status === "submitted") throw denied();
      if (!t.consentedAt) {
        const agreed = await this.mutation(
          JSON.stringify(["consent", t.requestId, t.revision]),
          (id) => this.options.api.consent(t, id),
        );
        await this.useTask(agreed, t, current);
      }
      if (current() && this.state.draft) this.update({ screen: "R3" });
    });
  enter = () =>
    this.perform(async (current) => {
      const t = this.task();
      if (!t.consentedAt || t.started || t.status === "submitted")
        throw denied();
      if (!this.draftSession)
        await this.useTask(await this.options.api.task(t), t, current);
      if (current() && this.state.draft) this.update({ screen: "R3" });
    });
  decline = () =>
    this.perform(async (current) => {
      const t = this.task();
      if (t.self || t.started || t.status === "submitted") throw denied();
      await this.mutation(
        JSON.stringify(["decline", t.requestId, t.revision]),
        (id) => this.options.api.decline(t, id),
      );
      if (current()) {
        await this.draftSession?.revoke();
        if (current()) {
          this.resetDraft();
          this.activeRequest = null;
          this.update({
            ...empty("EX1"),
            notice: this.t("preparation.notices.youDeclined"),
          });
        }
      }
    });
  private items() {
    const t = this.task();
    return visibleQuestions(
      t.role,
      t.learnerName,
      t.ageBand,
      this.state.draft?.answers ?? {},
    );
  }
  edit = (key: string, answer: ConstructAnswer) => {
    if (
      this.state.screen !== "R3" ||
      this.busy ||
      !this.draftSession ||
      !this.items().some((i) => i.key === key)
    )
      return;
    this.draftSession.setAnswer(key, answer);
  };
  jump = (key: string) => {
    if (
      this.busy ||
      !this.draftSession ||
      !this.items().some((i) => i.key === key)
    )
      return;
    this.draftSession.setCursor(key);
    this.update({ screen: "R3", error: null });
  };
  next = () => {
    if (!this.draftSession || this.busy) return;
    const items = this.items(),
      cursor = this.state.draft?.cursor;
    const i = Math.max(
      0,
      items.findIndex((x) => x.key === cursor),
    );
    const here = items[i];
    if (!here) return;
    const t = this.task();
    const result = validateAnswers(
      t.role,
      t.learnerName,
      t.ageBand,
      this.state.draft?.answers ?? {},
    );
    if (result.missing.includes(here.key)) {
      this.update({
        error: this.t("preparation.errors.answerRequired"),
      });
      return;
    }
    if (items[i + 1]) this.jump(items[i + 1].key);
    else this.review();
  };
  back = () => {
    if (!this.draftSession || this.busy) return;
    const items = this.items(),
      i = items.findIndex((x) => x.key === this.state.draft?.cursor);
    if (i > 0) this.jump(items[i - 1].key);
    else this.update({ screen: "R2", error: null });
  };
  review = () => {
    if (!this.busy && this.draftSession)
      this.update({ screen: "R4", error: null });
  };
  saveExit = () =>
    this.perform(async (current) => {
      const session = this.draftSession;
      if (!session) return;
      if (!(await session.saveAndExit()))
        throw new PrelearnerError(
          "offline",
          "The device could not save this draft. Keep the form open and retry.",
          undefined,
          "draftSaveFailed",
        );
      if (current())
        this.update({ screen: "R2", notice: this.t("preparation.notices.draftSaved") });
    });
  retrySave = () =>
    this.perform(async () => {
      await this.draftSession?.retry();
    });
  resolveConflict = (choice: "local" | "server") =>
    this.perform(async () => {
      await this.draftSession?.resolve(choice);
    });
  submit = (attested: boolean) =>
    this.perform(async (current) => {
      const t = this.task(),
        session = this.draftSession;
      if (!session || !t.consentedAt || t.started || t.status === "submitted")
        throw denied();
      const valid = validateAnswers(
        t.role,
        t.learnerName,
        t.ageBand,
        session.getSnapshot().cells,
      );
      if (!valid.valid) {
        const first = valid.missing[0];
        if (first) session.setCursor(first);
        this.update({
          screen: "R3",
          error: this.t("preparation.errors.answerBeforeSubmit"),
        });
        return;
      }
      if (!attested)
        throw new PrelearnerError(
          "invalid",
          "Confirm your answers before submitting.",
          undefined,
          "confirmBeforeSubmit",
        );
      if (!(await session.flush()))
        throw new PrelearnerError(
          "offline",
          "Your draft must sync before you submit. Your answers are still on this device.",
          undefined,
          "draftMustSync",
        );
      if (!current()) return;
      const version = session.getSnapshot().version;
      const receipt = await this.mutation(
        JSON.stringify(["submit", t.requestId, t.revision, version]),
        (id) => this.options.api.submit(t, version, true, id),
      );
      if (!current()) return;
      if (!receiptMatches(t, receipt))
        throw denied("Your submission receipt could not be verified.", "receiptNotVerified");
      this.resetDraft();
      this.update({
        screen: "R5",
        task: { ...t, status: "submitted", receipt },
        draft: null,
        notice: this.t("preparation.notices.assessmentReceived"),
      });
    });
  correct = () =>
    this.perform(async (current) => {
      const t = this.task();
      if (t.status !== "submitted" || t.started)
        throw denied("This discovery round is closed to changes.", "discoveryClosed");
      const next = await this.mutation(
        JSON.stringify(["reopen", t.requestId, t.revision]),
        (id) => this.options.api.reopen(t, id),
      );
      if (!current()) return;
      if (
        !sameRequest({ ...t, revision: next.revision }, next) ||
        next.revision <= t.revision
      )
        throw denied();
      await this.useTask(next, next, current);
      if (current() && this.state.draft)
        this.update({
          screen: "R3",
          notice: this.t("preparation.notices.discoveryWillWait"),
        });
    });
  followUp = (note: string) =>
    this.perform(async (current) => {
      const t = this.task();
      if (!t.started || t.status !== "submitted") throw denied();
      if (!note.trim())
        throw new PrelearnerError(
          "invalid",
          "Write a correction for the next review.",
          undefined,
          "writeCorrection",
        );
      await this.mutation(
        JSON.stringify(["followUp", t.requestId, t.revision, note.trim()]),
        (id) => this.options.api.followUp(t, note.trim(), id),
      );
      if (current())
        this.update({
          notice: this.t("preparation.notices.correctionRecorded"),
        });
    });
  start = () =>
    this.perform(async (current) => {
      const e = this.options.entry;
      if (e.kind !== "learner") throw denied();
      if (!this.state.learner || this.state.learner.status === "waiting") {
        this.update({
          screen: "LW1",
          notice: this.t("preparation.notices.discoveryGettingReady"),
        });
        return;
      }
      try {
        const activity = await this.mutation("start", (id) =>
          this.options.api.start(e.scope, id),
        );
        if (current())
          this.update({
            screen: "LW2",
            activity,
            feedback: null,
            learner: { status: "started" },
          });
      } catch (err) {
        if (
          err instanceof PrelearnerError &&
          err.code === "conflict" &&
          current()
        ) {
          this.update({
            screen: "LW1",
            activity: null,
            feedback: null,
            learner: { status: "waiting" },
            notice: this.t("preparation.notices.discoveryGettingReady"),
          });
          return;
        }
        throw err;
      }
    });
  answer = (optionId: string) =>
    this.perform(async (current) => {
      const e = this.options.entry;
      if (
        e.kind !== "learner" ||
        this.state.screen !== "LW2" ||
        !this.state.activity?.options.some((x) => x.id === optionId)
      )
        throw denied();
      const response = await this.mutation(
        JSON.stringify(["respond", optionId]),
        (id) => this.options.api.respond(e.scope, optionId, id),
      );
      if (current()) this.update({ feedback: response.feedback });
    });
}

function entryIdentity(entry: PreparationEntry): string {
  if (entry.kind === "link") return JSON.stringify(["link", entry.token]);
  if (entry.kind === "respondent") {
    const r = entry.request;
    return JSON.stringify([
      "respondent",
      r.tenantId,
      r.learnerId,
      r.source,
      r.cycleId,
      r.requestId,
      r.respondentId,
      r.role,
      r.revision,
    ]);
  }
  const s = entry.scope;
  return JSON.stringify([
    entry.kind,
    s.tenantId,
    s.learnerId,
    s.source,
    s.cycleId,
  ]);
}
export function usePreparation(options: PreparationOptions) {
  // Screen renders may allocate equivalent route parameters and adapter functions.
  // The immutable entry and authenticated identity together define the lifetime.
  const key = entryIdentity(options.entry);
  const actions = useMemo(
    () => new PreparationController(options),
    [options.identityKey, key],
  );
  actions.setTranslate(options.translate);
  const state = useSyncExternalStore(
    actions.subscribe,
    actions.getSnapshot,
    actions.getSnapshot,
  );
  useEffect(() => {
    actions.activate();
    void actions.reload();
    return () => actions.dispose();
  }, [actions]);
  return { ...state, actions };
}
