/**
 * Durable Activation v2 cursor — the exact onboardingProgress.ts pattern
 * (injected store, sanitized keys, parse-fail-safe, projection revalidation)
 * re-pointed at the activation step vocabulary. The stored record is an
 * offline HINT; on resume it is revalidated against server truth and the flow
 * re-opens at the FIRST step whose server state is missing (fail-closed).
 * Pure + alias-free: runs under `node --experimental-strip-types --test`.
 */
import { ACTIVATION_STEPS, type ActivationStep } from "./activationMachine.ts";

export interface ActivationCursor {
  step: ActivationStep;
  substep?: "basics" | "priorities" | "sensory";
  questionIndex?: number;
  /** Written ONLY after a server-confirmed free activation or purchase. */
  planResolved?: boolean;
  updatedAt: string;
}

export interface ProgressStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

function safeId(id: string): string {
  return String(id).replace(/[^A-Za-z0-9._-]/g, "_");
}
export function cursorKeyFor(userId: string, learnerId: string | null): string {
  return `aivo.activation.${safeId(userId)}.${learnerId ? safeId(learnerId) : "pre-learner"}`;
}
export function cursorPointerKeyFor(userId: string): string {
  return `aivo.activation.${safeId(userId)}.last-learner`;
}

export function parseStoredCursor(raw: string | null | undefined): ActivationCursor | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<ActivationCursor>;
    if (!v || typeof v !== "object") return null;
    if (!ACTIVATION_STEPS.includes(v.step as ActivationStep)) return null;
    if (typeof v.updatedAt !== "string") return null;
    return v as ActivationCursor;
  } catch {
    return null;
  }
}

export async function saveCursor(
  store: ProgressStore,
  userId: string,
  learnerId: string | null,
  cursor: ActivationCursor,
): Promise<void> {
  await store.setItem(cursorKeyFor(userId, learnerId), JSON.stringify(cursor));
  await store.setItem(cursorPointerKeyFor(userId), learnerId ?? "pre-learner");
}

export async function clearCursor(
  store: ProgressStore,
  userId: string,
  learnerId: string | null,
): Promise<void> {
  await store.removeItem(cursorKeyFor(userId, learnerId));
}

/** Server truth used to revalidate a stored cursor (all reads injected). */
export interface ActivationServerTruth {
  /** Consent row exists at the CURRENT policy version (null = none/stale). */
  consentVersion: string | null;
  learnerExists: boolean;
  snapshotAnsweredCount: number; // 0..6
  previewReady: boolean;
  /** True only for explicit server-confirmed plan resolution (Free or paid). */
  planResolved: boolean;
  firstSessionDone: boolean;
}

/**
 * Fail-closed revalidation: walk the canonical order and return the earliest
 * step whose server truth is missing. A device cursor may only ever move the
 * flow BACKWARD from what it claims, never forward past server truth.
 */
export function revalidateCursor(
  stored: ActivationCursor | null,
  truth: ActivationServerTruth,
): ActivationCursor {
  const now = new Date().toISOString();
  if (truth.consentVersion == null)
    return { step: "authority", updatedAt: now };
  if (!truth.learnerExists)
    return { step: "learnerBasics", substep: "basics", updatedAt: now };
  if (truth.snapshotAnsweredCount < 6)
    return {
      step: "snapshot",
      questionIndex: Math.min(Math.max(truth.snapshotAnsweredCount, 0), 5),
      updatedAt: now,
    };
  if (!truth.previewReady) return { step: "preview", updatedAt: now };
  if (!truth.planResolved) return { step: "plan", updatedAt: now };
  if (!truth.firstSessionDone) return { step: "handoff", updatedAt: now };
  // Everything server-confirmed: honor a stored home cursor, else home.
  return stored?.step === "home" ? stored : { step: "home", updatedAt: now };
}
