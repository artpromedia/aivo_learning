/**
 * Planning Assistant — the ONE server-owned tool registry (WS6).
 *
 * Every tool the assistant can request lives here as a typed definition:
 * name, workflow, allowed states, allowed roles, tool class, arg
 * validation, timeout, idempotency, redaction, and a handler. The model
 * supplies only a NAME and small validated arguments; identity and scope
 * (tenant, actor, learner, document, version, plan) always come from the
 * SESSION ROW, never from model output.
 *
 * Mutability policy is structural: only `read` and `draft_write` classes
 * exist here. publish/approve/activate/complete/mastery/grade/diagnosis/
 * IEP/LMS-write/tenant-change operations have NO definition and cannot be
 * registered — `registerTool` refuses any name on the prohibited list
 * (mirrors @aivo/aivo-intelligence-contracts
 * PLANNING_ASSISTANT_PROHIBITED_OPERATIONS), and the release gate
 * re-asserts the absence statically.
 *
 * Reuse discipline: handlers that mutate or read domain state prefer
 * Fastify SELF-INJECTION of the existing authenticated routes (the exact
 * same plane the manual UI uses — auth, validation, rate limits, audits
 * all rerun), with the actor's own forwarded credentials. A tool can
 * therefore never do more than the signed-in human could do by hand.
 */

import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { planningAssistantToolRuns } from "@aivo/db";
import { recordAssistantToolRun } from "./metrics.js";

export const PROHIBITED_OPERATIONS: readonly string[] = [
  "publish_curriculum",
  "archive_curriculum",
  "end_assignment",
  "change_teacher_relationship",
  "change_tenant",
  "write_to_lms",
  "approve_holiday_plan",
  "activate_holiday_plan",
  "mark_activity_complete",
  "change_mastery",
  "change_curriculum_published_state",
  "alter_due_assignment",
  "submit_to_lms",
  "change_grade",
  "change_diagnosis",
  "change_iep",
  "change_schooling_mode",
  "set_education_context",
  "confirm_affiliation",
];

export type PlanningWorkflowId = "teacher_syllabus" | "parent_holiday_learning";
export type PlanningToolClass = "read" | "draft_write";

export interface PlanningSessionRow {
  id: string;
  tenantId: string | null;
  actorUserId: string;
  actorRole: string;
  workflow: PlanningWorkflowId;
  learnerId: string | null;
  classroomId: string | null;
  curriculumRequestId: string | null;
  curriculumDocumentId: string | null;
  curriculumVersionId: string | null;
  holidayPlanId: string | null;
  status: string;
  contextSnapshot: Record<string, unknown>;
  sessionVersion: number;
}

export interface PlanningToolContext {
  app: FastifyInstance;
  db: any;
  session: PlanningSessionRow;
  /** Forwarded credentials of the LIVE authenticated request. */
  authHeaders: Record<string, string>;
  /** Patch applied to the session's context snapshot after a run. */
  snapshotPatch: Record<string, unknown>;
  log: { warn: (o: unknown, msg?: string) => void; info: (o: unknown, msg?: string) => void };
}

export type ArgValidation =
  | { ok: true; args: Record<string, unknown> }
  | { ok: false; error: string };

export interface PlanningToolDefinition {
  name: string;
  workflow: PlanningWorkflowId;
  toolClass: PlanningToolClass;
  /** Session statuses the tool may run in. */
  allowedStates: readonly string[];
  allowedRoles: readonly string[];
  /** Model-facing description + JSON-schema parameters. */
  description: string;
  parameters: Record<string, unknown>;
  timeoutMs: number;
  /** Idempotent tools replay their recorded result on a repeated key. */
  idempotent: boolean;
  auditEvent: string;
  validateArgs(args: Record<string, unknown>): ArgValidation;
  /** Bound + redact the result for storage AND for the model. */
  redact(result: Record<string, unknown>): Record<string, unknown>;
  handler(
    ctx: PlanningToolContext,
    args: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
}

const TOOL_HANDLERS = new Map<string, PlanningToolDefinition>();

export function registerTool(def: PlanningToolDefinition): void {
  if (PROHIBITED_OPERATIONS.includes(def.name)) {
    throw new Error(
      `planning-assistant tool registry: "${def.name}" is a prohibited operation and can never be registered`,
    );
  }
  if (TOOL_HANDLERS.has(def.name)) {
    throw new Error(`planning-assistant tool registry: duplicate tool "${def.name}"`);
  }
  TOOL_HANDLERS.set(def.name, def);
}

export function getTool(name: string): PlanningToolDefinition | null {
  return TOOL_HANDLERS.get(name) ?? null;
}

export function allTools(): PlanningToolDefinition[] {
  return [...TOOL_HANDLERS.values()];
}

/** The tools legal for (workflow, state, role) — what the model is shown. */
export function toolsFor(
  workflow: PlanningWorkflowId,
  state: string,
  role: string,
): PlanningToolDefinition[] {
  return allTools().filter(
    (t) =>
      t.workflow === workflow &&
      t.allowedStates.includes(state) &&
      t.allowedRoles.includes(role),
  );
}

export function digestOf(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(value ?? null))
    .digest("hex");
}

/** Bound any JSON payload for storage/prompt (drops beyond ~6KB). */
export function boundJson(
  value: Record<string, unknown>,
  maxChars = 6_000,
): Record<string, unknown> {
  const s = JSON.stringify(value);
  if (s.length <= maxChars) return value;
  return {
    truncated: true,
    bytes: s.length,
    preview: s.slice(0, maxChars),
  };
}

export interface ToolExecution {
  ok: boolean;
  replayed: boolean;
  /** The redacted, bounded result surfaced to the model. */
  result: Record<string, unknown>;
  errorCode: string | null;
  toolRunId: string | null;
}

/**
 * Execute one tool call server-side with allowlisting, arg validation,
 * idempotency, timeout, redaction, and a durable tool-run receipt.
 * NEVER throws — every failure is a typed result the loop can relay.
 */
export async function executeTool(
  ctx: PlanningToolContext,
  name: string,
  rawArgs: Record<string, unknown>,
  turnId: string | null,
): Promise<ToolExecution> {
  const tool = getTool(name);
  const fail = (errorCode: string, message: string): ToolExecution => {
    // Pre-execution refusal (unknown/wrong-workflow/state/role/args).
    recordAssistantToolRun(ctx.session.workflow, "refused");
    return {
      ok: false,
      replayed: false,
      result: { error: errorCode, message },
      errorCode,
      toolRunId: null,
    };
  };

  if (!tool) return fail("unknown_tool", `tool "${name}" does not exist`);
  if (tool.workflow !== ctx.session.workflow) {
    return fail("wrong_workflow", `tool "${name}" belongs to ${tool.workflow}`);
  }
  if (!tool.allowedStates.includes(ctx.session.status)) {
    return fail(
      "state_not_allowed",
      `tool "${name}" is not available in state ${ctx.session.status}`,
    );
  }
  if (!tool.allowedRoles.includes(ctx.session.actorRole)) {
    return fail("role_not_allowed", `tool "${name}" is not available to this role`);
  }
  const validated = tool.validateArgs(rawArgs ?? {});
  if (!validated.ok) return fail("invalid_arguments", validated.error);

  const inputDigest = digestOf({ name, args: validated.args });
  const idemKey = tool.idempotent
    ? `${name}|${inputDigest}|v${ctx.session.sessionVersion}`
    : null;

  if (idemKey) {
    const [prior] = await ctx.db.select()
      .from(planningAssistantToolRuns)
      .where(
        and(
          eq(planningAssistantToolRuns.sessionId, ctx.session.id),
          eq(planningAssistantToolRuns.idempotencyKey, idemKey),
        ),
      );
    if (prior && prior.status === "succeeded") {
      await ctx.db.update(planningAssistantToolRuns)
        .set({ status: "replayed" })
        .where(eq(planningAssistantToolRuns.id, prior.id));
      recordAssistantToolRun(ctx.session.workflow, "replayed");
      return {
        ok: true,
        replayed: true,
        result: (prior.redactedOutput ?? {}) as Record<string, unknown>,
        errorCode: null,
        toolRunId: prior.id,
      };
    }
  }

  const [run] = await ctx.db.insert(planningAssistantToolRuns)
    .values({
      sessionId: ctx.session.id,
      turnId,
      toolName: name,
      toolClass: tool.toolClass,
      inputDigest,
      redactedInput: boundJson(validated.args, 2_000),
      idempotencyKey: idemKey,
      status: "running",
    })
    .returning({ id: planningAssistantToolRuns.id });

  try {
    const raw = await Promise.race([
      tool.handler(ctx, validated.args),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("tool_timeout")), tool.timeoutMs),
      ),
    ]);
    const redacted = boundJson(tool.redact(raw));
    await ctx.db.update(planningAssistantToolRuns)
      .set({
        status: "succeeded",
        outputDigest: digestOf(redacted),
        redactedOutput: redacted,
        completedAt: new Date(),
      })
      .where(eq(planningAssistantToolRuns.id, run.id));
    recordAssistantToolRun(ctx.session.workflow, "succeeded");
    return { ok: true, replayed: false, result: redacted, errorCode: null, toolRunId: run.id };
  } catch (err) {
    const errorCode =
      err instanceof Error && err.message === "tool_timeout" ? "tool_timeout" : "tool_failed";
    ctx.log.warn(
      { tool: name, session: ctx.session.id, errorCode, message: String(err).slice(0, 200) },
      "planning-assistant tool failed",
    );
    await ctx.db.update(planningAssistantToolRuns)
      .set({ status: "failed", errorCode, completedAt: new Date() })
      .where(eq(planningAssistantToolRuns.id, run.id));
    recordAssistantToolRun(ctx.session.workflow, "failed");
    // A failed tool result is EXPLICIT — the model is told it produced
    // nothing and must never act as if it succeeded (prompt policy).
    return {
      ok: false,
      replayed: false,
      result: { error: errorCode, message: `tool "${name}" failed` },
      errorCode,
      toolRunId: run.id,
    };
  }
}

/** Self-inject an existing authenticated family-svc route (the manual
 *  plane) with the live actor's forwarded credentials. */
export async function selfInject(
  ctx: PlanningToolContext,
  method: "GET" | "POST" | "PUT" | "PATCH",
  url: string,
  payload?: unknown,
): Promise<{ status: number; body: any }> {
  const res = await ctx.app.inject({
    method,
    url,
    headers: {
      ...ctx.authHeaders,
      ...(payload !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(payload !== undefined ? { payload: JSON.stringify(payload) } : {}),
  });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = { raw: res.body?.slice(0, 500) ?? null };
  }
  return { status: res.statusCode, body };
}
