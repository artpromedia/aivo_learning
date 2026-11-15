/**
 * A learner's name is stored by identity-svc in a 255-character column. A
 * longer one can never be saved, so no name field lets a parent type past the
 * limit, and every layer holds the same number: the native and web fields,
 * the parent BFF (which refuses a longer name with a typed 400), and
 * identity-svc itself.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..", "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const limitIn = (source: string): number => {
  const m = source.match(/export const LEARNER_NAME_MAX_LENGTH = (\d+);/);
  assert.ok(m, "the module exports LEARNER_NAME_MAX_LENGTH as a literal");
  return Number(m[1]);
};

test("the clients and identity-svc hold the same limit, the width of the name column", () => {
  const client = limitIn(read("apps/web/src/lib/onboarding/learner-name.ts"));
  const service = limitIn(read("services/identity-svc/src/lib/learner-name.ts"));
  assert.equal(client, service);
  assert.equal(client, 255);
  assert.match(read("packages/db/src/schema/learners.ts"), /name: varchar\("name", \{ length: 255 \}\)\.notNull\(\)/);
});

test("the native add-learner and child-settings name fields stop at the limit", () => {
  const onboarding = read("apps/mobile/src/screens/Onboarding.tsx");
  const edit = read("apps/mobile/src/screens/EditLearner.tsx");
  for (const src of [onboarding, edit]) {
    assert.match(src, /import \{ LEARNER_NAME_MAX_LENGTH \} from "@\/lib\/onboarding\/learner-name";/);
  }
  assert.match(
    onboarding,
    /<TextInput testID="onboarding-learner-name-input"[^>]*onChangeText=\{setName\}[^>]*maxLength=\{LEARNER_NAME_MAX_LENGTH\}/,
  );
  assert.match(edit, /onChangeText=\{setName\}\s+maxLength=\{LEARNER_NAME_MAX_LENGTH\}/);
});

test("the web add-learner and child-settings name fields stop at the limit", () => {
  const add = read("apps/web/src/app/onboarding/learner/new/page.tsx");
  const edit = read("apps/web/src/app/parent/learners/[learnerId]/edit/page.tsx");
  assert.match(add, /id="ln-name"\s+value=\{name\}\s+maxLength=\{LEARNER_NAME_MAX_LENGTH\}/);
  assert.match(edit, /id="edit-name"\s+value=\{name\}\s+maxLength=\{LEARNER_NAME_MAX_LENGTH\}/);
});

test("the parent BFF refuses a longer first name before any store", () => {
  const route = read("apps/web/src/app/api/parent/learners/route.ts");
  const check = route.indexOf("firstName.length > LEARNER_NAME_MAX_LENGTH");
  assert.ok(check > 0);
  assert.ok(check < route.indexOf("await provisionLearnerInIdentitySvc("), "before the canonical create");
  assert.ok(check < route.indexOf("const db = await getDb();", check - 2000), "before the local store");
});
