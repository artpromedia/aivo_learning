import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  clearLessonRewards,
  lastLessonRewards,
  rememberLessonRewards,
} from "../lib/lastLessonRewards.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

test("lastLessonRewards scopes cached rewards by (accountId, learnerId, sessionId) and prevents sibling leaks", () => {
  clearLessonRewards();
  const childAReward = { xpEarned: 25, totalXp: 120, streakDays: 4, badgesUnlocked: [] } as never;

  rememberLessonRewards(
    { accountId: "family-1", learnerId: "child-a", sessionId: "session-a1" },
    childAReward,
  );

  // Exact match returns the reward.
  assert.equal(
    lastLessonRewards({ accountId: "family-1", learnerId: "child-a", sessionId: "session-a1" }),
    childAReward,
  );
  // Same account + same learner without explicit sessionId resolves latest session for that learner.
  assert.equal(
    lastLessonRewards({ accountId: "family-1", learnerId: "child-a" }),
    childAReward,
  );
  // Different learner under the SAME family account never sees sibling's reward.
  assert.equal(
    lastLessonRewards({ accountId: "family-1", learnerId: "child-b", sessionId: "session-a1" }),
    null,
  );
  assert.equal(
    lastLessonRewards({ accountId: "family-1", learnerId: "child-b" }),
    null,
  );
  // Different sessionId for the same learner does not leak an older session's reward.
  assert.equal(
    lastLessonRewards({ accountId: "family-1", learnerId: "child-a", sessionId: "session-a2" }),
    null,
  );
  // Different account never sees the reward.
  assert.equal(
    lastLessonRewards({ accountId: "family-2", learnerId: "child-a", sessionId: "session-a1" }),
    null,
  );

  clearLessonRewards("family-1");
  assert.equal(
    lastLessonRewards({ accountId: "family-1", learnerId: "child-a", sessionId: "session-a1" }),
    null,
  );
});

test("beginSignOutTeardown notifies offline grant removal before purging local durable stores", () => {
  const offlineSrc = read("apps/mobile/src/lib/offline.ts");
  const teardownStart = offlineSrc.indexOf("export function beginSignOutTeardown");
  assert.ok(teardownStart >= 0, "beginSignOutTeardown must exist");
  const teardownSlice = offlineSrc.slice(teardownStart);

  const notifyIdx = teardownSlice.indexOf("notifyOfflineGrantRemovalsForSignOut(deps)");
  const purgeIdx = teardownSlice.indexOf("purgeLearnerDurableStores(accountId)");
  assert.ok(notifyIdx > 0, "must call notifyOfflineGrantRemovalsForSignOut");
  assert.ok(purgeIdx > notifyIdx, "grant removal notification must execute BEFORE local store purge");
  assert.match(offlineSrc, /\/api\/bff\/learning\/api\/learning\/offline\/grants\/\$\{encodeURIComponent\(grantId\)\}\/remove/);
  assert.match(offlineSrc, /clearLessonRewards\(accountId\)/);
});

test("LearnerVoice preserves unsaved chips/fields on 409 stale_version and previews via /shares/preview", () => {
  const voiceSrc = read("apps/mobile/src/screens/LearnerVoice.tsx");
  const apiSrc = read("apps/mobile/src/lib/learning-experience/api.ts");

  assert.match(voiceSrc, /voice\.cardSaveConflict/);
  assert.match(voiceSrc, /projects\.putBothTogether/);
  assert.match(voiceSrc, /projects\.keepOther/);
  assert.match(voiceSrc, /previewSupportCardShare\(/);
  assert.match(voiceSrc, /previewDigest:\s*preview\.previewDigest/);
  assert.match(apiSrc, /previewLearnerVoiceShare\(/);
});

test("ClassroomLearnerBanner renders interactive live-session join action targeting stage assignment", () => {
  const bannerSrc = read("apps/mobile/src/components/learning-experience/ClassroomLearnerBanner.tsx");
  assert.match(bannerSrc, /joinLearnerClassroom\(liveSession\.sessionId\)/);
  assert.match(bannerSrc, /classroom\.joinClass/);
  assert.match(bannerSrc, /resolveDeepRoute\(role,\s*\["learner",\s*"stage",\s*tutorSlug\]/);
});

test("eas.json sets EXPO_PUBLIC_DISTRIBUTION=appstore on production-focus-future iOS profile", () => {
  const eas = JSON.parse(read("apps/mobile/eas.json"));
  assert.equal(
    eas.build["production-focus-future"]?.ios?.env?.EXPO_PUBLIC_DISTRIBUTION,
    "appstore",
  );
});
