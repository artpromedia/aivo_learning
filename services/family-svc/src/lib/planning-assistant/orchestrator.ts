/**
 * Planning Assistant — the family-svc turn orchestrator (WS5).
 *
 * Owns everything ai-svc must not: session state, actor authorization
 * (done by the routes before calling in), tenant scope, server-side tool
 * execution, proposal persistence, idempotency, audit. One call =
 * one user-visible turn, which may internally bounce up to
 * MAX_TOOL_ROUNDTRIPS tool batches through the bounded model loop.
 *
 * The model's reply is validated TWICE: strictly inside ai-svc, and again
 * here at the orchestration boundary (kind, allowlists, state legality)
 * — defense in depth, not trust.
 */

import { internalSenderSecret } from "@aivo/security/internal-service-token";
import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import {
  planningAssistantSessions,
  planningAssistantTurns,
} from "@aivo/db";
import {
  type PlanningSessionRow,
  type PlanningToolContext,
  executeTool,
  toolsFor,
} from "./tool-registry.js";
// Tool modules self-register on import.
import "./tools-teacher.js";
import "./tools-parent.js";

const AI_SVC_URL = process.env.AI_SVC_URL || "http://localhost:3004";
const INTERNAL_AI_TOKEN = internalSenderSecret("INTERNAL_AI_TOKEN");

export const MAX_TOOL_ROUNDTRIPS = 3;
export const SESSION_TOKEN_LIMIT = 16_000;
export const SESSION_TTL_HOURS = 72;

const TEACHER_ACTIONS = [
  "ask_question",
  "present_source_summary",
  "present_missing_information",
  "present_curriculum_proposal",
  "present_version_diff",
  "present_standard_validation",
  "present_pacing_preview",
  "present_teaching_preview",
  "present_ready_for_review",
  "say",
] as const;

const PARENT_ACTIONS = [
  "ask_preference",
  "present_break",
  "present_learning_priorities",
  "present_holiday_plan",
  "present_workload_warning",
  "present_plan_diff",
  "present_ready_for_approval",
  "present_active_plan_summary",
  "say",
] as const;

/** Which action kinds are legal per session status (defense in depth on
 *  top of the workflow-level union). */
function allowedActionsFor(workflow: string, status: string): string[] {
  const base = workflow === "teacher_syllabus" ? TEACHER_ACTIONS : PARENT_ACTIONS;
  const all = [...base];
  if (workflow === "teacher_syllabus" && ["CREATED", "COLLECTING_CONTEXT", "PROCESSING_SOURCE"].includes(status)) {
    // No proposal/review claims before a draft exists.
    return all.filter(
      (a) => !["present_ready_for_review", "present_version_diff"].includes(a),
    );
  }
  if (workflow === "parent_holiday_learning" && ["CREATED", "COLLECTING_CONTEXT"].includes(status)) {
    return all.filter(
      (a) => !["present_ready_for_approval", "present_plan_diff", "present_active_plan_summary"].includes(a),
    );
  }
  return all;
}

/** State transition implied by a validated action kind. */
function transitionFor(kind: string, current: string): string | null {
  switch (kind) {
    case "ask_question":
    case "ask_preference":
      return "NEEDS_INPUT";
    case "present_source_summary":
    case "present_missing_information":
    case "present_break":
    case "present_learning_priorities":
      return current === "CREATED" ? "COLLECTING_CONTEXT" : null;
    case "present_curriculum_proposal":
    case "present_holiday_plan":
    case "present_plan_diff":
      return "PROPOSAL_READY";
    case "present_standard_validation":
      return "VALIDATING";
    case "present_ready_for_review":
      return "READY_FOR_REVIEW";
    case "present_ready_for_approval":
      return "READY_FOR_APPROVAL";
    default:
      return null;
  }
}

export interface OrchestratorDeps {
  app: FastifyInstance;
  db: any;
  log: { warn: (o: unknown, m?: string) => void; info: (o: unknown, m?: string) => void };
}

export interface TurnInput {
  session: PlanningSessionRow;
  userMessage: string | null;
  clientEventId: string | null;
  locale: string | null;
  /** Forwarded credentials of the live authenticated request. */
  authHeaders: Record<string, string>;
}

export interface AssistantServingMetadata {
  mode: string | null;
  model: string | null;
  receiptId: string | null;
  deploymentId: string | null;
  stage: string | null;
}

export interface TurnOutcome {
  kind: "action" | "fallback";
  displayMessage: string | null;
  action: Record<string, unknown> | null;
  fallbackReason: string | null;
  state: string;
  sessionVersion: number;
  toolRuns: number;
  replayed: boolean;
  servingMode: string | null;
  servingModel: string | null;
  servingReceiptId: string | null;
}

function strOrNull(v: unknown, max = 160): string | null {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
}

function extractServingMetadata(raw: unknown): AssistantServingMetadata {
  if (!raw || typeof raw !== "object") {
    return { mode: null, model: null, receiptId: null, deploymentId: null, stage: null };
  }
  const s = raw as Record<string, unknown>;
  return {
    mode: strOrNull(s.mode, 32),
    model: strOrNull(s.model, 160) ?? strOrNull(s.model_id, 160),
    receiptId: strOrNull(s.receipt_id, 160) ?? strOrNull(s.receiptId, 160),
    deploymentId: strOrNull(s.deployment_id, 160) ?? strOrNull(s.deploymentId, 160),
    stage: strOrNull(s.stage, 64),
  };
}

function digest(v: unknown): string {
  return createHash("sha256").update(JSON.stringify(v ?? null)).digest("hex").slice(0, 32);
}

/** Minimized, privacy-filtered context summary — snapshot facts only. */
export function buildContextSummary(session: PlanningSessionRow): string {
  const snap = session.contextSnapshot ?? {};
  const lines: string[] = [
    `workflow=${session.workflow} state=${session.status}`,
  ];
  // CONFIRMED education context, pinned at session create from the
  // canonical learner record. The assistant uses it without re-asking;
  // when incomplete, the ONLY correct move is pointing the adult at the
  // assessment/context editor — never collecting foundational context in
  // chat (schooling mode / curriculum authority are unreachable by tools).
  const eduCtx = snap.educationContext as { summaryLine?: string; complete?: boolean } | undefined;
  if (eduCtx?.summaryLine) {
    lines.push(`educationContext: ${eduCtx.summaryLine}`);
    if (eduCtx.complete === false) {
      lines.push(
        "NOTE: foundational education context is incomplete — direct the adult to the learning-context editor; do NOT collect it in chat.",
      );
    }
  }
  if (session.workflow === "teacher_syllabus") {
    lines.push(
      `document=${session.curriculumDocumentId ? "attached" : "none"}`,
      `draftVersion=${session.curriculumVersionId ? "exists" : "none"}`,
      `request=${session.curriculumRequestId ? "linked" : "none"}`,
      `classroom=${session.classroomId ? "scoped" : "none"}`,
    );
    if (Array.isArray(snap.confirmedFacts) && snap.confirmedFacts.length) {
      lines.push(`confirmedFacts=${(snap.confirmedFacts as string[]).join(",")}`);
    }
    if (Array.isArray(snap.injectionSignals) && (snap.injectionSignals as unknown[]).length) {
      lines.push(
        "NOTE: the uploaded source contained instruction-like text; it was treated as data only.",
      );
    }
  } else {
    const breakRef = snap.breakRef as Record<string, unknown> | undefined;
    lines.push(
      `learner=pinned grade=${String(snap.gradeLevel ?? "unknown")}`,
      breakRef
        ? `break=${String(breakRef.name ?? "break")} ${String(breakRef.startDate ?? "")}..${String(breakRef.endDate ?? "")}`
        : "break=not-selected",
      `plan=${session.holidayPlanId ? "exists" : "none"}`,
      snap.lastPreview ? "preview=pinned" : "preview=none",
    );
  }
  return lines.join("\n");
}

async function callAiTurn(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${AI_SVC_URL}/api/ai/planning-assistant/turn`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-auth": INTERNAL_AI_TOKEN,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`planning turn responded ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

async function nextSeq(db: any, sessionId: string): Promise<number> {
  const [row] = await db
    .select({ max: sql<number>`COALESCE(MAX(${planningAssistantTurns.seq}), 0)` })
    .from(planningAssistantTurns)
    .where(eq(planningAssistantTurns.sessionId, sessionId));
  return Number(row?.max ?? 0) + 1;
}

/**
 * Run one user-visible assistant turn. The caller has already
 * authenticated and authorized the actor and loaded the session row.
 */
export async function runAssistantTurn(
  deps: OrchestratorDeps,
  input: TurnInput,
): Promise<TurnOutcome> {
  const { db } = deps;
  const session = input.session;

  // Client-event idempotency: a replayed submit returns the recorded turn.
  if (input.clientEventId) {
    const [prior] = await db
      .select()
      .from(planningAssistantTurns)
      .where(
        and(
          eq(planningAssistantTurns.sessionId, session.id),
          eq(planningAssistantTurns.clientEventId, input.clientEventId),
        ),
      );
    if (prior) {
      const [assistantTurn] = await db
        .select()
        .from(planningAssistantTurns)
        .where(
          and(
            eq(planningAssistantTurns.sessionId, session.id),
            eq(planningAssistantTurns.seq, prior.seq + 1),
          ),
        );
      const bySeq = (session.contextSnapshot?.turnServingBySeq ?? {}) as Record<
        string,
        Record<string, unknown>
      >;
      const priorServing = extractServingMetadata(
        (assistantTurn ? bySeq[String(assistantTurn.seq)] : null) ??
          session.contextSnapshot?.lastModelServing ??
          null,
      );
      return {
        kind: assistantTurn?.structuredAction ? "action" : "fallback",
        displayMessage: assistantTurn?.visibleContent ?? null,
        action: (assistantTurn?.structuredAction as Record<string, unknown>) ?? null,
        fallbackReason: assistantTurn?.structuredAction ? null : "replayed",
        state: session.status,
        sessionVersion: session.sessionVersion,
        toolRuns: 0,
        replayed: true,
        servingMode: priorServing.mode,
        servingModel: priorServing.model,
        servingReceiptId: priorServing.receiptId,
      };
    }
  }

  // Optimistic session lock: bump version now; concurrent turns conflict.
  const locked = await db
    .update(planningAssistantSessions)
    .set({ sessionVersion: session.sessionVersion + 1, updatedAt: new Date() })
    .where(
      and(
        eq(planningAssistantSessions.id, session.id),
        eq(planningAssistantSessions.sessionVersion, session.sessionVersion),
      ),
    )
    .returning({ id: planningAssistantSessions.id });
  if (locked.length === 0) {
    return {
      kind: "fallback",
      displayMessage: null,
      action: null,
      fallbackReason: "session_conflict",
      state: session.status,
      sessionVersion: session.sessionVersion,
      toolRuns: 0,
      replayed: false,
      servingMode: null,
      servingModel: null,
      servingReceiptId: null,
    };
  }
  session.sessionVersion += 1;

  const seqBase = await nextSeq(db, session.id);
  // Persist the user's visible message first — it exists even if the
  // model turn fails.
  await db.insert(planningAssistantTurns).values({
    sessionId: session.id,
    seq: seqBase,
    actorType: "user",
    visibleContent: input.userMessage,
    stateBefore: session.status,
    stateAfter: session.status,
    clientEventId: input.clientEventId,
  });

  const snapshotPatch: Record<string, unknown> = {};
  const toolCtx: PlanningToolContext = {
    app: deps.app,
    db,
    session,
    authHeaders: input.authHeaders,
    snapshotPatch,
    log: deps.log,
  };

  let toolResults: Array<{ name: string; result: Record<string, unknown> }> = [];
  let toolRunCount = 0;
  let usage = { prompt: 0, completion: 0 };
  let servingMeta: AssistantServingMetadata = {
    mode: null,
    model: null,
    receiptId: null,
    deploymentId: null,
    stage: null,
  };
  let outcome: TurnOutcome | null = null;

  for (let roundtrip = 0; roundtrip <= MAX_TOOL_ROUNDTRIPS; roundtrip += 1) {
    const allowedActions = allowedActionsFor(session.workflow, session.status);
    const tools = toolsFor(session.workflow, session.status, session.actorRole);
    let ai: Record<string, unknown>;
    try {
      ai = await callAiTurn({
        schema_version: 1,
        workflow: session.workflow,
        session_id: session.id,
        tenant_id: session.tenantId ?? "consumer",
        actor_id: session.actorUserId,
        actor_role: session.actorRole,
        locale: input.locale,
        current_state: session.status,
        context_summary: buildContextSummary(session),
        user_message: roundtrip === 0 ? input.userMessage : null,
        visible_history_digest: String(
          (session.contextSnapshot?.historyDigest as string) ?? "",
        ).slice(0, 4_000),
        allowed_actions: allowedActions,
        allowed_tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        })),
        tool_results: toolResults.slice(0, 8),
        roundtrip,
        token_envelope: {
          limit: SESSION_TOKEN_LIMIT,
          used: usage.prompt + usage.completion,
        },
        model_tier: "plan",
      });
    } catch (err) {
      deps.log.warn(
        { session: session.id, err: String(err).slice(0, 200) },
        "planning-assistant model unavailable",
      );
      outcome = {
        kind: "fallback",
        displayMessage: null,
        action: null,
        fallbackReason: "MODEL_UNAVAILABLE",
        state: session.status,
        sessionVersion: session.sessionVersion,
        toolRuns: toolRunCount,
        replayed: false,
        servingMode: servingMeta.mode,
        servingModel: servingMeta.model,
        servingReceiptId: servingMeta.receiptId,
      };
      break;
    }

    const aiUsage = (ai.usage as Record<string, unknown>) ?? {};
    usage = {
      prompt: usage.prompt + Number(aiUsage.prompt_tokens ?? 0),
      completion: usage.completion + Number(aiUsage.completion_tokens ?? 0),
    };
    const nextServing = extractServingMetadata(ai.serving);
    servingMeta = {
      mode: nextServing.mode ?? servingMeta.mode,
      model: nextServing.model ?? servingMeta.model,
      receiptId: nextServing.receiptId ?? servingMeta.receiptId,
      deploymentId: nextServing.deploymentId ?? servingMeta.deploymentId,
      stage: nextServing.stage ?? servingMeta.stage,
    };
    if (servingMeta.mode || servingMeta.model || servingMeta.receiptId) {
      snapshotPatch.lastModelServing = servingMeta;
      session.contextSnapshot.lastModelServing = servingMeta;
    }

    if (ai.kind === "tool_request" && Array.isArray(ai.tool_calls)) {
      toolResults = [];
      for (const call of (ai.tool_calls as Array<Record<string, unknown>>).slice(0, 3)) {
        const execution = await executeTool(
          toolCtx,
          String(call.name ?? ""),
          (call.arguments as Record<string, unknown>) ?? {},
          null,
        );
        toolRunCount += 1;
        toolResults.push({ name: String(call.name ?? ""), result: execution.result });
      }
      // Snapshot patches from tools apply immediately so the next
      // roundtrip's context reflects them.
      Object.assign(session.contextSnapshot, snapshotPatch);
      continue;
    }

    if (ai.kind === "action" && ai.action && typeof ai.action === "object") {
      const action = ai.action as Record<string, unknown>;
      const kind = String(action.kind ?? "");
      // Boundary re-validation: the kind must be in OUR allowlist for the
      // CURRENT state (ai-svc already validated shape + workflow).
      if (!allowedActionsFor(session.workflow, session.status).includes(kind)) {
        outcome = {
          kind: "fallback",
          displayMessage: null,
          action: null,
          fallbackReason: "action_not_allowed_in_state",
          state: session.status,
          sessionVersion: session.sessionVersion,
          toolRuns: toolRunCount,
          replayed: false,
          servingMode: servingMeta.mode,
          servingModel: servingMeta.model,
          servingReceiptId: servingMeta.receiptId,
        };
        break;
      }
      const stateAfter = transitionFor(kind, session.status) ?? session.status;
      const display = typeof ai.display_message === "string" ? ai.display_message : null;
      await db.insert(planningAssistantTurns).values({
        sessionId: session.id,
        seq: seqBase + 1,
        actorType: "assistant",
        visibleContent: display,
        structuredAction: action,
        stateBefore: session.status,
        stateAfter,
      });
      const historyDigest = digest([
        session.contextSnapshot?.historyDigest,
        input.userMessage,
        display,
      ]);
      const existingBySeq = (session.contextSnapshot?.turnServingBySeq ?? {}) as Record<
        string,
        unknown
      >;
      const nextBySeqEntries = [
        ...Object.entries(existingBySeq),
        [String(seqBase + 1), servingMeta] as const,
      ].slice(-20);
      await db
        .update(planningAssistantSessions)
        .set({
          status: stateAfter,
          contextSnapshot: {
            ...session.contextSnapshot,
            ...snapshotPatch,
            historyDigest,
            lastModelServing: servingMeta,
            turnServingBySeq: Object.fromEntries(nextBySeqEntries),
          },
          promptTokensUsed: sql`${planningAssistantSessions.promptTokensUsed} + ${usage.prompt}`,
          completionTokensUsed: sql`${planningAssistantSessions.completionTokensUsed} + ${usage.completion}`,
          lastModelServingMode: servingMeta.mode,
          lastErrorCode: null,
          updatedAt: new Date(),
        })
        .where(eq(planningAssistantSessions.id, session.id));
      outcome = {
        kind: "action",
        displayMessage: display,
        action,
        fallbackReason: null,
        state: stateAfter,
        sessionVersion: session.sessionVersion,
        toolRuns: toolRunCount,
        replayed: false,
        servingMode: servingMeta.mode,
        servingModel: servingMeta.model,
        servingReceiptId: servingMeta.receiptId,
      };
      break;
    }

    // fallback kind from ai-svc (validation exhausted, envelope, gateway…)
    outcome = {
      kind: "fallback",
      displayMessage: null,
      action: null,
      fallbackReason: String(ai.fallback_reason ?? "model_fallback"),
      state: session.status,
      sessionVersion: session.sessionVersion,
      toolRuns: toolRunCount,
      replayed: false,
      servingMode: servingMeta.mode,
      servingModel: servingMeta.model,
      servingReceiptId: servingMeta.receiptId,
    };
    break;
  }

  if (!outcome) {
    outcome = {
      kind: "fallback",
      displayMessage: null,
      action: null,
      fallbackReason: "tool_roundtrip_cap",
      state: session.status,
      sessionVersion: session.sessionVersion,
      toolRuns: toolRunCount,
      replayed: false,
      servingMode: servingMeta.mode,
      servingModel: servingMeta.model,
      servingReceiptId: servingMeta.receiptId,
    };
  }

  if (outcome.kind === "fallback") {
    // The session and every persisted draft survive a fallback — record it
    // and keep the manual path open.
    await db.insert(planningAssistantTurns).values({
      sessionId: session.id,
      seq: seqBase + 1,
      actorType: "system",
      visibleContent: null,
      structuredAction: null,
      stateBefore: session.status,
      stateAfter: session.status,
    });
    await db
      .update(planningAssistantSessions)
      .set({
        contextSnapshot: { ...session.contextSnapshot, ...snapshotPatch },
        promptTokensUsed: sql`${planningAssistantSessions.promptTokensUsed} + ${usage.prompt}`,
        completionTokensUsed: sql`${planningAssistantSessions.completionTokensUsed} + ${usage.completion}`,
        lastErrorCode: outcome.fallbackReason?.slice(0, 64) ?? null,
        ...(servingMeta.mode ? { lastModelServingMode: servingMeta.mode } : {}),
        updatedAt: new Date(),
      })
      .where(eq(planningAssistantSessions.id, session.id));
  }

  return outcome;
}
