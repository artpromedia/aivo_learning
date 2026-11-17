import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
test("the speech BFF delegates persistence to the hash-chain audit owner", () => {
  const route = source("apps/web/src/app/api/learner/stage/speech-attempts/route.ts");
  const transport = source("apps/web/src/server/services/stage-speech.ts");
  const owner = source("services/speech-eval-svc/src/routes/attempts.ts");
  assert.match(route, /await submitStageSpeechAttempt\(/);
  assert.match(transport, /deps\.fetch\(`\$\{deps\.baseUrl\}\/api\/speech-eval\/attempts/);
  assert.match(owner, /await appendAudit\(db, "audit_events", auditEvents,/);
  assert.match(owner, /eventType: "SPEECH_ATTEMPT_RECORDED"/);
});
