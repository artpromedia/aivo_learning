/**
 * DB-aware loader for the baseline access-mode states (audit B14): gathers
 * the server truths `deriveAccessModeStates` needs — the learner's access
 * context, any adaptive-profile revision still awaiting adult review that
 * declares AAC/partner, and speech-eval-svc's capture verdict — and the
 * construct restrictions of the learner's resolved bank.
 *
 * Shared by `GET /api/assessment/baseline/access-modes`, the
 * `PUT /api/assessment/baseline/access-preferences` gate and the
 * `POST /api/baseline/:learnerId/start` gate, so one rule decides what a
 * mode's state is wherever it is asked. Never throws for a side-store
 * failure: the pending-review read degrades to "none", the bank to the
 * policy list, speech to `unavailable` — each with its honest `source`.
 */
import { and, desc, eq, ne } from "drizzle-orm";
import { learnerAdaptiveProfiles } from "@aivo/db";
import {
  EMPTY_ACCESS_CONTEXT,
  deriveAccessFromProfileRevision,
  loadBaselineAccessContext,
  type BaselineAccessContext,
} from "./baseline-access-context.js";
import {
  constructRestrictionsFor,
  deriveAccessModeStates,
  loadSpeechCapability,
  type AccessModeStatus,
  type ConstructRestriction,
  type PendingAccessReview,
  type SpeechCapability,
} from "./baseline-access-modes.js";
import { resolveBaselineSnapshot } from "./baseline-bank-provider.js";
import { resolveLearnerInstructionLanguage } from "./learner-instruction-language.js";
import type { BankSnapshot } from "./baseline-bank.js";

type MinimalLog = { warn: (obj: object, msg?: string) => void; info?: (obj: object, msg?: string) => void };

export interface AccessModeLearner {
  id: string;
  tenantId: string;
  parentId?: string | null;
  gradeLevel?: string | null;
}

/** BCP-47 tag speech-eval-svc is configured with for a learner locale. */
const LOCALE_TO_SPEECH_TAG: Record<string, string> = {
  en: "en-US",
  es: "es-ES",
  fr: "fr-FR",
  de: "de-DE",
  pt: "pt-BR",
  zh: "zh-CN",
  ja: "ja-JP",
  ko: "ko-KR",
  ar: "ar-SA",
  hi: "hi-IN",
};

export function speechTagForLocale(locale: string | null | undefined): string {
  const raw = (locale ?? "en").trim();
  if (!raw) return "en-US";
  if (raw.includes("-")) return raw;
  return LOCALE_TO_SPEECH_TAG[raw.toLowerCase()] ?? raw;
}

/**
 * The newest adaptive-profile revision that is NOT the governing (approved)
 * one and declares AAC / a partner-type response mode — the "someone said
 * so, no adult has confirmed yet" signal behind `pending_review`.
 */
export async function loadPendingAccessReview(
  db: any,
  learner: AccessModeLearner,
  log?: MinimalLog,
): Promise<PendingAccessReview | null> {
  try {
    const [row] = await db
      .select({
        id: learnerAdaptiveProfiles.id,
        accessProfile: learnerAdaptiveProfiles.accessProfile,
        reviewStatus: learnerAdaptiveProfiles.reviewStatus,
      })
      .from(learnerAdaptiveProfiles)
      .where(
        and(
          eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
          eq(learnerAdaptiveProfiles.learnerId, learner.id),
          ne(learnerAdaptiveProfiles.reviewStatus, "approved"),
          ne(learnerAdaptiveProfiles.reviewStatus, "rejected"),
          ne(learnerAdaptiveProfiles.reviewStatus, "superseded"),
        ),
      )
      .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
      .limit(1);
    if (!row) return null;
    const derived = deriveAccessFromProfileRevision((row.accessProfile as Record<string, unknown>) ?? null);
    if (!derived.requiresAAC && !derived.responseMode) return null;
    return { requiresAAC: derived.requiresAAC, responseMode: derived.responseMode, revisionId: String(row.id) };
  } catch (err) {
    log?.warn({ err_message: (err as Error)?.message }, "baseline_access_modes_pending_review_unavailable");
    return null;
  }
}

export interface LoadedAccessModes {
  modes: AccessModeStatus[];
  accessContext: BaselineAccessContext;
  pendingReview: PendingAccessReview | null;
  speech: SpeechCapability | null;
  speechLanguage: string | null;
}

/**
 * Load everything and derive the states. `includeSpeech:false` skips the
 * speech-eval network call (the start gate only needs it when the requested
 * mode is speech); the speech entry is then reported as `unavailable` with
 * reason `not_evaluated` so a caller can never mistake "not asked" for
 * "ready".
 */
export async function loadAccessModeStates(
  db: any,
  input: {
    learner: AccessModeLearner;
    accessContext?: BaselineAccessContext;
    includeSpeech: boolean;
    authorization?: string;
    fetchImpl?: typeof fetch;
    log?: MinimalLog;
  },
): Promise<LoadedAccessModes> {
  const { learner } = input;
  let accessContext = input.accessContext ?? EMPTY_ACCESS_CONTEXT;
  if (!input.accessContext) {
    try {
      accessContext = await loadBaselineAccessContext(db, learner.id, learner.tenantId, learner.parentId ?? null);
    } catch (err) {
      input.log?.warn({ err_message: (err as Error)?.message }, "baseline_access_modes_context_load_failed");
    }
  }
  const pendingReview = await loadPendingAccessReview(db, learner, input.log);

  let speech: SpeechCapability | null = null;
  let speechLanguage: string | null = null;
  if (input.includeSpeech) {
    let locale = "en";
    try {
      const instruction = await resolveLearnerInstructionLanguage(db, {
        learnerId: learner.id,
        tenantId: learner.tenantId ?? null,
        log: input.log ? { warn: (obj: unknown, msg: string) => input.log!.warn((obj ?? {}) as object, msg) } : undefined,
      });
      locale = instruction.locale;
    } catch {
      /* default English */
    }
    speechLanguage = speechTagForLocale(locale);
    speech = await loadSpeechCapability({
      learnerId: learner.id,
      lang: speechLanguage,
      authorization: input.authorization,
      fetchImpl: input.fetchImpl,
      log: input.log,
    });
  }

  const modes = deriveAccessModeStates({
    accessContext,
    pendingReview,
    speech: speech ?? { reachable: false, configured: true, captureSupported: false, reasons: ["not_evaluated"], mode: null },
  });
  return { modes, accessContext, pendingReview, speech, speechLanguage };
}

/**
 * The construct restrictions for this learner's bank. Resolving the bank
 * can legitimately fail (no frozen bank for the grade yet, an adult band,
 * PreK) — then the policy list is reported with `source: "policy"`.
 */
export async function loadConstructRestrictions(
  db: any,
  learner: AccessModeLearner,
  log?: MinimalLog,
): Promise<{ source: "bank" | "policy"; restrictions: ConstructRestriction[]; bank: { bankId: string; bankVersion: string } | null }> {
  let snapshot: BankSnapshot | null = null;
  try {
    snapshot = await resolveBaselineSnapshot(db, { learnerId: learner.id, gradeBand: learner.gradeLevel ?? null });
  } catch (err) {
    log?.info?.({ err_message: (err as Error)?.message }, "baseline_access_modes_bank_unresolved");
  }
  const { source, restrictions } = constructRestrictionsFor(snapshot);
  return { source, restrictions, bank: snapshot ? { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion } : null };
}
