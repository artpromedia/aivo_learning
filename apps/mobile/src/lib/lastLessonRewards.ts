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

const MAX_SCOPED_ENTRIES = 16;
const rewardsBySession = new Map<string, LessonRewards>();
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

export function lastLessonRewards(scope?: LessonRewardScope | null): LessonRewards | null {
  if (!scope) return null;
  const learnerKey = learnerScopeKey(scope.accountId, scope.learnerId);
  if (!learnerKey) return null;
  const explicitSess = typeof scope.sessionId === "string" ? scope.sessionId.trim() : "";
  const resolvedSess = explicitSess || latestSessionByLearner.get(learnerKey) || "";
  if (!resolvedSess) return null;
  const fullKey = sessionScopeKey(scope.accountId, scope.learnerId, resolvedSess);
  return fullKey ? rewardsBySession.get(fullKey) ?? null : null;
}

export function clearLessonRewards(accountId?: string | null): void {
  if (!accountId) {
    rewardsBySession.clear();
    latestSessionByLearner.clear();
    return;
  }
  const prefix = `${accountId.trim()}::`;
  for (const key of rewardsBySession.keys()) {
    if (key.startsWith(prefix)) rewardsBySession.delete(key);
  }
  for (const key of latestSessionByLearner.keys()) {
    if (key.startsWith(prefix)) latestSessionByLearner.delete(key);
  }
}

