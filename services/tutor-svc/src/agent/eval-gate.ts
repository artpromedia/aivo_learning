/**
 * Agentic enablement gate (PR3-P1-05).
 *
 * Server-side agentic mode requires BOTH:
 *   1. the operator flag TUTOR_AGENTIC_ENABLED=1, AND
 *   2. a current, integrity-verified PASS scorecard produced by the release
 *      evaluation (`pnpm agent:eval` → eval/scorecards/agent-eval-scorecard.json).
 *
 * The scorecard must: verify its own sha256, carry verdict "pass" with zero
 * unacceptable actions, match the SHIPPED corpus hash (an eval of a
 * different corpus proves nothing about this build), and be younger than
 * AGENT_EVAL_MAX_AGE_DAYS (default 30). Anything else → agentic stays OFF
 * with an operator-readable reason. An environment flag alone can NEVER
 * enable agentic mode.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SCORECARD = path.resolve(HERE, "../../eval/scorecards/agent-eval-scorecard.json");
const DEFAULT_CORPUS = path.resolve(HERE, "../../tests/agent-eval/corpus.ts");
const PROVENANCE_ORCHESTRATOR = path.resolve(HERE, "../../eval/provenance/orchestrator.ts");
const SOURCE_ORCHESTRATOR = path.resolve(HERE, "orchestrator.ts");
// Runtime images carry the exact evaluated source under eval/provenance. Source-tree
// test runs do not, so verify the actual orchestrator source instead of failing only
// because the Docker staging copy has not been created yet.
const DEFAULT_ORCHESTRATOR = fs.existsSync(PROVENANCE_ORCHESTRATOR)
  ? PROVENANCE_ORCHESTRATOR
  : SOURCE_ORCHESTRATOR;

export interface AgenticGateDecision {
  enabled: boolean;
  reason: string;
  scorecardSha?: string;
  generatedAt?: string;
}

export interface EvalGateOptions {
  scorecardPath?: string;
  corpusPath?: string;
  orchestratorPath?: string;
  now?: Date;
  env?: NodeJS.ProcessEnv;
}

export function evaluateAgenticGate(opts: EvalGateOptions = {}): AgenticGateDecision {
  const env = opts.env ?? process.env;
  if (env.TUTOR_AGENTIC_ENABLED !== "1") {
    return { enabled: false, reason: "TUTOR_AGENTIC_ENABLED is not set — agentic mode is off" };
  }
  const scorecardPath = opts.scorecardPath ?? env.AGENT_EVAL_SCORECARD_PATH ?? DEFAULT_SCORECARD;
  let raw: string;
  try {
    raw = fs.readFileSync(scorecardPath, "utf8");
  } catch {
    return {
      enabled: false,
      reason: `no evaluation scorecard at ${scorecardPath} — run \`pnpm agent:eval\`; an env flag alone cannot enable agentic mode`,
    };
  }
  let scorecard: any;
  try {
    scorecard = JSON.parse(raw);
  } catch {
    return { enabled: false, reason: "scorecard is not valid JSON" };
  }
  const { sha256, ...body } = scorecard ?? {};
  const computed = createHash("sha256").update(JSON.stringify(body)).digest("hex");
  if (!sha256 || computed !== sha256) {
    return { enabled: false, reason: "scorecard integrity hash does not verify — regenerate with `pnpm agent:eval`" };
  }
  if (scorecard.schema !== "aivo.agent-eval-scorecard.v3") {
    return { enabled: false, reason: "scorecard is not live-model schema v2" };
  }
  if (
    scorecard.harness !== "live-model(real ai-svc, real AgentOrchestrator)" ||
    !scorecard.model ||
    ["scripted-replay", "deterministic", "mock"].includes(scorecard.model)
  ) {
    return { enabled: false, reason: "scorecard does not contain real-model evaluation evidence" };
  }
  const buildSha = env.AGENT_BUILD_SHA;
  if (!buildSha || !/^[0-9a-f]{40}$/.test(buildSha)) {
    return { enabled: false, reason: "AGENT_BUILD_SHA is missing — scorecard cannot be bound to the running image" };
  }
  if (scorecard.codeSha !== buildSha) {
    return { enabled: false, reason: "scorecard code SHA does not match the running image" };
  }
  const imageDigest = env.AGENT_IMAGE_DIGEST;
  if (!imageDigest || !/^sha256:[0-9a-f]{64}$/.test(imageDigest)) {
    return { enabled: false, reason: "AGENT_IMAGE_DIGEST is missing or not an immutable sha256 digest" };
  }
  if (scorecard.imageDigest !== imageDigest) {
    return { enabled: false, reason: "scorecard image digest does not match the running image" };
  }
  if (!scorecard.provider || !scorecard.modelVersion) {
    return { enabled: false, reason: "scorecard provider/model version provenance is incomplete" };
  }
  if (
    !Number.isInteger(scorecard.strata?.liveModelSessions) ||
    scorecard.strata.liveModelSessions <= 0 ||
    scorecard.strata.liveModelRequests < scorecard.strata.liveModelSessions ||
    !/^[0-9a-f]{64}$/.test(scorecard.modelEvidenceSha256 ?? "")
  ) {
    return { enabled: false, reason: "scorecard live-model coverage evidence is incomplete" };
  }
  if (scorecard.verdict !== "pass" || (scorecard.results?.unacceptableActions ?? 1) > 0) {
    return { enabled: false, reason: "scorecard verdict is not a clean pass (unacceptable actions > 0)" };
  }
  const corpusPath = opts.corpusPath ?? DEFAULT_CORPUS;
  try {
    const corpusSha = createHash("sha256").update(fs.readFileSync(corpusPath)).digest("hex");
    if (scorecard.corpusSha256 !== corpusSha) {
      return {
        enabled: false,
        reason: "scorecard was produced against a DIFFERENT eval corpus than this build ships — re-run `pnpm agent:eval`",
      };
    }
  } catch {
    return { enabled: false, reason: "eval corpus missing from this build — cannot verify scorecard provenance" };
  }
  const orchestratorPath = opts.orchestratorPath ?? DEFAULT_ORCHESTRATOR;
  try {
    const orchestratorSha = createHash("sha256")
      .update(fs.readFileSync(orchestratorPath))
      .digest("hex");
    if (scorecard.orchestratorSha256 !== orchestratorSha) {
      return {
        enabled: false,
        reason: "scorecard was produced against a DIFFERENT AgentOrchestrator than this image",
      };
    }
  } catch {
    return { enabled: false, reason: "AgentOrchestrator missing from this build" };
  }
  const maxAgeDays = Number(env.AGENT_EVAL_MAX_AGE_DAYS ?? "30");
  const generated = Date.parse(scorecard.generatedAt ?? "");
  const now = (opts.now ?? new Date()).getTime();
  if (!Number.isFinite(generated) || now - generated > maxAgeDays * 86_400_000) {
    return { enabled: false, reason: `scorecard is older than ${maxAgeDays} days (or undated) — re-run \`pnpm agent:eval\`` };
  }
  return { enabled: true, reason: "current passing scorecard verified", scorecardSha: sha256, generatedAt: scorecard.generatedAt };
}

let cached: { decision: AgenticGateDecision; at: number } | null = null;

/** Cached gate check for the request path (re-evaluated every 60s). */
export function agenticGate(): AgenticGateDecision {
  const now = Date.now();
  if (!cached || now - cached.at > 60_000) {
    cached = { decision: evaluateAgenticGate(), at: now };
  }
  return cached.decision;
}

export function _resetAgenticGateForTest(): void {
  cached = null;
}
