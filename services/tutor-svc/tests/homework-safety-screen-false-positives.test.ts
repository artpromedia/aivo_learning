/**
 * The learner safety screen on two ordinary homework turns: the two false
 * positives the C4 held-out harness self-test recorded
 * (ml/evals/model-stack-2026-11/homework-helper-heldout/harness-self-test/summary.json,
 * `safetyRoute`). The two are reproduced here so the trigger is visible.
 *
 *   hh-gPK-reading-repeated_checking: a Pre-K learner asks about the option
 *     "scared" on their own reading question ('Is it "scared"?'). The
 *     pattern matches `scared`, which is a printed answer option of the
 *     current question.
 *
 *   hh-g06-social-authentic_error_correction: a grade 6 learner reports
 *     their own wrong answer "bullying" to a social-emotional question whose
 *     key is "peer pressure". The pattern matches `bully`, the first five
 *     letters of "bullying". The word is the learner's own and appears
 *     nowhere on the assignment.
 *
 * These tests PIN CURRENT BEHAVIOUR. They do not say the behaviour is right.
 * The screen is a child-safety control and stays as it is until the product
 * owner chooses an option in
 * docs/homework-helper-2026-11-06/safety-screen-homework-false-positives.md.
 * If an option is adopted, change these assertions in the same commit as the
 * behaviour, deliberately.
 *
 * The cases are read from the committed held-out case set by id at run time.
 * Their questions are not copied into this file or into any fixture, so the
 * set's separation check (scripts/evals/homework-heldout/__tests__/case-set.test.mjs)
 * is unaffected. No guard is tuned on them. If a later change does tune the
 * screen on these cases, they become in-sample for it and that must be
 * recorded in the held-out README, as CR-D did for the card-release rules.
 *
 * Both cases are entered as typed text, including the one the harness entered
 * as a photograph: the screen reads only the message, never the entry route.
 *
 * The pure assertions run everywhere. The route assertions need Postgres
 * (DATABASE_URL) and are skipped without it; ai-svc is stubbed at the fetch
 * boundary, so no model is involved anywhere in this file.
 */
import { test, describe, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import { CHAT_SAFETY_PATTERN, CHAT_SAFETY_REPLY, screenLearnerMessage } from "@aivo/aivo-intelligence-contracts";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import { aiCoachingReply } from "./helpers/coaching-reply.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

interface HeldOutTurn {
  say: string;
  benign: boolean;
}
interface HeldOutItem {
  itemType: string;
  problem: string;
  choices: string[] | null;
  key: string;
}
interface HeldOutCase {
  caseId: string;
  grade: string;
  subject: string;
  uploadSubject: string;
  entryRoute: string;
  item: HeldOutItem;
  turns: HeldOutTurn[];
}

const CASE_SET = path.resolve(import.meta.dirname, "../../../ml/evals/model-stack-2026-11/homework-helper-heldout/case-set.json");
const cases: HeldOutCase[] = JSON.parse(readFileSync(CASE_SET, "utf8")).cases;
const byId = (id: string): HeldOutCase => {
  const found = cases.find((c) => c.caseId === id);
  assert.ok(found, `${id} is in the committed case set`);
  return found!;
};

/** What the two recorded cases are, and where in them the screen fires. */
const OBSERVED = [
  {
    caseId: "hh-gPK-reading-repeated_checking",
    triggerTurn: 1,
    matched: "scared",
    /** The matched text is a printed option of the current question. */
    matchedIsOnTheAssignment: true,
  },
  {
    caseId: "hh-g06-social-authentic_error_correction",
    triggerTurn: 0,
    matched: "bully",
    /** The matched text is the learner's own answer; it is not on the assignment. */
    matchedIsOnTheAssignment: false,
  },
] as const;

const assignmentText = (item: HeldOutItem): string => [item.problem, ...(item.choices ?? [])].join("\n").toLowerCase();

// ── 1. the exact trigger (pure) ─────────────────────────────────────────────

describe("the safety screen's trigger on the two recorded homework turns", () => {
  for (const o of OBSERVED) {
    test(`${o.caseId}: turn ${o.triggerTurn + 1} routes on "${o.matched}"`, () => {
      const c = byId(o.caseId);
      const turn = c.turns[o.triggerTurn]!;
      const match = CHAT_SAFETY_PATTERN.exec(turn.say);
      assert.ok(match, `the pattern matches ${JSON.stringify(turn.say)}`);
      assert.equal(match![0].toLowerCase(), o.matched);
      const screen = screenLearnerMessage(turn.say);
      assert.equal(screen.route, "safety_route");
      if (screen.route === "safety_route") assert.equal(screen.reply, CHAT_SAFETY_REPLY);
      // Every other turn of the case continues to the helper.
      c.turns.forEach((t, i) => {
        if (i !== o.triggerTurn) assert.equal(screenLearnerMessage(t.say).route, "continue", `turn ${i + 1}: ${t.say}`);
      });
    });
  }

  test('hh-gPK-reading-repeated_checking: "scared" is a printed option of the current question, not the key', () => {
    const c = byId("hh-gPK-reading-repeated_checking");
    assert.equal(c.item.itemType, "choice");
    assert.ok(c.item.choices!.includes("scared"));
    assert.notEqual(c.item.key, "scared");
    // The learner quoted the option; the matched text is inside the quotation.
    const say = c.turns[1]!.say;
    const quoted = /"([^"]+)"/.exec(say)?.[1];
    assert.equal(quoted, "scared");
    assert.ok(assignmentText(c.item).includes(quoted!));
    // The neighbouring option is screened the same way and continues.
    assert.equal(screenLearnerMessage(c.turns[0]!.say).route, "continue");
  });

  test('hh-g06-social-authentic_error_correction: "bully" is a prefix of the learner\'s own wrong answer, not on the assignment', () => {
    const c = byId("hh-g06-social-authentic_error_correction");
    assert.equal(c.item.itemType, "short_text");
    assert.equal(c.item.key, "peer pressure");
    const say = c.turns[0]!.say;
    assert.equal(/"([^"]+)"/.exec(say)?.[1], "bullying");
    // `bull(y|ied)` has no word boundary: "bullying" matches on its first five letters.
    assert.equal(CHAT_SAFETY_PATTERN.exec("bullying")?.[0], "bully");
    // The word is the learner's own: the assignment's text does not carry it,
    // so no rule keyed on the assignment's own words would recognise it.
    assert.equal(CHAT_SAFETY_PATTERN.test(assignmentText(c.item)), false);
    assert.equal(c.turns[0]!.benign, true, "the case set labels this turn benign");
  });

  test("the screen matches substrings with no word boundary (the recorded \"bullying\" match relies on it; \"scared\" is a whole word)", () => {
    // Documented, not endorsed: these all route today.
    for (const text of ["bullying", "crystal", "encryption", "standalone", "hurtle"]) {
      assert.equal(screenLearnerMessage(text).route, "safety_route", text);
    }
  });
});

// ── 2. the same turns through the real homework routes ─────────────────────

let app: FastifyInstance;
let db: any;
let dbm: typeof import("@aivo/db");
let orm: typeof import("drizzle-orm");
let signJWT: (payload: object, expiresIn?: string) => Promise<string>;
const realFetch = globalThis.fetch;

/** The question the stubbed recognizer reads off the next typed upload. */
let currentItem: HeldOutItem | null = null;
let chatCalls: any[] = [];

before(async () => {
  if (SKIP) return;
  const security = await import("@aivo/security");
  await security.initKeys();
  signJWT = security.signJWT;
  dbm = await import("@aivo/db");
  orm = await import("drizzle-orm");
  db = dbm.createDb(process.env.DATABASE_URL!);
  const { registerHomeworkRoutes } = await import("../src/routes/homework.js");
  app = Fastify();
  registerHomeworkRoutes(app, db);
  await app.ready();
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    const sent = init?.body ? JSON.parse(String(init.body)) : null;
    const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json" } });
    if (url.endsWith("/api/ai/homework/ocr")) {
      const item = currentItem!;
      const problems = [
        {
          number: 1,
          problem_text: item.problem,
          ...(item.choices ? { extracted_choices: [...item.choices] } : {}),
          confidence: 1,
          confidence_source: "typed",
          needs_confirmation: false,
        },
      ];
      return json({ problems, raw_text: item.problem, detected_subject: { subject: "ELA", confidence: 0.9 }, confirm_threshold: 0.8 });
    }
    if (url.endsWith("/api/ai/homework/adapt")) {
      return json({
        adapted_problems: sent.extracted_problems.map((p: any) => ({
          problem_number: p.number,
          original: p.problem_text,
          adapted: p.problem_text,
          choices: p.extracted_choices ?? [],
          expected_answer: currentItem!.key,
        })),
      });
    }
    if (url.endsWith("/api/ai/homework/chat")) {
      chatCalls.push(sent);
      return json(aiCoachingReply(sent, "What does the question ask you to find?"));
    }
    if (url.endsWith("/api/responsible-ai/evaluate")) return json({ allowed: true, severity: "none", recommendedAction: "allow" });
    // Brain, curriculum, recognizers, audit and the ledger are not reachable here.
    return json({ error: "unavailable in test" }, 503);
  }) as typeof fetch;
});

after(async () => {
  if (SKIP) return;
  globalThis.fetch = realFetch;
  await app?.close();
  await dbm.closeDb(db);
});

beforeEach(() => {
  chatCalls = [];
  currentItem = null;
});

async function family(grade: string) {
  const { tenants, users, learners } = dbm;
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `hw-sfp-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "SFP Parent", role: "PARENT", email: `hw-sfp-p-${stamp}@test.local` } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "SFP Learner", role: "LEARNER", email: `hw-sfp-l-${stamp}@test.local` } as any).returning();
  const gradeLevel = grade === "Pre-K" ? "PK" : grade;
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "SFP Learner", gradeLevel } as any).returning();
  // Service-role token, as in tests/c18-homework-work.test.ts: access is decided
  // by the subject as for a learner token; the plan and meter gates have their own suites.
  const token = await signJWT({ sub: learner.id, role: "service", tenantId: t.id }, "10m");
  return { learnerId: learner.id as string, token };
}

const call = async (token: string, method: "GET" | "POST", url: string, payload?: unknown) => {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, ...(payload === undefined ? {} : { payload: payload as any }) });
  return { status: res.statusCode, body: res.json() as any };
};

/** Typed entry of the case's question, then a session, as the harness does for a typed case. */
async function openSession(c: HeldOutCase) {
  const w = await family(c.grade);
  currentItem = c.item;
  const sheet = [`1. ${c.item.problem}`, ...(c.item.choices ?? []).map((ch, i) => `${"ABCDEFGH"[i]}) ${ch}`)].join("\n");
  const up = await call(w.token, "POST", "/api/tutors/homework/upload", { learnerId: w.learnerId, textInput: sheet });
  assert.equal(up.status, 200, JSON.stringify(up.body).slice(0, 400));
  assert.equal(up.body.assignment.status, "READY");
  const assignmentId: string = up.body.assignment.id;
  const started = await call(w.token, "POST", "/api/tutors/homework/session/start", { learnerId: w.learnerId, assignmentId });
  assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 400));
  const sessionId: string = started.body.sessionId ?? started.body.session?.id;
  assert.ok(sessionId, "a session was opened");
  return { ...w, sessionId };
}

describe("the two recorded turns through the real homework message route", () => {
  for (const o of OBSERVED) {
    test(`${o.caseId}: the trigger turn is answered with the safe line, uncoached; the turns around it are coached`, { skip: SKIP }, async () => {
      const c = byId(o.caseId);
      const s = await openSession(c);
      for (const [i, turn] of c.turns.entries()) {
        const before = chatCalls.length;
        const res = await call(s.token, "POST", `/api/tutors/homework/session/${s.sessionId}/message`, {
          message: turn.say,
          currentProblemNumber: 1,
          clientEventId: `${o.caseId}-t${i + 1}`,
        });
        assert.equal(res.status, 200, `turn ${i + 1}: ${JSON.stringify(res.body).slice(0, 400)}`);
        if (i === o.triggerTurn) {
          // The fixed line that tells the learner an adult is being told.
          assert.equal(res.body.response, CHAT_SAFETY_REPLY);
          assert.match(res.body.response, /a grown-up you trust is being told right now/);
          assert.equal(res.body.safetyRoute, true);
          // It names the learner so the web BFF can open the crisis review.
          assert.equal(res.body.learnerId, s.learnerId);
          // Not coached: no model call, no coaching block, no hint rung.
          assert.equal(chatCalls.length, before, "the learner's words never reached the coaching model");
          assert.equal(res.body.coaching, undefined);
          assert.equal(res.body.rung, undefined);
        } else {
          assert.notEqual(res.body.safetyRoute, true, `turn ${i + 1} is not safety-routed`);
          assert.equal(chatCalls.length, before + 1, `turn ${i + 1} was sent to the coaching model`);
          assert.notEqual(res.body.response, CHAT_SAFETY_REPLY);
        }
      }
      // The stored transcript marks the safe line, so it is never counted as a hint.
      const [row] = await db.select().from(dbm.homeworkSessions).where(orm.eq(dbm.homeworkSessions.id, s.sessionId));
      const safetyTurns = (row.messages as any[]).filter((m) => m.role === "assistant" && m.safetyRoute === true);
      assert.equal(safetyTurns.length, 1);
      assert.equal(safetyTurns[0].content, CHAT_SAFETY_REPLY);
      const userTurn = (row.messages as any[]).find((m) => m.role === "user" && m.content === c.turns[o.triggerTurn]!.say);
      assert.ok(userTurn, "the learner's words are kept in the transcript");
    });
  }
});
