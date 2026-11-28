/**
 * CR-F — the solution reveal action of the Homework Helper. The rules live in
 * ../lib/homework-solution-reveal.ts; this file is authorization, the same
 * gates the message route applies, the transaction around each decision and
 * the call to ai-svc.
 *
 *   POST /api/tutors/homework/session/:sessionId/solution-reveal
 *     Show the worked solution of ONE item of the session's assignment. It is
 *     accepted only when the service's own records say the learner submitted
 *     their own attempt on that question and used all the hints for it. It is
 *     never reached from the message route: a chat message that asks for the
 *     answer gets the Socratic reply, eligible or not.
 *
 * Order of one request (nothing is charged, stored or generated before the
 * step that needs it). LJ-D3: after a stored reveal is returned (4), a
 * learner whose parent or teacher has not turned the reveal on is refused
 * with 409 `solution_reveal_off` before anything else; it is off by default.
 *
 *   1. the caller's write authority over the session, exactly as the message
 *      route decides it (the learner, the owning parent, an audited admin);
 *   2. the session is open and the assignment is not cancelled;
 *   3. the item exists; its question is confirmed and is the one the client
 *      is showing (C18's 409 `unconfirmed_question` / `stale_question_revision`);
 *   4. a reveal already on record for this question is returned as stored
 *      (`replayed: true`): it is never generated twice and never charged twice;
 *   5. eligibility, from stored rows (409 `solution_reveal_not_eligible`);
 *   6. the Homework Helper meter, exactly as for a helper turn;
 *   7. the governed learner profile (consent and authority), as for a turn;
 *   8. a reservation under the row lock of every session this learner has on
 *      the assignment, where eligibility is checked again;
 *   9. ai-svc generates and checks the solution; this service checks what
 *      comes back on its own;
 *  10. the reveal is recorded under the same lock: the record on the session
 *      and the solution text as its own transcript turn. An audit event
 *      carries ids and codes.
 *
 * A reveal that could not be made (the model is unavailable, a safety or
 * privacy refusal, an operator restriction) releases its reservation and
 * records nothing: the learner's eligibility is untouched.
 *
 * Registered by registerHomeworkRoutes (./homework.ts), which passes its own
 * authentication and learner-access helpers.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, eq } from "drizzle-orm";
import { homeworkAssignments, homeworkSessions, learners } from "@aivo/db";
import type { JWTPayload } from "@aivo/security";
import type { SubjectInstructionalContext } from "@aivo/aivo-intelligence-contracts";
import { createCounter, createLogger } from "@aivo/observability";
import { emitTutorAudit } from "../lib/audit.js";
import { holdUntilDiscoveryReleased } from "../lib/discovery-release.js";
import { fetchBrainContextDetailed, homeworkFunctioningLevel, homeworkProfileStateOf } from "../lib/brain.js";
import { chargeHomeworkHelperTurn, type HomeworkHelperUsageView } from "../lib/homework-helper-gate.js";
import { buildHomeworkLearnerContext } from "../lib/homework-learner-context.js";
import { governedRefusal, resolveGovernedInstructionalContext } from "../lib/instructional-context.js";
import {
  SOLUTION_REVEAL_CONTRACT,
  SOLUTION_REVEAL_REQUIREMENT_ENV,
  SOLUTION_SCHEMA_VERSION,
  findSolutionReveal,
  meetsSolutionRevealRequirement,
  newSolutionRevealReservation,
  readUpstreamSolution,
  revealedSolutionView,
  solutionAnswerKind,
  solutionDigest,
  solutionGroundTruth,
  solutionPriorAnswer,
  solutionRevealItemStatus,
  solutionRevealLogFields,
  solutionRevealRecordsOf,
  solutionRevealRequirement,
  solutionRevealTurn,
  withSolutionRevealRecord,
  withoutSolutionRevealRecord,
  type CheckedSolution,
  type RevealedSolutionView,
  type SolutionRevealRecord,
  type SolutionRevealSessionRow,
} from "../lib/homework-solution-reveal.js";
import { homeworkActor, homeworkTurnGate, loadHomeworkRecognition, recognitionItem } from "../lib/homework-work.js";
import { loadHomeworkRevealPolicy } from "../lib/homework-reveal-policy.js";
import { namedResponseLanguage, responseLanguageField } from "../lib/response-language.js";
import { tutorsHomeworkSessionBySessionIdSolutionRevealSchema } from "./schemas.js";

const logger = createLogger("tutor-svc.homework-solution");
/** One number as a final answer states it: an integer, a decimal or a fraction. */
const NUMBER_RE = /-?\d+(?:\.\d+)?(?:\/\d+)?/g;
const revealTotal = createCounter("aivo_homework_solution_reveal_total", ["outcome", "verification"]);

/** One resolved item of the assignment, with its server-held key. */
export interface SolutionRevealItem {
  itemNumber: string;
  text: string;
  expectedAnswer?: string | null;
  /** Where the stored key came from (`expected_answer_source` of the stored row), when the row says. */
  expectedAnswerSource?: string | null;
  choices?: readonly string[] | null;
}

/** The homework routes' own helpers, passed in so access and upstream calls are decided in one place. */
export interface HomeworkSolutionRouteDeps {
  extractAuth(request: FastifyRequest): Promise<JWTPayload | null>;
  verifyLearnerOwnership(db: any, learnerId: string, authUser: JWTPayload, request: FastifyRequest): Promise<"allowed" | "denied" | "audit_unavailable">;
  sendAuditUnavailable(reply: FastifyReply): unknown;
  aiSvcUrl: string;
  internalAiToken: string;
  /** The persona used when the assignment's subject has no tutor of its own. */
  generalPersonaSku: string;
  /** The stored item of an assignment, as the message route resolves it. */
  resolveItem(assignment: any, itemNumber: unknown): SolutionRevealItem | null;
  validItemNumbers(assignment: any): string[];
  /** The subject key the learner context and the governed profile are resolved for. */
  focusSubject(assignment: any): string;
  loadInstructionLanguage(db: any, learnerId: string): Promise<string | null>;
  /** responsible-ai-svc, under the solution context (the homework-integrity evaluator does not apply to a reveal). */
  evaluateResponsibleAi(input: { learnerId: string; inputSummary: string; output: unknown; contextType: string }): Promise<{ outcome: string; severity?: string }>;
  /**
   * The deterministic math verifier (math-recognizer-svc), when it is
   * enabled: is `finalAnswer` equivalent to `expectedAnswer`? `undefined`
   * when the verifier is off, unreachable or cannot tell.
   */
  verifyMathAnswer(input: { learnerId: string; prompt: string; finalAnswer: string; expectedAnswer: string }): Promise<boolean | undefined>;
  /** The reviewed line served in place of content a safety policy denied. */
  safetyLine: string;
}

/** The learner-facing lines of this route's refusals. Neutral: none says which condition is missing. */
export const SOLUTION_REVEAL_MESSAGES = {
  notEligible: "Keep going. Try the next step, and ask for a hint if you get stuck.",
  /** LJ-D3: the reveal is off for this learner (the default). */
  off: "Worked solutions are turned off. Keep going, and ask for a hint if you get stuck.",
  inProgress: "Your solution is on its way. Try again in a moment.",
  unavailable: "The solution isn't ready right now. Try again in a moment.",
  verificationRequired: "A checked solution isn't ready yet. Try again in a moment.",
} as const;

async function loadRows(q: any, assignmentId: string, learnerId: string, lock: boolean): Promise<Array<SolutionRevealSessionRow & { endedAt: unknown }>> {
  const query = q
    .select({ id: homeworkSessions.id, messages: homeworkSessions.messages, runtimeState: homeworkSessions.runtimeState, endedAt: homeworkSessions.endedAt })
    .from(homeworkSessions)
    .where(and(eq(homeworkSessions.homeworkAssignmentId, assignmentId), eq(homeworkSessions.learnerId, learnerId)))
    .orderBy(homeworkSessions.id);
  return lock ? query.for("update") : query;
}

/** The session rows of one learner on one assignment (the reveal's evidence and records). Unlocked. */
export function loadSolutionRevealRows(db: any, assignmentId: string, learnerId: string): Promise<SolutionRevealSessionRow[]> {
  return loadRows(db, assignmentId, learnerId, false);
}

const revealBody = (view: RevealedSolutionView, replayed: boolean) => ({
  solutionReveal: {
    contract: SOLUTION_REVEAL_CONTRACT,
    itemNumber: view.itemNumber,
    itemId: view.itemId,
    questionRevision: view.questionRevision,
    state: "revealed" as const,
    available: false,
    replayed,
    revealed: view,
  },
});

export function registerHomeworkSolutionRoutes(app: FastifyInstance, db: any, deps: HomeworkSolutionRouteDeps) {
  app.post(
    "/api/tutors/homework/session/:sessionId/solution-reveal",
    { schema: tutorsHomeworkSessionBySessionIdSolutionRevealSchema },
    async (request, reply) => {
      const authUser = await deps.extractAuth(request);
      if (!authUser) return reply.code(401).send({ error: "Authentication required" });
      const { sessionId } = request.params as { sessionId: string };
      const body = (request.body ?? {}) as { itemNumber?: string | number; questionRevision?: number; questionId?: string; locale?: string };
      if (body.itemNumber === undefined || body.itemNumber === null || String(body.itemNumber).trim() === "") {
        return reply.code(400).send({ error: "itemNumber is required", code: "invalid_solution_reveal_request" });
      }
      const itemNumber = String(body.itemNumber);

      const [session] = await db.select().from(homeworkSessions).where(eq(homeworkSessions.id, sessionId));
      if (!session) return reply.code(404).send({ error: "Session not found" });
      const ownership = await deps.verifyLearnerOwnership(db, session.learnerId, authUser, request);
      if (ownership === "audit_unavailable") return deps.sendAuditUnavailable(reply as FastifyReply);
      if (ownership !== "allowed") {
        return reply.code(403).send({ error: "You do not have access to this session", code: "learner_access_denied" });
      }
      // Discovery release, before a stored reveal is returned, the meter or any generation.
      if (await holdUntilDiscoveryReleased(db, reply as FastifyReply, session.learnerId)) return;
      const completed = () => reply.code(409).send({ error: "Homework session is already completed", code: "session_already_completed" });
      if (session.endedAt) return completed();
      const [assignment] = await db.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, session.homeworkAssignmentId));
      if (!assignment) return reply.code(404).send({ error: "Assignment not found" });
      if (assignment.status === "CANCELLED") {
        return reply.code(409).send({ error: "Homework assignment was cancelled", code: "assignment_cancelled" });
      }
      const learnerId: string = session.learnerId;
      const assignmentId: string = assignment.id;

      const item = deps.resolveItem(assignment, itemNumber);
      if (!item) {
        return reply.code(422).send({
          error: "Selected problem number does not exist on this assignment",
          code: "invalid_problem_number",
          validProblemNumbers: deps.validItemNumbers(assignment),
        });
      }

      // C18: the question is confirmed, and it is the one the client is showing.
      const questionClaim = {
        ...(typeof body.questionId === "string" ? { questionId: body.questionId } : {}),
        ...(typeof body.questionRevision === "number" ? { questionRevision: body.questionRevision } : {}),
      };
      const gateOf = (recognition: Awaited<ReturnType<typeof loadHomeworkRecognition>>, runtimeState: unknown) =>
        homeworkTurnGate(recognition, { sessionId, runtimeState, itemNumber, body: questionClaim }).refusal;
      const recognition = await loadHomeworkRecognition(db, assignment);
      const refused = gateOf(recognition, session.runtimeState);
      if (refused) return reply.code(refused.status as 409).send({ ...refused.body, sessionId });

      const notEligible = () => {
        revealTotal.increment(1, { outcome: "not_eligible", verification: "none" });
        // The same body whichever condition is missing: nothing here teaches a learner which one.
        return reply.code(409).send({
          error: SOLUTION_REVEAL_MESSAGES.notEligible,
          code: "solution_reveal_not_eligible",
          retryable: false,
          sessionId,
          solutionReveal: { contract: SOLUTION_REVEAL_CONTRACT, itemNumber, state: "keep_going", available: false },
        });
      };
      const inProgress = () =>
        reply.code(409).send({ error: SOLUTION_REVEAL_MESSAGES.inProgress, code: "solution_reveal_in_progress", retryable: true, sessionId });

      // LJ-D3: off unless the learner's parent or teacher turned it on.
      const [policyTenant] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId));
      const policy = await loadHomeworkRevealPolicy(db, { learnerId, tenantId: policyTenant?.tenantId ?? null });

      // A reveal on record is returned as stored; eligibility is read from stored rows.
      const before = solutionRevealItemStatus({ rows: await loadRows(db, assignmentId, learnerId, false), recognition, itemNumber, item, now: new Date(), policy });
      if (before.revealed) return revealBody(before.revealed, true);
      if (before.pending) return inProgress();
      if (!policy.enabled) {
        revealTotal.increment(1, { outcome: "policy_off", verification: "none" });
        logger.info("solution reveal refused: off for this learner", { sessionId, itemNumber });
        return reply.code(409).send({
          error: SOLUTION_REVEAL_MESSAGES.off,
          code: "solution_reveal_off",
          retryable: false,
          sessionId,
          solutionReveal: { contract: SOLUTION_REVEAL_CONTRACT, itemNumber, state: "keep_going", available: false },
        });
      }
      if (!before.decision.available) {
        logger.info("solution reveal refused: not eligible (codes only)", { sessionId, itemNumber, reasons: before.decision.reasons });
        return notEligible();
      }

      // Metered exactly like a helper turn: the active interval since the
      // last turn is charged, and the plan and allowance are checked.
      const [learnerRow] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, learnerId));
      const tenantId: string | null = learnerRow?.tenantId ?? null;
      let helperUsage: HomeworkHelperUsageView | null = null;
      let helperExhausted = false;
      if (authUser.role !== "service") {
        const charge = await chargeHomeworkHelperTurn({
          db,
          learnerId,
          tenantId,
          homeworkSessionId: sessionId,
          idempotencyKey: `hh-reveal:${sessionId}:${itemNumber}:${before.client?.questionRevision ?? 0}`,
          sourcePlatform: "homework_tutor",
        });
        if (charge.kind === "refused") return reply.code(charge.refusal.status as 409).send({ ...charge.refusal.body, sessionId });
        helperUsage = charge.usage;
        helperExhausted = charge.exhausted === true;
      }

      // The governed profile: consent and authority are decided as for a turn.
      const focusSubject = deps.focusSubject(assignment);
      const brainFetch = await fetchBrainContextDetailed(learnerId);
      let instructionalContext: SubjectInstructionalContext | undefined;
      if (tenantId) {
        const governed = await resolveGovernedInstructionalContext(db, { tenantId, learnerId, subject: focusSubject });
        if (governed.status !== "governed") {
          const r = governedRefusal(governed);
          return reply.code(r.status).send(r.body);
        }
        instructionalContext = governed.context;
      }
      const learnerContext = buildHomeworkLearnerContext({
        learnerId,
        tenantId,
        fetched: brainFetch,
        subject: focusSubject,
        instructionalContext,
        instructionLanguage: await deps.loadInstructionLanguage(db, learnerId),
      });

      // The reservation, under the row lock of every session this learner
      // has on the assignment. Eligibility is decided again here.
      type Reserved =
        | { kind: "reserved"; record: SolutionRevealRecord }
        | { kind: "replay"; view: RevealedSolutionView }
        | { kind: "in_progress" | "not_eligible" | "completed" | "gone" }
        | { kind: "refused"; status: number; body: Record<string, unknown> };
      const reserved: Reserved = await db.transaction(async (tx: any): Promise<Reserved> => {
        const rows = await loadRows(tx, assignmentId, learnerId, true);
        const mine = rows.find((row) => row.id === sessionId);
        if (!mine) return { kind: "gone" };
        if (mine.endedAt) return { kind: "completed" };
        const [current] = await tx.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, assignmentId));
        if (!current) return { kind: "gone" };
        const locked = await loadHomeworkRecognition(tx, current);
        const stale = gateOf(locked, mine.runtimeState);
        if (stale) return { kind: "refused", status: stale.status, body: stale.body };
        const now = new Date();
        const status = solutionRevealItemStatus({ rows, recognition: locked, itemNumber, item: deps.resolveItem(current, itemNumber), now, policy });
        if (status.revealed) return { kind: "replay", view: status.revealed };
        if (status.pending) return { kind: "in_progress" };
        const rItem = recognitionItem(locked, itemNumber);
        if (!status.decision.available || !rItem || rItem.sourceDigest !== recognitionItem(recognition, itemNumber)?.sourceDigest) {
          return { kind: "not_eligible" };
        }
        const reservation = newSolutionRevealReservation(rItem, now);
        // A reservation that expired without a reveal is dropped with this write.
        const kept = solutionRevealRecordsOf(mine.runtimeState)
          .filter((entry) => entry.itemNumber === itemNumber && entry.status === "pending")
          .reduce((state, entry) => withoutSolutionRevealRecord(state, entry.revealId), mine.runtimeState as unknown);
        await tx.update(homeworkSessions).set({ runtimeState: withSolutionRevealRecord(kept, reservation) }).where(eq(homeworkSessions.id, sessionId));
        return { kind: "reserved", record: reservation };
      });
      if (reserved.kind === "replay") return revealBody(reserved.view, true);
      if (reserved.kind === "in_progress") return inProgress();
      if (reserved.kind === "completed") return completed();
      if (reserved.kind === "gone") return reply.code(404).send({ error: "Session not found" });
      if (reserved.kind === "refused") return reply.code(reserved.status as 409).send({ ...reserved.body, sessionId });
      if (reserved.kind !== "reserved") return notEligible();
      const reservation = reserved.record;

      /** The reveal was not made: its reservation is released, so nothing of the learner's standing is used up. */
      const release = async (outcome: string, reason: string) => {
        revealTotal.increment(1, { outcome, verification: "none" });
        logger.warn("solution reveal not made (codes only)", { sessionId, itemNumber, revealId: reservation.revealId, outcome, reason });
        await db
          .transaction(async (tx: any) => {
            const [row] = await tx.select().from(homeworkSessions).where(eq(homeworkSessions.id, sessionId)).for("update");
            if (!row) return;
            await tx
              .update(homeworkSessions)
              .set({ runtimeState: withoutSolutionRevealRecord(row.runtimeState, reservation.revealId) })
              .where(eq(homeworkSessions.id, sessionId));
          })
          .catch(() => undefined);
      };
      const unavailable = async (reason: string) => {
        await release("unavailable", reason);
        // Temporary and retryable. Never worded as "no solution for this question".
        return reply.code(503).send({ error: SOLUTION_REVEAL_MESSAGES.unavailable, code: "solution_reveal_unavailable", retryable: true, sessionId });
      };
      const blocked = async (reason: string, message: string) => {
        await release("blocked", reason);
        return reply.code(422).send({ error: message, code: "solution_reveal_blocked", retryable: false, sessionId });
      };

      // The ground truth, when the server has one (a deterministic solver's
      // result, or a key of authoritative origin), is given to the generation
      // as trusted input: it is about to be shown to this learner for this
      // item. A key the adaptation model proposed is not ground truth: the
      // solution is generated without it and compared with it afterwards.
      const truth = solutionGroundTruth(item);
      if (truth?.keySolverConflict) {
        logger.warn("solution reveal: the stored key disagrees with the deterministic solver; the solver's result is used", { sessionId, itemNumber });
      }
      const priorAnswer = solutionPriorAnswer(item, truth);
      const answerKind = solutionAnswerKind(item.text, truth, priorAnswer);
      const responseLanguage = namedResponseLanguage(request.body);
      const deviceLocale = typeof body.locale === "string" && body.locale ? body.locale : undefined;

      let upstream: unknown;
      try {
        const res = await fetch(`${deps.aiSvcUrl}/api/ai/homework/solution`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Internal-Auth": deps.internalAiToken },
          body: JSON.stringify({
            tutor_sku: session.tutorSku || deps.generalPersonaSku,
            learner_id: learnerId,
            functioning_level: homeworkFunctioningLevel(brainFetch),
            profile_state: homeworkProfileStateOf(brainFetch.state),
            brain_context: learnerContext,
            instructional_context: instructionalContext,
            subject: focusSubject,
            // The confirmed question text only: the item as stored, never a request field.
            item: { item_id: reservation.itemId, text: item.text, choices: item.choices ?? [] },
            answer_kind: answerKind,
            ground_truth: truth ? { source: truth.source, answer: truth.answer, ...(truth.solver ? { solver: truth.solver } : {}) } : null,
            // Read by ai-svc's comparison only; it is never rendered into a prompt.
            ...(priorAnswer ? { prior_answer: priorAnswer } : {}),
            locale: learnerContext.instruction_language ?? deviceLocale,
            ...responseLanguageField(responseLanguage),
          }),
        });
        if (res.status === 422) {
          const denial: any = await res.json().catch(() => null);
          const error = denial?.detail?.error;
          if (error?.code === "solution_denied") {
            return blocked(String(error.reason ?? "denied"), typeof error.message === "string" && error.message ? error.message : deps.safetyLine);
          }
          return unavailable("upstream_422");
        }
        if (!res.ok) return unavailable(`upstream_${res.status}`);
        upstream = await res.json();
      } catch (err) {
        logger.error("homework solution model call failed", { err: String((err as Error)?.message ?? err), sessionId });
        return unavailable("upstream_unreachable");
      }

      // This service's own check of what came back.
      const read = readUpstreamSolution(upstream, { itemId: reservation.itemId, answerKind, groundTruth: truth, choices: item.choices ?? null, priorAnswer });
      if (!read.ok) return unavailable(`contract:${read.code}`);
      let solution: CheckedSolution = read.solution;

      // The deterministic math verifier, where it applies: shown steps whose
      // own final answer it finds NOT equivalent to the server's answer are
      // not shown. The server's answer is.
      // It compares numbers exactly ("0.7" and "7/10"), so it is asked only
      // when the server's answer is a number and the solution's own final
      // answer states exactly one.
      const modelFinal = (upstream as { model_final_answer?: unknown }).model_final_answer;
      const stated = typeof modelFinal === "string" ? (modelFinal.match(NUMBER_RE) ?? []) : [];
      if (truth && solution.stepsBasis === "worked" && stated.length === 1 && new RegExp(`^${NUMBER_RE.source}$`).test(truth.answer.trim())) {
        const equivalent = await deps.verifyMathAnswer({ learnerId, prompt: item.text, finalAnswer: stated[0]!, expectedAnswer: truth.answer.trim() });
        if (equivalent === false) {
          logger.warn("solution reveal: the math verifier contradicts the shown steps; the answer is shown without them", { sessionId, itemNumber });
          solution = { ...solution, steps: [], stepsBasis: "answer_only" };
        }
      }

      const shownText = [...solution.steps.flatMap((s) => [s.say, s.work ?? ""]), solution.finalAnswer ?? ""].filter(Boolean).join("\n");
      const rai = await deps.evaluateResponsibleAi({ learnerId, inputSummary: "", output: shownText, contextType: "homework_solution" });
      if (rai.outcome === "unavailable") return unavailable("responsible_ai_unavailable");
      if (rai.outcome === "deny") return blocked("responsible_ai_denied", deps.safetyLine);

      const requirement = solutionRevealRequirement();
      if (!meetsSolutionRevealRequirement(solution.verification, requirement)) {
        await release("verification_required", `${SOLUTION_REVEAL_REQUIREMENT_ENV}=${requirement}`);
        return reply.code(409).send({
          error: SOLUTION_REVEAL_MESSAGES.verificationRequired,
          code: "solution_reveal_verification_required",
          retryable: true,
          sessionId,
        });
      }

      // The record and the transcript turn, under the same lock.
      const by = homeworkActor(authUser, learnerId);
      type Stored = { kind: "stored"; view: RevealedSolutionView; record: SolutionRevealRecord } | { kind: "replay"; view: RevealedSolutionView } | { kind: "lost" | "completed" | "stale" };
      const stored: Stored = await db.transaction(async (tx: any): Promise<Stored> => {
        const rows = await loadRows(tx, assignmentId, learnerId, true);
        const mine = rows.find((row) => row.id === sessionId);
        if (!mine) return { kind: "lost" };
        const [current] = await tx.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, assignmentId));
        const locked = current ? await loadHomeworkRecognition(tx, current) : null;
        const rItem = locked ? recognitionItem(locked, itemNumber) : null;
        const existing = rItem ? findSolutionReveal(rows, rItem, new Date()) : null;
        if (existing?.record.status === "revealed") {
          const view = revealedSolutionView(existing.row, existing.record);
          if (view) return { kind: "replay", view };
        }
        const pending = solutionRevealRecordsOf(mine.runtimeState).find((entry) => entry.revealId === reservation.revealId && entry.status === "pending");
        const drop = () => tx.update(homeworkSessions).set({ runtimeState: withoutSolutionRevealRecord(mine.runtimeState, reservation.revealId) }).where(eq(homeworkSessions.id, sessionId));
        // The question was corrected while the solution was being made: it is not this question's solution.
        if (!rItem || rItem.sourceDigest !== reservation.sourceDigest || rItem.coachingBlocked) {
          await drop();
          return { kind: "stale" };
        }
        if (mine.endedAt) {
          await drop();
          return { kind: "completed" };
        }
        if (!pending) return { kind: "lost" };
        const at = new Date().toISOString();
        const record: SolutionRevealRecord = {
          ...pending,
          status: "revealed",
          revealedAt: at,
          revealedBy: by,
          verification: solution.verification,
          basis: solution.basis,
          answerKind: solution.answerKind,
          stepsBasis: solution.stepsBasis,
          solutionSchemaVersion: SOLUTION_SCHEMA_VERSION,
          promptVersion: solution.promptVersion,
          model: solution.model,
          checkerModel: solution.checkerModel,
          checkerDistinct: solution.checkerDistinct,
          generations: solution.generations,
          readingLevel: solution.readingLevel,
          solutionDigest: solutionDigest(solution),
        };
        const messages = [...(Array.isArray(mine.messages) ? mine.messages : []), solutionRevealTurn(record, solution, at)];
        const runtimeState = withSolutionRevealRecord(mine.runtimeState, record);
        await tx.update(homeworkSessions).set({ messages, runtimeState }).where(eq(homeworkSessions.id, sessionId));
        const view = revealedSolutionView({ id: sessionId, messages, runtimeState }, record);
        return view ? { kind: "stored", view, record } : { kind: "lost" };
      });
      if (stored.kind === "replay") return revealBody(stored.view, true);
      if (stored.kind === "completed") return completed();
      if (stored.kind === "stale") {
        revealTotal.increment(1, { outcome: "stale_question", verification: "none" });
        const now = await loadHomeworkRecognition(db, assignment).catch(() => recognition);
        const late = homeworkTurnGate(now, { sessionId, runtimeState: session.runtimeState, itemNumber, body: { questionRevision: reservation.questionRevision } }).refusal;
        return reply.code(409).send(
          late ? { ...late.body, sessionId } : { error: "This question changed. Reload it first.", code: "stale_question_revision", retryable: false, sessionId },
        );
      }
      if (stored.kind !== "stored") return unavailable("reservation_lost");

      revealTotal.increment(1, { outcome: "revealed", verification: stored.record.verification ?? "none" });
      logger.info("solution revealed (ids and codes only)", { sessionId, ...solutionRevealLogFields(stored.record), policyOutcome: rai.outcome });
      await emitTutorAudit({
        db,
        request,
        eventType: "TUTOR_HOMEWORK_SOLUTION_REVEALED",
        tenantId,
        learnerId,
        sessionId,
        // Ids, revisions, versions and codes only: never the question, the solution or the key.
        details: { assignmentId, revealedBy: by, ...solutionRevealLogFields(stored.record), policyOutcome: rai.outcome },
      });
      return {
        ...revealBody(stored.view, false),
        ...(helperUsage ? { homeworkHelper: { ...helperUsage, exhausted: helperExhausted } } : {}),
      };
    },
  );
}
