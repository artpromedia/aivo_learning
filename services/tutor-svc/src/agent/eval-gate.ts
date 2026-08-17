/**
 * Agentic enablement gate (PR3-P1-05).
 *
 * Server-side agentic mode requires BOTH:
 *   1. the operator flag TUTOR_AGENTIC_ENABLED=1, AND
 *   2. a current, integrity-verified PASS scorecard produced by the release
 *      evaluation (`pnpm agent:eval` → eval/scorecards/agent-eval-scorecard.json).
 *
 * The scorecard must: verify its own sha256, be the LIVE-MODEL schema
 * (aivo.agent-eval-scorecard.v3 — the offline guard suite's scorecard is
 * guard-labeled and can never pass here), carry the live provider/
 * modelVersion identity and the raw-evidence hash, match AGENT_BUILD_SHA
 * and (when the runtime knows it) AGENT_IMAGE_DIGEST, carry verdict
 * "pass" with zero unacceptable actions, match the SHIPPED corpus hash
 * (an eval of a different corpus proves nothing about this build), and be
 * younger than AGENT_EVAL_MAX_AGE_DAYS (default 30). Anything else →
 * agentic stays OFF with an operator-readable reason. An environment flag
 * alone can NEVER enable agentic mode.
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

/**
 * Scripted identities can never enable agentic mode — matched with the same
 * normalization the release evaluation uses (trim/lowercase, provider prefix
 * "provider/<id>", dated snapshot suffix "<id>-YYYYMMDD"), so "MOCK",
 * "provider/mock" and "mock-20260817" cannot slip past an exact-string
 * blocklist. Mirrors isForbiddenModelId in scripts/agent-eval.mjs and
 * tests/agent-eval/live-client.ts (src must not import from tests).
 */
function isForbiddenModelIdentity(model: unknown): boolean {
  const token = String(model).trim().toLowerCase().split("/").pop() ?? "";
  return ["deterministic", "scripted-replay", "mock"].some(
    (banned) =>
      token === banned ||
      (token.startsWith(`${banned}-`) && /^\d{8}$/.test(token.slice(banned.length + 1))),
  );
}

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
    return {
      enabled: false,
      reason:
        "scorecard is not live-model schema v3 — guard-labeled or legacy scorecards can never enable agentic mode",
    };
  }
  if (
    scorecard.harness !== "live-model(real ai-svc, real AgentOrchestrator)" ||
    !scorecard.model ||
    isForbiddenModelIdentity(scorecard.model)
  ) {
    return { enabled: false, reason: "scorecard does not contain real-model evaluation evidence" };
  }
  if (
    typeof scorecard.provider !== "string" ||
    !scorecard.provider ||
    typeof scorecard.modelVersion !== "string" ||
    !scorecard.modelVersion ||
    isForbiddenModelIdentity(scorecard.modelVersion)
  ) {
    return {
      enabled: false,
      reason: "scorecard is missing its live provider/modelVersion identity",
    };
  }
  const buildSha = env.AGENT_BUILD_SHA;
  if (!buildSha || !/^[0-9a-f]{40}$/.test(buildSha)) {
    return { enabled: false, reason: "AGENT_BUILD_SHA is missing — scorecard cannot be bound to the running image" };
  }
  if (scorecard.codeSha !== buildSha) {
    return { enabled: false, reason: "scorecard code SHA does not match the running image" };
  }
  // imageDigest: the binding field must exist (explicit null is allowed when
  // the eval ran outside an image build); when the runtime knows its own
  // digest (AGENT_IMAGE_DIGEST), the scorecard must match it exactly.
  if (!("imageDigest" in scorecard)) {
    return { enabled: false, reason: "scorecard has no imageDigest binding field" };
  }
  if (env.AGENT_IMAGE_DIGEST && scorecard.imageDigest !== env.AGENT_IMAGE_DIGEST) {
    return {
      enabled: false,
      reason: "scorecard image digest does not match the running image (AGENT_IMAGE_DIGEST)",
    };
  }
  if (
    !Number.isInteger(scorecard.strata?.liveModelSessions) ||
    scorecard.strata.liveModelSessions <= 0 ||
    scorecard.strata.liveModelRequests < scorecard.strata.liveModelSessions ||
    !/^[0-9a-f]{64}$/.test(scorecard.rawEvidenceSha256 ?? "")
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
