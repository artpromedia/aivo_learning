/**
 * The Homework Helper gate: one implementation for every service that serves
 * homework (tutor-svc, homework-svc), so they refuse, charge and fail in the
 * same way and answer with the same payloads.
 *
 * Homework Helper has its own monthly allowance, separate from regular
 * learning (see @aivo/billing-entitlements homework-helper.ts and the ledger
 * in @aivo/entitlement-runtime). Every homework entry point that starts or
 * continues tutoring goes through this module:
 *
 *   upload              checked (read-only) before any recognition is spent
 *   session start       checked, then the meter is opened for the session
 *   resume              the meter is reopened: an open session is not a way
 *                       around the gate
 *   tutoring turn       the active interval since the last turn is charged;
 *                       the turn that spends the last second is answered,
 *                       the next one is refused
 *   completion          the tail is charged and the meter closed
 *
 * FAIL CLOSED. If the meter cannot be read or opened, the learner is not
 * served: the caller answers 503 `homework_helper_meter_unavailable` with
 * `retryable: true`. Nothing the learner did is discarded (the assignment and
 * any open session stay as they are), and a Pro learner is never tutored
 * unmetered. Before this, a failed reservation was logged as non-blocking and
 * the session carried on.
 *
 * Under an offer that does not meter Homework Helper separately (the baseline
 * offer) and for organization-sponsored learners the gate allows and records
 * nothing: those learners' behavior is exactly what it was.
 */

import {
  beatHomeworkHelperUsage,
  completeHomeworkHelperUsage,
  readHomeworkHelperBalance,
  startHomeworkHelperUsage,
  type HomeworkHelperBalance,
  type HomeworkHelperSurface,
} from "./homework-helper-ledger.js";

/** The balance as served to clients on every homework response and denial. */
export interface HomeworkHelperUsageView {
  /** unavailable | limited | unlimited */
  state: HomeworkHelperBalance["state"];
  /** True when this learner's Homework Helper time is metered monthly. */
  metered: boolean;
  limitSeconds: number | null;
  usedSeconds: number;
  remainingSeconds: number | null;
  periodStart: string | null;
  /** When the allowance renews (ISO), when it is limited. */
  resetsAt: string | null;
  planId: string;
  offerVersion: string;
}

export function homeworkHelperUsageView(balance: HomeworkHelperBalance): HomeworkHelperUsageView {
  return {
    state: balance.state,
    metered: balance.metered,
    limitSeconds: balance.limitSeconds,
    usedSeconds: balance.usedSeconds,
    remainingSeconds: balance.remainingSeconds,
    periodStart: balance.periodStart,
    resetsAt: balance.resetsAt,
    planId: balance.planId,
    offerVersion: balance.offerVersion,
  };
}

export interface HomeworkHelperRefusal {
  status: 402 | 403 | 503;
  body: Record<string, unknown>;
}

/** The refusal for a learner whose plan or allowance does not admit tutoring now. */
export function homeworkHelperDenial(balance: HomeworkHelperBalance): HomeworkHelperRefusal {
  const usage = homeworkHelperUsageView(balance);
  if (balance.denialReason === "allowance_exhausted") {
    return {
      status: 402,
      body: {
        error: "This month's Homework Helper time has been used",
        code: "homework_helper_exhausted",
        reason: balance.denialReason,
        locked: true,
        // The session and everything in it are kept; regular lessons are a
        // separate allowance and are not affected.
        workSaved: true,
        resetsAt: balance.resetsAt,
        recommendedPlanId: balance.recommendedPlanId,
        homeworkHelper: usage,
      },
    };
  }
  return {
    status: 403,
    body: {
      error: "Homework Helper is not included in this plan",
      code: "homework_helper_unavailable",
      reason: balance.denialReason,
      locked: true,
      recommendedPlanId: balance.recommendedPlanId,
      homeworkHelper: usage,
    },
  };
}

/** The refusal when the meter itself could not be reached. */
export function homeworkHelperMeterUnavailable(): HomeworkHelperRefusal {
  return {
    status: 503,
    body: {
      error: "Homework Helper could not be started. Your work is saved; please try again.",
      code: "homework_helper_meter_unavailable",
      retryable: true,
      workSaved: true,
    },
  };
}

export type HomeworkHelperGateResult =
  | { kind: "allowed"; usage: HomeworkHelperUsageView | null; exhausted?: boolean }
  | { kind: "refused"; refusal: HomeworkHelperRefusal };

export interface HomeworkHelperGateArgs {
  db: any;
  learnerId: string;
  tenantId: string | null;
}

export interface HomeworkHelperSessionArgs extends HomeworkHelperGateArgs {
  homeworkSessionId: string;
  surface?: HomeworkHelperSurface;
  sourcePlatform?: string | null;
}

export interface HomeworkHelperGate {
  /**
   * Read-only check, for entry points that precede tutoring (upload,
   * recognition). Nothing is charged and no allowance month is opened.
   */
  check(args: HomeworkHelperGateArgs): Promise<HomeworkHelperGateResult>;
  /** Open (or reopen) the meter for a homework session before tutoring starts. */
  open(args: HomeworkHelperSessionArgs): Promise<HomeworkHelperGateResult>;
  /**
   * Charge the active interval before a tutoring turn is answered.
   *
   * A session whose meter is not running (never opened, paused, swept) has
   * it reopened first, which re-checks the allowance. A meter closed because
   * the allowance is spent refuses the turn. The turn whose charge spends
   * the last second is ALLOWED (`exhausted: true`): the learner gets that
   * answer, with the reset date, and the next turn is refused.
   */
  chargeTurn(
    args: HomeworkHelperSessionArgs & { idempotencyKey?: string | null },
  ): Promise<HomeworkHelperGateResult>;
  /**
   * Close the meter when the homework session completes. Completion always
   * succeeds for the learner: a failure here is reported and at most one
   * clamp of tail time goes uncharged, because no further service follows.
   */
  close(
    args: HomeworkHelperGateArgs & { homeworkSessionId: string },
  ): Promise<HomeworkHelperUsageView | null>;
}

export interface HomeworkHelperGateOptions {
  /**
   * Skip the gate entirely. A local-development convenience only; services
   * refuse to boot with it in production or staging.
   */
  ungated?: boolean;
  /** Where a meter failure is reported (the service's logger). */
  onError?: (message: string, fields: Record<string, unknown>) => void;
}

const ALLOWED_UNMETERED: HomeworkHelperGateResult = { kind: "allowed", usage: null };

/**
 * A gate that allows everything and records nothing. For a service instance
 * with no database (which cannot resolve a plan and is refused in
 * production) and for hermetic route tests that stub the database.
 */
export const permissiveHomeworkHelperGate: HomeworkHelperGate = {
  check: async () => ALLOWED_UNMETERED,
  open: async () => ALLOWED_UNMETERED,
  chargeTurn: async () => ALLOWED_UNMETERED,
  close: async () => null,
};

/** The gate backed by the Homework Helper ledger. */
export function createHomeworkHelperGate(options: HomeworkHelperGateOptions = {}): HomeworkHelperGate {
  if (options.ungated) return permissiveHomeworkHelperGate;
  const report = options.onError ?? (() => {});
  const unavailable = (): HomeworkHelperGateResult => ({
    kind: "refused",
    refusal: homeworkHelperMeterUnavailable(),
  });

  const open: HomeworkHelperGate["open"] = async (args) => {
    try {
      const started = await startHomeworkHelperUsage(args.db, {
        learnerId: args.learnerId,
        tenantId: args.tenantId,
        homeworkSessionId: args.homeworkSessionId,
        surface: args.surface ?? "tutor_homework",
        sourcePlatform: args.sourcePlatform ?? null,
      });
      if (!started.allowed) return { kind: "refused", refusal: homeworkHelperDenial(started.balance) };
      return { kind: "allowed", usage: homeworkHelperUsageView(started.balance) };
    } catch (err) {
      report("homework helper meter could not be opened; refusing rather than serving unmetered", {
        learnerId: args.learnerId,
        homeworkSessionId: args.homeworkSessionId,
        err: String(err),
      });
      return unavailable();
    }
  };

  return {
    async check(args) {
      try {
        const balance = await readHomeworkHelperBalance(args.db, {
          learnerId: args.learnerId,
          tenantId: args.tenantId,
        });
        if (!balance.allowed) return { kind: "refused", refusal: homeworkHelperDenial(balance) };
        return { kind: "allowed", usage: homeworkHelperUsageView(balance) };
      } catch (err) {
        report("homework helper balance read failed; refusing rather than serving unmetered", {
          learnerId: args.learnerId,
          err: String(err),
        });
        return unavailable();
      }
    },

    open,

    async chargeTurn(args) {
      try {
        const beat = await beatHomeworkHelperUsage(args.db, {
          learnerId: args.learnerId,
          tenantId: args.tenantId,
          homeworkSessionId: args.homeworkSessionId,
          idempotencyKey: args.idempotencyKey ?? null,
          sourcePlatform: args.sourcePlatform ?? null,
        });
        if (beat.ok) {
          return {
            kind: "allowed",
            usage: beat.metered ? homeworkHelperUsageView(beat.balance) : null,
            exhausted: beat.exhausted,
          };
        }
        if (beat.reason === "wrong_learner") {
          return {
            kind: "refused",
            refusal: { status: 403, body: { error: "You do not have access to this session" } },
          };
        }
        if (beat.reason === "not_active" && beat.status === "exhausted") {
          return { kind: "refused", refusal: homeworkHelperDenial(beat.balance) };
        }
        // No meter, or one that was paused/completed/swept: reopen it.
        // Opening re-checks the plan and the allowance, and never charges
        // the gap.
        return await open(args);
      } catch (err) {
        report("homework helper turn could not be metered; refusing rather than serving unmetered", {
          learnerId: args.learnerId,
          homeworkSessionId: args.homeworkSessionId,
          err: String(err),
        });
        return unavailable();
      }
    },

    async close(args) {
      try {
        const done = await completeHomeworkHelperUsage(args.db, {
          learnerId: args.learnerId,
          tenantId: args.tenantId,
          homeworkSessionId: args.homeworkSessionId,
        });
        return done.metered ? homeworkHelperUsageView(done.balance) : null;
      } catch (err) {
        report("homework helper meter close failed (completion not blocked)", {
          learnerId: args.learnerId,
          homeworkSessionId: args.homeworkSessionId,
          err: String(err),
        });
        return null;
      }
    },
  };
}
