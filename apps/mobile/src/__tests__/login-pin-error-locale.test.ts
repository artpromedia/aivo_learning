import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("RT-10: Login never renders the auth.ts English message for a refused learner PIN, in either flag state", () => {
  const src = readFileSync(new URL("../screens/Login.tsx", import.meta.url), "utf8");
  const onPin = src.slice(src.indexOf("const onPin = React.useCallback"), src.indexOf("}, [selectedLearner, family, signInLearner, te]);"));
  assert.match(onPin, /learnerPinErrorCopy\(r\)/);
  assert.doesNotMatch(onPin, /r\.message/);
  assert.doesNotMatch(onPin, /accountEntryEnabled\(\)/);
});
