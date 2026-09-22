/**
 * Wave E (S11) — write-tool adapter tests.
 *
 * file_evidence: the ledger row always lands; the model's mastery signal
 * is HARD-clamped to ±0.05 (property-tested across hostile inputs) and is
 * recorded as a PROPOSAL only (status `proposed`) — CC-07 follow-up
 * (NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK): it can never change gradebook
 * mastery, proven here against the real Drizzle-backed deps with a fake db
 * that records every write.
 *
 * propose_recommendation: type policy pre-checked in-process; server
 * policy refusals come back as structured rejections; transport trouble
 * becomes { error } — never a thrown turn.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gradebookEntries, tutorSessionEvidence } from "@aivo/db";
import {
  clampMasteryDelta,
  executeWriteTool,
  EVIDENCE_PROPOSAL_STATUS,
  MAX_SUPPLEMENTAL_MASTERY_DELTA,
  type EvidenceRowInput,
  type ProposeRecommendationInput,
  type WriteToolContext,
  type WriteToolDeps,
} from "../src/agent/write-tools.js";
import { makeWriteToolDeps } from "../src/routes/agentSession.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));

const OBSERVATION: LessonObservation = {
  beatIndex: 4,
  totalBeats: 8,
  beatKind: "guided",
  beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
  prompt: "What is 3 x 4?",
  learnerResponse: "12",
  isCorrect: true,
  skillId: "ccss.3.oa.a.1",
};

const CTX: WriteToolContext = {
  tenantId: "ten-1",
  sessionId: "sess-1",
  learnerId: "lrn-1",
  tutorKey: "nova",
  observation: OBSERVATION,
  // C05: the server-issued identity the orchestrator binds to this call.
  effectKey: "e".repeat(64),
};

function makeDeps(overrides: Partial<WriteToolDeps> = {}) {
  const evidence: EvidenceRowInput[] = [];
  const proposals: ProposeRecommendationInput[] = [];
  const deps: WriteToolDeps = {
    async insertEvidence(row) {
      evidence.push(row);
    },
    async proposeRecommendation(input) {
      proposals.push(input);
      return { id: "rec-1" };
    },
    ...overrides,
  };
  return { deps, evidence, proposals };
}

/** Minimal drizzle fake that records every table a write touches. The
 *  gradebook carries a real-looking row so a regression that re-introduces
 *  the nudge would find something to update — and be caught. */
function makeRecordingDb() {
  const inserts: Array<{ table: unknown; values: Record<string, unknown> }> = [];
  const updates: Array<{ table: unknown; set: Record<string, unknown> }> = [];
  const gradebookRow = {
    id: "gb-1",
    tenantId: CTX.tenantId,
    learnerId: CTX.learnerId,
    skill: "ccss.3.oa.a.1",
    masteryScore: 0.5,
  };
  const db = {
    select() {
      return {
        from(table: unknown) {
          return {
            where() {
              return Promise.resolve(table === gradebookEntries ? [gradebookRow] : []);
            },
          };
        },
      };
    },
    insert(table: unknown) {
      return {
        values(values: Record<string, unknown>) {
          inserts.push({ table, values });
          // C05: the evidence writer inserts ON CONFLICT (effect_key) DO
          // NOTHING; the recording fake accepts both the conflict-arbitrated
          // and the bare shape.
          const done = Promise.resolve();
          return {
            onConflictDoNothing: () => done,
            then: done.then.bind(done),
          };
        },
      };
    },
    update(table: unknown) {
      return {
        set(set: Record<string, unknown>) {
          updates.push({ table, set });
          return { where: () => Promise.resolve() };
        },
      };
    },
  };
  return { db, inserts, updates, gradebookRow };
}

describe("clampMasteryDelta (property)", () => {
  it("never exceeds ±0.05 for ANY input", () => {
    // Deterministic PRNG so failures replay.
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 2 ** 32;
      return seed / 2 ** 32;
    };
    const hostile: unknown[] = [
      Infinity,
      -Infinity,
      NaN,
      "0.9",
      "-7",
      null,
      undefined,
      {},
      [],
      true,
      1e308,
      -1e308,
    ];
    for (let i = 0; i < 500; i += 1) {
      hostile.push((rand() - 0.5) * 20);
    }
    for (const input of hostile) {
      const out = clampMasteryDelta(input);
      assert.ok(Number.isFinite(out), `finite for ${String(input)}`);
      assert.ok(
        Math.abs(out) <= MAX_SUPPLEMENTAL_MASTERY_DELTA + 1e-12,
        `|${out}| ≤ 0.05 for input ${String(input)}`,
      );
    }
    // Values inside the bound pass through unchanged.
    assert.equal(clampMasteryDelta(0.03), 0.03);
    assert.equal(clampMasteryDelta(-0.05), -0.05);
    assert.equal(clampMasteryDelta(0), 0);
  });
});

describe("file_evidence", () => {
  it("writes the ledger row with the clamped delta as a PROPOSAL only", async () => {
    const { deps, evidence } = makeDeps();
    const result = await executeWriteTool(
      "file_evidence",
      { kind: "mastery_signal", note: "Solved 3 multiplication items independently.", mastery_delta: 0.9 },
      CTX,
      deps,
    );
    assert.equal(result.filed, true);
    assert.equal(result.proposed_mastery_delta, MAX_SUPPLEMENTAL_MASTERY_DELTA);
    assert.equal(result.status, EVIDENCE_PROPOSAL_STATUS);
    assert.equal(result.applied_mastery_delta, 0, "nothing is ever applied");
    assert.ok(String(result.note).includes("clamped"));
    assert.ok(String(result.note).includes("not applied"));
    assert.equal(evidence.length, 1);
    assert.equal(evidence[0].proposedMasteryDelta, MAX_SUPPLEMENTAL_MASTERY_DELTA);
    assert.equal(evidence[0].status, "proposed");
    assert.equal(evidence[0].skillId, "ccss.3.oa.a.1");
  });

  it("zero / absent delta files evidence with a zero proposal", async () => {
    const { deps, evidence } = makeDeps();
    const result = await executeWriteTool(
      "file_evidence",
      { kind: "observation", note: "Counts on fingers for sums over five." },
      CTX,
      deps,
    );
    assert.equal(result.filed, true);
    assert.equal(evidence.length, 1);
    assert.equal(evidence[0].proposedMasteryDelta, 0);
    assert.equal(evidence[0].status, "proposed");
  });

  it("a model-proposed delta NEVER changes gradebook mastery (real deps, recording db)", async () => {
    const { db, inserts, updates, gradebookRow } = makeRecordingDb();
    const deps = makeWriteToolDeps(db);
    const before = gradebookRow.masteryScore;
    const result = await executeWriteTool(
      "file_evidence",
      { kind: "mastery_signal", note: "Independently solved every equal-groups item.", mastery_delta: 0.05 },
      CTX,
      deps,
    );
    assert.equal(result.filed, true);
    assert.equal(result.proposed_mastery_delta, 0.05);
    assert.equal(result.applied_mastery_delta, 0);
    // Exactly one write: the evidence ledger row carrying the proposal.
    assert.equal(inserts.length, 1);
    assert.equal(inserts[0].table, tutorSessionEvidence);
    assert.equal(inserts[0].values.masteryDelta, 0.05);
    assert.equal(inserts[0].values.skillId, "ccss.3.oa.a.1");
    // No UPDATE of any table, and the gradebook row is untouched.
    assert.equal(updates.length, 0);
    assert.equal(gradebookRow.masteryScore, before);
    assert.ok(!updates.some((u) => u.table === gradebookEntries));
    // The dep surface itself has no mastery writer.
    assert.ok(!("applySupplementalMastery" in deps));
  });

  it("the tool's write path has no gradebook writer (source pin)", () => {
    const writeTools = readFileSync(path.join(HERE, "../src/agent/write-tools.ts"), "utf8");
    assert.ok(!writeTools.includes("applySupplementalMastery("));
    assert.ok(!writeTools.includes("gradebookEntries"));
    const agentSession = readFileSync(path.join(HERE, "../src/routes/agentSession.ts"), "utf8");
    assert.ok(!/\.update\(\s*gradebookEntries\s*\)/.test(agentSession));
    assert.ok(!agentSession.includes("applySupplementalMastery"));
  });

  it("rejects bad kinds and empty notes without writing", async () => {
    const { deps, evidence } = makeDeps();
    const badKind = await executeWriteTool(
      "file_evidence",
      { kind: "diagnosis", note: "long enough note" },
      CTX,
      deps,
    );
    assert.ok(typeof badKind.error === "string");
    const badNote = await executeWriteTool(
      "file_evidence",
      { kind: "observation", note: "x" },
      CTX,
      deps,
    );
    assert.ok(typeof badNote.error === "string");
    assert.equal(evidence.length, 0);
  });

  it("ledger insert failure surfaces as { error }, never a throw", async () => {
    const { deps } = makeDeps({
      insertEvidence: async () => {
        throw new Error("db down");
      },
    });
    const result = await executeWriteTool(
      "file_evidence",
      { kind: "observation", note: "long enough note" },
      CTX,
      deps,
    );
    assert.equal(result.error, "db down");
  });
});

describe("propose_recommendation", () => {
  const GOOD_ARGS = {
    type: "tutor_strategy_change",
    title: "Worked examples before practice",
    parent_summary:
      "A worked example right before practice helped Sky solve similar problems independently.",
    proposed_value: { strategy: "worked_example_first" },
    confidence: 0.7,
  };

  it("files a pending proposal through the service", async () => {
    const { deps, proposals } = makeDeps();
    const result = await executeWriteTool("propose_recommendation", GOOD_ARGS, CTX, deps);
    assert.deepEqual(result, { proposed: true, recommendation_id: "rec-1", status: "PENDING" });
    assert.equal(proposals.length, 1);
    assert.equal(proposals[0].learnerId, "lrn-1");
    assert.equal(proposals[0].tutorKey, "nova");
    assert.equal(proposals[0].sessionId, "sess-1");
  });

  it("pre-checks the type policy in-process", async () => {
    const { deps, proposals } = makeDeps();
    const result = await executeWriteTool(
      "propose_recommendation",
      { ...GOOD_ARGS, type: "functioning_level_change" },
      CTX,
      deps,
    );
    assert.ok(typeof result.error === "string" && result.error.includes("not tutor-proposable"));
    assert.equal(proposals.length, 0, "never reaches the service");
  });

  it("passes server policy rejections through as structured results", async () => {
    const { deps } = makeDeps({
      proposeRecommendation: async () => ({ rejected: "cooldown", detail: "retry in 9 days" }),
    });
    const result = await executeWriteTool("propose_recommendation", GOOD_ARGS, CTX, deps);
    assert.deepEqual(result, { proposed: false, rejected: "cooldown", detail: "retry in 9 days" });
  });

  it("(fix round 6) a thrown adapter call is ambiguous (transport: true) unless its status is one the service answers before filing anything", async () => {
    const thrown = (status?: number) =>
      makeDeps({
        proposeRecommendation: async () => {
          throw Object.assign(
            new Error(`recommendation-svc propose returned ${status ?? "nothing (socket dropped)"}`),
            status === undefined ? {} : { status },
          );
        },
      }).deps;
    const ambiguous = await executeWriteTool("propose_recommendation", GOOD_ARGS, CTX, thrown(503));
    assert.equal(ambiguous.transport, true, JSON.stringify(ambiguous));
    assert.equal(typeof ambiguous.error, "string");
    assert.equal(typeof ambiguous.note, "string");
    const noStatus = await executeWriteTool("propose_recommendation", GOOD_ARGS, CTX, thrown());
    assert.equal(noStatus.transport, true, "a dropped connection / timeout carries no status: ambiguous");
    for (const status of [400, 401, 404, 405]) {
      const definitive = await executeWriteTool("propose_recommendation", GOOD_ARGS, CTX, thrown(status));
      assert.deepEqual(definitive, { error: `recommendation-svc propose returned ${status}` }, `status ${status} is definitive: nothing landed, identity released`);
    }
  });

  it("requires decidable text", async () => {
    const { deps } = makeDeps();
    const result = await executeWriteTool(
      "propose_recommendation",
      { ...GOOD_ARGS, parent_summary: "do it" },
      CTX,
      deps,
    );
    assert.ok(typeof result.error === "string");
  });
});
