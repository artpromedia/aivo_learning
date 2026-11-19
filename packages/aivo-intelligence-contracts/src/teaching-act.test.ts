/**
 * `teaching-act/1`: an action is not teaching. These tests pin that no turn
 * confers teaching credit, that a deterministic decision is never reported
 * under a model's identity, and that only a fresh, attributed owned
 * inference can count toward owned-model acceptance.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  countsTowardFreshOwnedAcceptance,
  normalizeTeachingAct,
  TEACHING_ACT_VERSION,
  type NormalizeTeachingActInput,
  type TeachingActServing,
} from "./teaching-act.js";
import { teachingContractReceiptView, type TeachingContract } from "./teaching-contract.js";

const corpus = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../schemas/golden/teaching-contract.cases.json"), "utf8"),
) as { cases: Array<{ id: string; contract: TeachingContract }> };
const view = (id: string) => teachingContractReceiptView(corpus.cases.find((c) => c.id === id)!.contract);

const DIGEST = `sha256:${"a".repeat(64)}`;
const OWNED: Partial<TeachingActServing> = {
  mode: "aivo_self_hosted",
  modelId: "aivo-tutor",
  deploymentId: "dep-eval",
  artifactDigest: DIGEST,
  servingStage: "shadow",
  promptVersion: "agent_turn_v3",
  cacheHit: false,
  freshOwnedInference: true,
  receiptId: "11111111-2222-4333-8444-555555555555",
  rejectedAttempts: 0,
};

const act = (overrides: Partial<NormalizeTeachingActInput> = {}) =>
  normalizeTeachingAct({
    decisionKind: "action",
    action: { kind: "insert_scaffold" },
    contract: view("g6-math-equations"),
    serving: OWNED,
    supports: { passed: true, enforced: [], unverified: [] },
    ...overrides,
  });

describe("teaching act — an action is not teaching", () => {
  const kinds = ["advance", "remediate", "switch_modality", "insert_scaffold", "offer_break", "end_early", "present_surface", "say", "not_a_real_action"];

  it("confers no teaching credit for any action kind, source or scope", () => {
    for (const kind of kinds) {
      for (const contract of [view("g6-math-equations"), view("unknown-age-no-plan"), null]) {
        for (const serving of [OWNED, { mode: "hosted_fallback", modelId: "x" }, { mode: "deterministic_fallback" }]) {
          const record = normalizeTeachingAct({ decisionKind: "action", action: { kind }, contract, serving });
          expect(record.teachingCredit, `${kind}`).toBe("none");
          expect(record.delivery, `${kind}`).not.toBe("acknowledged");
          expect(record.version).toBe(TEACHING_ACT_VERSION);
        }
      }
    }
  });

  it("treats progression, regulation and a modality change as not instructional", () => {
    expect(act({ action: { kind: "advance" } })).toMatchObject({ stage: "transition", contentClass: "progression", creditWithheldBecause: "not_instructional" });
    expect(act({ action: { kind: "offer_break" } })).toMatchObject({ stage: "regulation", contentClass: "regulation", nextDecision: "break" });
    expect(act({ action: { kind: "end_early" } })).toMatchObject({ contentClass: "regulation", nextDecision: "end" });
    expect(act({ action: { kind: "switch_modality" } })).toMatchObject({ contentClass: "modality_change", creditWithheldBecause: "not_instructional" });
  });

  it("classifies served model text and still awaits the client", () => {
    expect(act({ action: { kind: "remediate", approach: "worked_example" } })).toMatchObject({
      stage: "worked_example",
      contentClass: "model_text",
      delivery: "served",
      creditWithheldBecause: "awaiting_client_acknowledgement",
    });
    expect(act({ action: { kind: "insert_scaffold" } }).stage).toBe("guided_attempt");
    expect(act({ action: { kind: "say" } }).stage).toBe("explanation");
  });

  it("names a reteach after a misconception, scoped to the prerequisite on a bridge", () => {
    const record = act({ action: { kind: "remediate", approach: "manipulative" }, contract: view("g7-science-bridge-to-g5"), priorResponseClass: "misconception" });
    expect(record.stage).toBe("misconception_reteach");
    expect(record.constructId).toBe("ngss.5-PS1-1");
    expect(record.contract?.targetObjectiveId).toBe("aivo.sci.g7.ecosystems-matter-energy");
  });

  it("an unknown action kind asserts nothing", () => {
    expect(act({ action: { kind: "celebrate_with_confetti" } })).toMatchObject({ stage: "none", contentClass: "none", delivery: "none" });
  });

  it("says scoring is unavailable when the scope cannot produce scored evidence", () => {
    expect(act({ contract: view("unknown-age-no-plan") }).creditWithheldBecause).toBe("scoring_unavailable");
    expect(act({ contract: view("prek-art-play-observed") }).creditWithheldBecause).toBe("scoring_unavailable");
  });
});

describe("teaching act — what produced the turn", () => {
  it("a deterministic decision is never reported under a model's identity", () => {
    const record = normalizeTeachingAct({ decisionKind: "deterministic", action: null, contract: view("g6-math-equations"), serving: { ...OWNED, rejectedAttempts: 2 } });
    expect(record.source).toBe("deterministic");
    expect(record.serving).toMatchObject({ mode: "deterministic_fallback", modelId: null, deploymentId: null, artifactDigest: null, freshOwnedInference: false });
    // The rejected owned attempts are still counted, apart from what was served.
    expect(record.serving.rejectedAttempts).toBe(2);
    expect(record).toMatchObject({ delivery: "none", contentClass: "none", creditWithheldBecause: "no_model_content", supports: null });
  });

  it("separates fresh owned, cached owned, hosted and alias-only", () => {
    expect(act().source).toBe("owned_model_fresh");
    expect(act({ serving: { ...OWNED, cacheHit: true } })).toMatchObject({ source: "owned_model_cached", serving: { freshOwnedInference: false, cacheHit: true } });
    expect(act({ serving: { ...OWNED, artifactDigest: null } }).source).toBe("owned_model_cached");
    expect(act({ serving: { ...OWNED, artifactDigest: null } }).serving.freshOwnedInference).toBe(false);
    const hosted = act({ serving: { mode: "hosted_fallback", modelId: "vendor/model", artifactDigest: DIGEST, deploymentId: "dep-eval" } });
    expect(hosted.source).toBe("hosted_model");
    // A hosted answer never borrows owned artifact identity.
    expect(hosted.serving).toMatchObject({ artifactDigest: null, deploymentId: null, freshOwnedInference: false });
  });

  it("an unrecognised serving mode is deterministic, never owned", () => {
    expect(act({ serving: { ...OWNED, mode: "aivo_secret_mode" } }).source).toBe("deterministic");
  });
});

describe("fresh owned-model acceptance", () => {
  it("counts only a fresh, attributed, governed, served instructional act", () => {
    expect(countsTowardFreshOwnedAcceptance(act())).toBe(true);
  });

  it("excludes cached, hosted, deterministic, legacy-scoped and non-instructional acts", () => {
    const excluded = [
      act({ serving: { ...OWNED, cacheHit: true } }),
      act({ serving: { mode: "hosted_fallback", modelId: "vendor/model" } }),
      normalizeTeachingAct({ decisionKind: "deterministic", action: null, contract: view("g6-math-equations"), serving: OWNED }),
      act({ contract: null }),
      act({ action: { kind: "advance" } }),
      act({ action: { kind: "offer_break" } }),
      act({ serving: { ...OWNED, artifactDigest: null } }),
      act({ supports: { passed: false, enforced: [], unverified: [] } }),
    ];
    for (const record of excluded) expect(countsTowardFreshOwnedAcceptance(record)).toBe(false);
  });
});
