import type { LessonRewards } from "@/lib/api/lesson-shell";

/**
 * FX02: the BX04 award echoed by the lesson-shell complete response, handed
 * from the stage's completion card to the celebration screen. The client
 * never awards XP itself; null means the echo failed and the screen shows no
 * reward numbers rather than a guessed one.
 *
 * Scoped by (accountId, learnerId, sessionId) so switching learners or
 * sessions on a shared family/classroom tablet never leaks another child's
 * reward banner.
 */
export interface LessonRewardScope {
  accountId: string | null | undefined;
  learnerId: string | null | undefined;
  sessionId?: string | null | undefined;
}

/**
 * RT-01: what the celebration screen may say about the session that just
 * ended, captured from the stage's real SessionSummary at completion. The
 * screen never invents a name, a lesson or a recap line; with no recap it
 * shows no recap card.
 */
export interface LessonCompletionRecap {
  mode: "lesson" | "homework";
  learnerName: string | null;
  stars: number;
  mins: number;
  hintsUsed: number;
  breaks: number;
  independent: { solo: number; total: number } | null;
  goal: string | null;
}

const MAX_SCOPED_ENTRIES = 16;
const rewardsBySession = new Map<string, LessonRewards>();
const recapBySession = new Map<string, LessonCompletionRecap>();
const latestSessionByLearner = new Map<string, string>();

function learnerScopeKey(accountId: string | null | undefined, learnerId: string | null | undefined): string | null {
  const acct = typeof accountId === "string" ? accountId.trim() : "";
  const learner = typeof learnerId === "string" ? learnerId.trim() : "";
  if (!acct || !learner) return null;
  return `${acct}::${learner}`;
}

function sessionScopeKey(
  accountId: string | null | undefined,
  learnerId: string | null | undefined,
  sessionId: string | null | undefined,
): string | null {
  const learnerKey = learnerScopeKey(accountId, learnerId);
  const sess = typeof sessionId === "string" ? sessionId.trim() : "";
  if (!learnerKey || !sess) return null;
  return `${learnerKey}::${sess}`;
}

export function rememberLessonRewards(
  scope: LessonRewardScope,
  rewards: LessonRewards | null | undefined,
): void {
  const learnerKey = learnerScopeKey(scope.accountId, scope.learnerId);
  const sess = typeof scope.sessionId === "string" ? scope.sessionId.trim() : "";
  if (!learnerKey || !sess) return;
  const fullKey = `${learnerKey}::${sess}`;
  latestSessionByLearner.set(learnerKey, sess);
  if (!rewards) {
    rewardsBySession.delete(fullKey);
    return;
  }
  if (rewardsBySession.size >= MAX_SCOPED_ENTRIES && !rewardsBySession.has(fullKey)) {
    const oldest = rewardsBySession.keys().next().value;
    if (oldest) rewardsBySession.delete(oldest);
  }
  rewardsBySession.set(fullKey, rewards);
}

export function rememberLessonCompletion(
  scope: LessonRewardScope,
  recap: LessonCompletionRecap | null | undefined,
): void {
  const learnerKey = learnerScopeKey(scope.accountId, scope.learnerId);
  const sess = typeof scope.sessionId === "string" ? scope.sessionId.trim() : "";
  if (!learnerKey || !sess) return;
  const fullKey = `${learnerKey}::${sess}`;
  latestSessionByLearner.set(learnerKey, sess);
  if (!recap) {
    recapBySession.delete(fullKey);
    return;
  }
  if (recapBySession.size >= MAX_SCOPED_ENTRIES && !recapBySession.has(fullKey)) {
    const oldest = recapBySession.keys().next().value;
    if (oldest) recapBySession.delete(oldest);
  }
  recapBySession.set(fullKey, recap);
}

function resolveSessionKey(scope: LessonRewardScope | null | undefined): string | null {
  if (!scope) return null;
  const learnerKey = learnerScopeKey(scope.accountId, scope.learnerId);
  if (!learnerKey) return null;
  const explicitSess = typeof scope.sessionId === "string" ? scope.sessionId.trim() : "";
  const resolvedSess = explicitSess || latestSessionByLearner.get(learnerKey) || "";
  if (!resolvedSess) return null;
  return sessionScopeKey(scope.accountId, scope.learnerId, resolvedSess);
}

export function lastLessonCompletion(scope?: LessonRewardScope | null): LessonCompletionRecap | null {
  const fullKey = resolveSessionKey(scope);
  return fullKey ? recapBySession.get(fullKey) ?? null : null;
}

export function lastLessonRewards(scope?: LessonRewardScope | null): LessonRewards | null {
  const fullKey = resolveSessionKey(scope);
  return fullKey ? rewardsBySession.get(fullKey) ?? null : null;
}

export function clearLessonRewards(accountId?: string | null): void {
  if (!accountId) {
    rewardsBySession.clear();
    recapBySession.clear();
    latestSessionByLearner.clear();
    return;
  }
  const prefix = `${accountId.trim()}::`;
  for (const key of rewardsBySession.keys()) {
    if (key.startsWith(prefix)) rewardsBySession.delete(key);
  }
  for (const key of recapBySession.keys()) {
    if (key.startsWith(prefix)) recapBySession.delete(key);
  }
  for (const key of latestSessionByLearner.keys()) {
    if (key.startsWith(prefix)) latestSessionByLearner.delete(key);
  }
}

