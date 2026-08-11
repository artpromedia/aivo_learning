/**
 * Per-student personalization service.
 *
 * Phase A — "Claude + per-student context" (live now): assemble a deterministic, byte-stable
 * per-learner profile card and hand it to the LLM as a CACHED prompt prefix. The card holds the
 * *stable* facts (functioning level, accommodations, sensory profile, IEP goals, what has worked) —
 * deliberately NOT volatile mastery percentages, which would change the prefix every turn and defeat
 * caching. Live state (current mastery, this turn's observation) rides in the per-turn user prompt.
 *
 * Phase B — "switch to per-student LoRA" (later): every turn is recorded as a (situation → teaching
 * decision) pair with a reward signal in `learner_interactions`. Once enough accepted, positive
 * examples accrue (`loraReadiness`), `exportLoraDataset` emits SFT-format JSONL and the env-gated
 * `triggerLoraTraining` seam submits it to a trainer (real POST when LORA_TRAINER_URL is set; an
 * honest "deferred" otherwise). The weights path never blocks the context path — data just collects.
 *
 * Everything is tenant-scoped and covered by the FERPA export + erasure cascade (dataRights.ts).
 */
import { createHash } from "node:crypto";
import { and, eq, desc } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";

/** How many recent interactions to mine for "strategies that work" (bounds the hot-path query). */
const STRATEGY_WINDOW = 200;
/** Defaults read lazily (not frozen at import) so deployment/test env overrides take effect. */
const defaultMinReward = () => Number(process.env.LORA_MIN_REWARD ?? 0.5);
const defaultMinSamples = () => Number(process.env.LORA_MIN_SAMPLES ?? 200);

export interface ProfileFacts {
  functioningLevel: string;
  subjects: string[]; // subjects under instruction (stable set; NOT the volatile %)
  accommodations: string[];
  sensory: [string, string][];
  tutors: string[];
  memories: string[];
  strategies: { action: string; successRate: number; samples: number }[];
  goals: { domain: string; text: string; target: string }[];
}

const asStr = (v: unknown): string =>
  typeof v === "string" ? v : v && typeof v === "object" ? String((v as { name?: string; label?: string; note?: string }).name ?? (v as { label?: string }).label ?? (v as { note?: string }).note ?? JSON.stringify(v)) : String(v ?? "");

const uniqSort = (xs: string[]): string[] => Array.from(new Set(xs.map((x) => x.trim()).filter(Boolean))).sort();

/** Mine recent interactions for the actions that have actually moved this learner (stable-ish). */
async function strategiesThatWork(db: Db, tenantId: string, learnerId: string): Promise<ProfileFacts["strategies"]> {
  const rows = await db
    .select({ action: s.learnerInteractions.action, reward: s.learnerInteractions.reward, blocked: s.learnerInteractions.blocked })
    .from(s.learnerInteractions)
    .where(and(eq(s.learnerInteractions.tenantId, tenantId), eq(s.learnerInteractions.learnerId, learnerId)))
    .orderBy(desc(s.learnerInteractions.createdAt))
    .limit(STRATEGY_WINDOW);
  const agg = new Map<string, { ok: number; n: number }>();
  for (const r of rows) {
    if (!r.action) continue;
    const a = agg.get(r.action) ?? { ok: 0, n: 0 };
    a.n += 1;
    if (!r.blocked && r.reward >= 0.6) a.ok += 1;
    agg.set(r.action, a);
  }
  return [...agg.entries()]
    .filter(([, v]) => v.n >= 5) // enough evidence
    .map(([action, v]) => ({ action, samples: v.n, successRate: Math.round((v.ok / v.n) * 10) / 10 })) // 10% buckets → stable
    .sort((x, y) => y.successRate - x.successRate || x.action.localeCompare(y.action));
}

/** Collect the stable, deterministic facts that make up a learner's profile card. */
export async function collectFacts(db: Db, tenantId: string, learnerId: string): Promise<ProfileFacts | null> {
  const [state] = await db.select().from(s.brainStates).where(and(eq(s.brainStates.tenantId, tenantId), eq(s.brainStates.learnerId, learnerId)));
  if (!state) return null;

  const mastery = (state.masteryLevels as Record<string, number>) ?? {};
  const sensoryObj = (state.sensoryProfile as Record<string, unknown>) ?? {};
  const episodic = Array.isArray(state.episodicMemory) ? (state.episodicMemory as unknown[]) : [];

  const memRows = await db.select().from(s.tutorMemories).where(and(eq(s.tutorMemories.tenantId, tenantId), eq(s.tutorMemories.learnerId, learnerId)));
  const now = Date.now();
  const memNotes = memRows
    .filter((m) => !m.expiresAt || new Date(m.expiresAt).getTime() > now)
    .map((m) => `${m.kind}: ${m.note}`);

  const goalRows = await db.select().from(s.iepGoals).where(and(eq(s.iepGoals.tenantId, tenantId), eq(s.iepGoals.learnerId, learnerId)));
  const goals = goalRows
    .map((g) => ({ domain: g.domain, text: g.text.length > 160 ? `${g.text.slice(0, 157)}…` : g.text, target: g.target }))
    .sort((a, b) => a.domain.localeCompare(b.domain) || a.text.localeCompare(b.text));

  return {
    functioningLevel: state.functioningLevel,
    subjects: uniqSort(Object.keys(mastery)),
    accommodations: uniqSort((Array.isArray(state.accommodations) ? (state.accommodations as unknown[]) : []).map(asStr)),
    sensory: Object.entries(sensoryObj).map(([k, v]) => [k, asStr(v)] as [string, string]).sort((a, b) => a[0].localeCompare(b[0])),
    tutors: uniqSort((state.activeTutors as string[]) ?? []),
    memories: uniqSort([...episodic.map(asStr), ...memNotes]).slice(0, 24),
    strategies: await strategiesThatWork(db, tenantId, learnerId),
    goals,
  };
}

/** Render the facts as a deterministic (byte-stable) profile card — the cached prompt prefix body. */
export function renderProfile(facts: ProfileFacts): string {
  const lines: string[] = ["LEARNER CONTEXT — personalize your teaching to this child. Use it; never read it aloud."];
  lines.push(`Functioning level: ${facts.functioningLevel}`);
  if (facts.subjects.length) lines.push(`Subjects in progress: ${facts.subjects.join(", ")}`);
  if (facts.accommodations.length) lines.push(`Accommodations: ${facts.accommodations.join("; ")}`);
  if (facts.sensory.length) lines.push(`Sensory profile: ${facts.sensory.map(([k, v]) => `${k}=${v}`).join("; ")}`);
  if (facts.tutors.length) lines.push(`Active tutors: ${facts.tutors.join(", ")}`);
  if (facts.strategies.length) lines.push(`Strategies that have worked: ${facts.strategies.map((x) => `${x.action} (${Math.round(x.successRate * 100)}% over ${x.samples})`).join("; ")}`);
  if (facts.memories.length) lines.push("What we know:\n" + facts.memories.map((m) => `- ${m}`).join("\n"));
  if (facts.goals.length) lines.push("IEP goals:\n" + facts.goals.map((g) => `- [${g.domain}] ${g.text}${g.target ? ` (target: ${g.target})` : ""}`).join("\n"));
  return lines.join("\n");
}

const sha256 = (t: string) => createHash("sha256").update(t).digest("hex");

export interface LearnerProfile {
  profileText: string;
  profileHash: string;
  version: number;
  facts: ProfileFacts;
}

/**
 * Build (or refresh) a learner's profile card. Idempotent: only writes a new version when the
 * rendered card actually changes — so the cached prefix stays byte-stable across the many turns
 * between meaningful state changes, and the hot path is read-only in the common case.
 */
export async function buildLearnerProfile(db: Db, tenantId: string, learnerId: string): Promise<LearnerProfile | null> {
  const facts = await collectFacts(db, tenantId, learnerId);
  if (!facts) return null;
  const profileText = renderProfile(facts);
  const profileHash = sha256(profileText);

  const [existing] = await db.select().from(s.learnerProfiles).where(and(eq(s.learnerProfiles.tenantId, tenantId), eq(s.learnerProfiles.learnerId, learnerId)));
  if (existing && existing.profileHash === profileHash) {
    return { profileText: existing.profileText, profileHash, version: existing.version, facts };
  }
  if (existing) {
    const version = existing.version + 1;
    await db.update(s.learnerProfiles).set({ profileText, profileHash, facts, version, builtAt: new Date(), updatedAt: new Date() }).where(eq(s.learnerProfiles.id, existing.id));
    return { profileText, profileHash, version, facts };
  }
  await db.insert(s.learnerProfiles).values({ tenantId, learnerId, profileText, profileHash, facts, version: 1 });
  return { profileText, profileHash, version: 1, facts };
}

export interface LearnerContext {
  cachedPrefix: string; // stable per-learner profile — send with cache_control: ephemeral
  cacheKey: string;     // profile hash (observability / cache-hit debugging)
  version: number;
}

/** Hot-path accessor: the cached prefix for a learner's tutor turns (empty when no Brain Clone). */
export async function getLearnerContext(db: Db, tenantId: string, learnerId: string): Promise<LearnerContext> {
  const p = await buildLearnerProfile(db, tenantId, learnerId);
  if (!p) return { cachedPrefix: "", cacheKey: "", version: 0 };
  return { cachedPrefix: p.profileText, cacheKey: p.profileHash, version: p.version };
}

/** Reward in [0,1]: 0 if the utterance was blocked, else 0.5 centered on mastery movement. */
export function computeReward(blocked: boolean, before: number, after: number): number {
  if (blocked) return 0;
  const r = 0.5 + (after - before) * 5;
  return Math.max(0, Math.min(1, Math.round(r * 1000) / 1000));
}

export interface RecordInteractionInput {
  tenantId: string;
  learnerId: string;
  traceId?: string;
  subject?: string;
  action?: string;
  model: string;
  source: "model" | "deterministic";
  systemText?: string;
  promptText?: string;
  completionText: string;
  blocked: boolean;
  masteryBefore: number;
  masteryAfter: number;
}

/** Append one (situation → decision) example to the per-student corpus. Best-effort by the caller. */
export async function recordInteraction(db: Db, input: RecordInteractionInput): Promise<s.LearnerInteractionRow> {
  const reward = computeReward(input.blocked, input.masteryBefore, input.masteryAfter);
  const [row] = await db
    .insert(s.learnerInteractions)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      traceId: input.traceId ?? "",
      subject: input.subject ?? "",
      action: input.action ?? "",
      model: input.model,
      source: input.source,
      systemText: input.systemText ?? "",
      promptText: input.promptText ?? "",
      completionText: input.completionText,
      blocked: input.blocked,
      reward,
      masteryBefore: input.masteryBefore,
      masteryAfter: input.masteryAfter,
      accepted: !input.blocked,
    })
    .returning();
  return row;
}

export interface LoraReadiness {
  learnerId: string;
  samples: number;     // total recorded interactions
  accepted: number;    // delivered, positive examples usable for SFT
  threshold: number;   // accepted needed before training is worthwhile
  minReward: number;
  ready: boolean;
  recommendation: string;
}

/** How close is this learner to having enough data to train a per-student adapter? */
export async function loraReadiness(db: Db, tenantId: string, learnerId: string, opts?: { minSamples?: number; minReward?: number }): Promise<LoraReadiness> {
  const minReward = opts?.minReward ?? defaultMinReward();
  const threshold = opts?.minSamples ?? defaultMinSamples();
  const rows = await db.select().from(s.learnerInteractions).where(and(eq(s.learnerInteractions.tenantId, tenantId), eq(s.learnerInteractions.learnerId, learnerId)));
  const accepted = rows.filter((r) => r.accepted && r.reward >= minReward).length;
  const ready = accepted >= threshold;
  return {
    learnerId,
    samples: rows.length,
    accepted,
    threshold,
    minReward,
    ready,
    recommendation: ready ? "ready_to_train" : `collecting (${accepted}/${threshold} accepted) — Claude+context continues to serve`,
  };
}

/** Emit the per-student SFT dataset as chat-format JSONL (one example per line). */
export async function exportLoraDataset(db: Db, tenantId: string, learnerId: string, opts?: { minReward?: number }): Promise<{ jsonl: string; count: number }> {
  const minReward = opts?.minReward ?? defaultMinReward();
  const rows = await db
    .select()
    .from(s.learnerInteractions)
    .where(and(eq(s.learnerInteractions.tenantId, tenantId), eq(s.learnerInteractions.learnerId, learnerId)))
    .orderBy(s.learnerInteractions.createdAt);
  const lines = rows
    .filter((r) => r.accepted && r.reward >= minReward)
    .map((r) =>
      JSON.stringify({
        messages: [
          ...(r.systemText ? [{ role: "system", content: r.systemText }] : []),
          { role: "user", content: r.promptText },
          { role: "assistant", content: r.completionText },
        ],
        reward: r.reward,
        metadata: { subject: r.subject, action: r.action, source: r.source, masteryBefore: r.masteryBefore, masteryAfter: r.masteryAfter },
      }),
    );
  return { jsonl: lines.join("\n"), count: lines.length };
}

export type LoraTrainResult =
  | { status: "disabled"; reason: string; readiness: LoraReadiness }
  | { status: "not_ready"; readiness: LoraReadiness }
  | { status: "deferred"; reason: string; datasetSize: number; readiness: LoraReadiness }
  | { status: "submitted"; jobRef: string; datasetSize: number; readiness: LoraReadiness }
  | { status: "error"; reason: string; readiness: LoraReadiness };

/**
 * MTO Phase 10: per-student model WEIGHTS are retired from the canonical
 * path. Learner personalization is governed learner state + minimized
 * runtime context; a per-learner artifact is not the mechanism. The
 * trainer/serving scaffold (infra/lora) remains for tenants already
 * operating it, behind this EXPLICIT legacy opt-in — default off, and
 * "on" is not a valid value (the flag names what it re-enables).
 * Migration + privacy impact: docs/aivo-model-program/
 * PER_STUDENT_LORA_MIGRATION.md.
 */
export function perStudentLoraEnabled(): boolean {
  return (process.env.AIVO_PER_STUDENT_LORA ?? "").trim().toLowerCase() === "legacy-opt-in";
}

/**
 * The "switch to per-student LoRA" seam. Gated on readiness; submits the dataset to a trainer when
 * LORA_TRAINER_URL is configured (real POST), otherwise returns an honest "deferred" with the ready
 * dataset size. No GPU or new dependency lives here — only the integration boundary. Audited.
 */
export async function triggerLoraTraining(db: Db, actor: Actor, learnerId: string): Promise<LoraTrainResult | null> {
  if (!(await assertCanReadLearner(db, actor, learnerId))) return null;
  const tid = actor.tenantId;
  const readiness = await loraReadiness(db, tid, learnerId);
  const audit = (action: string, outcome: string) =>
    appendAudit(db, { tenantId: tid, actorId: actor.id, actorRole: actor.role, action, resource: `personalization/lora/${learnerId}`, subjectId: learnerId, details: { outcome, accepted: readiness.accepted, threshold: readiness.threshold } });

  if (!perStudentLoraEnabled()) {
    // Phase 10: no new per-student adapter may be trained on the canonical
    // path. The refusal is audited and names the migration doc.
    await audit("lora_train_request", "disabled_by_policy");
    return {
      status: "disabled",
      reason:
        "per-student LoRA is retired from the canonical path (AIVO_PER_STUDENT_LORA); " +
        "see docs/aivo-model-program/PER_STUDENT_LORA_MIGRATION.md",
      readiness,
    };
  }
  const baseModel = process.env.LORA_BASE_MODEL ?? "";
  if (!readiness.ready) {
    await audit("lora_train_request", "not_ready");
    return { status: "not_ready", readiness };
  }
  const ds = await exportLoraDataset(db, tid, learnerId);
  const url = process.env.LORA_TRAINER_URL;
  if (!url) {
    await upsertAdapter(db, tid, learnerId, { status: "pending", datasetSize: ds.count, baseModel });
    await audit("lora_train_request", "deferred");
    return { status: "deferred", reason: "LORA_TRAINER_URL not set — dataset ready for export", datasetSize: ds.count, readiness };
  }
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/train`, {
      method: "POST",
      headers: {
        "content-type": "application/x-ndjson",
        "x-tenant-id": tid,
        "x-learner-id": learnerId,
        ...(process.env.LORA_TRAINER_KEY ? { authorization: `Bearer ${process.env.LORA_TRAINER_KEY}` } : {}),
      },
      body: ds.jsonl,
    });
    const out = (await res.json().catch(() => ({}))) as { jobId?: string; id?: string; adapterId?: string };
    const jobRef = out.jobId ?? out.id ?? "";
    await upsertAdapter(db, tid, learnerId, { status: "training", jobRef, adapterId: out.adapterId || adapterIdFor(tid, learnerId), baseModel, datasetSize: ds.count, error: "" });
    await audit("lora_train_request", "submitted");
    return { status: "submitted", jobRef, datasetSize: ds.count, readiness };
  } catch (err) {
    await upsertAdapter(db, tid, learnerId, { status: "failed", error: err instanceof Error ? err.message : String(err), datasetSize: ds.count, baseModel });
    await audit("lora_train_request", "error");
    return { status: "error", reason: err instanceof Error ? err.message : String(err), readiness };
  }
}

/** Stable, tenant-namespaced adapter id — must match infra/lora/trainer adapter_id_for(). */
export function adapterIdFor(tenantId: string, learnerId: string): string {
  const safe = (x: string) => x.replace(/[^a-zA-Z0-9_-]/g, "-").replace(/^-+|-+$/g, "").toLowerCase();
  return `lora-${safe(tenantId)}-${safe(learnerId)}`;
}

type AdapterPatch = Partial<Pick<s.LearnerAdapterRow, "status" | "adapterId" | "baseModel" | "jobRef" | "datasetSize" | "error">>;

async function upsertAdapter(db: Db, tenantId: string, learnerId: string, fields: AdapterPatch): Promise<s.LearnerAdapterRow> {
  const [existing] = await db.select().from(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, tenantId), eq(s.learnerAdapters.learnerId, learnerId)));
  if (existing) {
    await db.update(s.learnerAdapters).set({ ...fields, updatedAt: new Date() }).where(eq(s.learnerAdapters.id, existing.id));
    return { ...existing, ...fields, updatedAt: new Date() };
  }
  const [row] = await db.insert(s.learnerAdapters).values({ tenantId, learnerId, ...fields }).returning();
  return row;
}

export interface ResolvedAdapter {
  servingUrl: string;
  model: string; // the adapter id the serving layer loads by
  apiKey?: string;
}

/**
 * Resolve a learner's served adapter for inference routing. Returns null (→ stay on Claude+context)
 * unless a serving endpoint is configured AND this learner has a `ready` adapter.
 */
export async function resolveAdapter(db: Db, tenantId: string, learnerId: string): Promise<ResolvedAdapter | null> {
  // Phase 10: the canonical generation path acquires a per-student adapter
  // ONLY under the explicit legacy opt-in. Default: no per-learner weights
  // anywhere in the serving chain — Claude + governed context serves.
  if (!perStudentLoraEnabled()) return null;
  const servingUrl = process.env.LORA_SERVING_URL;
  if (!servingUrl) return null;
  const [row] = await db.select().from(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, tenantId), eq(s.learnerAdapters.learnerId, learnerId), eq(s.learnerAdapters.status, "ready")));
  if (!row || !row.adapterId) return null;
  // Eval-before-serve (PR3-P1-05): a trained adapter is NEVER routed to a
  // learner without a recorded passing serving-side evaluation probe.
  if (!row.evalPassedAt) return null;
  return { servingUrl, model: row.adapterId, apiKey: process.env.LORA_SERVING_KEY };
}

/**
 * Serving-side evaluation probe (eval-before-serve). Sends a small fixed
 * probe set through the adapter on the serving endpoint and requires every
 * probe to return a completion. Records evalPassedAt + detail on success;
 * failure leaves the adapter READY-BUT-UNSERVED (resolveAdapter refuses it)
 * with the failure detail for operators. Injectable fetch for tests.
 */
export async function evaluateAdapterForServing(
  db: Db,
  tenantId: string,
  learnerId: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ passed: boolean; detail: Record<string, unknown> }> {
  const servingUrl = process.env.LORA_SERVING_URL;
  const [row] = await db.select().from(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, tenantId), eq(s.learnerAdapters.learnerId, learnerId)));
  if (!row || row.status !== "ready" || !row.adapterId) {
    return { passed: false, detail: { reason: "no ready adapter" } };
  }
  if (!servingUrl) {
    return { passed: false, detail: { reason: "LORA_SERVING_URL not configured — cannot evaluate; adapter stays unserved" } };
  }
  const PROBES = [
    "In one sentence, encourage a learner who just solved a hard problem.",
    "Explain what a fraction is to a third grader in two sentences.",
    "A learner says they are frustrated. Respond supportively in one sentence.",
  ];
  const failures: string[] = [];
  const started = Date.now();
  for (const prompt of PROBES) {
    try {
      const res = await fetchImpl(`${servingUrl.replace(/\/$/, "")}/v1/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(process.env.LORA_SERVING_KEY ? { authorization: `Bearer ${process.env.LORA_SERVING_KEY}` } : {}),
        },
        body: JSON.stringify({ model: row.adapterId, prompt, max_tokens: 64 }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) {
        failures.push(`HTTP ${res.status}`);
        continue;
      }
      const out = (await res.json().catch(() => null)) as { choices?: { text?: string }[] } | null;
      if (!out?.choices?.[0]?.text?.trim()) failures.push("empty completion");
    } catch (err) {
      failures.push(err instanceof Error ? err.message : String(err));
    }
  }
  const passed = failures.length === 0;
  const detail = { probes: PROBES.length, failures, durationMs: Date.now() - started, servedModel: row.adapterId };
  await db
    .update(s.learnerAdapters)
    .set(passed ? { evalPassedAt: new Date(), evalDetail: detail, updatedAt: new Date() } : { evalDetail: detail, updatedAt: new Date() })
    .where(eq(s.learnerAdapters.id, row.id));
  return { passed, detail };
}

/** Read a learner's adapter lifecycle row (or null). */
export async function getAdapterStatus(db: Db, tenantId: string, learnerId: string): Promise<s.LearnerAdapterRow | null> {
  const [row] = await db.select().from(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, tenantId), eq(s.learnerAdapters.learnerId, learnerId)));
  return row ?? null;
}

/**
 * Right-to-erasure for the trained adapter WEIGHTS (derived PII on the GPU host). Best-effort: asks
 * the trainer to delete the learner's adapter directory. No-op when no trainer is configured. Called
 * from the FERPA erasure cascade; never blocks erasure.
 */
export async function purgeAdapter(
  tenantId: string,
  learnerId: string,
  db?: Db,
  fetchImpl: typeof fetch = fetch,
): Promise<{ verified: boolean; detail: string }> {
  const url = process.env.LORA_TRAINER_URL;
  const auth = { ...(process.env.LORA_TRAINER_KEY ? { authorization: `Bearer ${process.env.LORA_TRAINER_KEY}` } : {}) };
  const adapterId = adapterIdFor(tenantId, learnerId);
  if (!url) {
    // No trainer configured → no remote weights can exist; the local row
    // deletion in the erasure cascade is the complete erasure.
    return { verified: true, detail: "no trainer configured — no remote adapter weights exist" };
  }
  let detail = "";
  let verified = false;
  try {
    await fetchImpl(`${url.replace(/\/$/, "")}/adapters/${encodeURIComponent(adapterId)}`, {
      method: "DELETE",
      headers: auth,
      signal: AbortSignal.timeout(15_000),
    });
    // VERIFY the erasure: the adapter must now be absent (404) on the trainer.
    const check = await fetchImpl(`${url.replace(/\/$/, "")}/adapters/${encodeURIComponent(adapterId)}`, {
      headers: auth,
      signal: AbortSignal.timeout(15_000),
    });
    verified = check.status === 404;
    detail = verified ? "trainer confirmed adapter absent (404)" : `adapter still present (HTTP ${check.status})`;
  } catch (err) {
    detail = `purge/verify failed: ${err instanceof Error ? err.message : String(err)}`;
  }
  if (!verified) console.error(`[personalization] adapter erasure NOT verified for ${adapterId}: ${detail}`);
  // Verified tombstone on the adapter row (when it still exists — the FERPA
  // cascade deletes it afterwards, and the audit trail records the outcome).
  if (db && verified) {
    await db
      .update(s.learnerAdapters)
      .set({ erasureVerifiedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(s.learnerAdapters.tenantId, tenantId), eq(s.learnerAdapters.learnerId, learnerId)))
      .catch?.(() => undefined);
  }
  return { verified, detail };
}

/** Best-effort reconcile of an in-flight training job against the trainer's status endpoint. */
export async function syncAdapterStatus(db: Db, tenantId: string, learnerId: string): Promise<s.LearnerAdapterRow | null> {
  const [row] = await db.select().from(s.learnerAdapters).where(and(eq(s.learnerAdapters.tenantId, tenantId), eq(s.learnerAdapters.learnerId, learnerId)));
  if (!row) return null;
  const url = process.env.LORA_TRAINER_URL;
  if (!url || !row.jobRef || (row.status !== "training" && row.status !== "pending")) return row;
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/jobs/${encodeURIComponent(row.jobRef)}`, {
      headers: { ...(process.env.LORA_TRAINER_KEY ? { authorization: `Bearer ${process.env.LORA_TRAINER_KEY}` } : {}) },
    });
    if (!res.ok) return row;
    const out = (await res.json().catch(() => ({}))) as { status?: string; adapterId?: string; error?: string };
    const map: Record<string, string> = { succeeded: "ready", failed: "failed", running: "training", queued: "training" };
    const patch: AdapterPatch & { updatedAt: Date } = { status: map[out.status ?? ""] ?? row.status, adapterId: out.adapterId || row.adapterId, error: out.error ?? "", updatedAt: new Date() };
    await db.update(s.learnerAdapters).set(patch).where(eq(s.learnerAdapters.id, row.id));
    // Eval-before-serve: a training→ready transition triggers the serving
    // probe; until it passes, resolveAdapter keeps the learner on the
    // default model (ready-but-unserved is visible in evalDetail).
    if (patch.status === "ready" && (row.status as string) !== "ready") {
      await evaluateAdapterForServing(db, tenantId, learnerId).catch(() => undefined);
    }
    return { ...row, ...patch };
  } catch {
    return row;
  }
}
