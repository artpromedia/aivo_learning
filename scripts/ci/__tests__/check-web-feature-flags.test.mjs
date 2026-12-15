// Pins what the web feature-flag reachability gate counts as a read.
//
// The gate used to see only `flags.<key>` and the env-var name, so four reads
// of `enterpriseFeatureFlags.learnerExperienceV2` in the lesson-shell server
// code were invisible and the flag was in no ConfigMap (platform red-team
// README section 6, lead item L2-3). Each shape below is one the web app uses,
// or one a later change would reach for.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { FLAG_HOLDERS, FLAG_PRODUCERS, flagKeysReadIn } from "../check-web-feature-flags.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

const FLAGS = new Map([
  ["learnerExperienceV2", "AIVO_FEATURE_LEARNER_EXPERIENCE_V2"],
  ["focusSessions", "AIVO_FEATURE_FOCUS_SESSIONS"],
  ["focusManagedAndroid", "AIVO_FEATURE_FOCUS_MANAGED_ANDROID"],
  ["learnerVoice", "AIVO_FEATURE_LEARNER_VOICE"],
  ["parentHomeschoolCurriculum", "AIVO_FEATURE_CURRICULUM_PARENT_HOMESCHOOL"],
]);

const read = (text) => [...flagKeysReadIn(text, FLAGS)].sort();

test("the resolved constant is read by member access (the missed shape)", () => {
  assert.deepEqual(
    read(`import { enterpriseFeatureFlags } from "@aivo/feature-flags";
      return learnerProjectors(enterpriseFeatureFlags.learnerExperienceV2).lesson(lesson, profile);`),
    ["learnerExperienceV2"],
  );
});

test("the original rule still holds: flags.<key> on anything named flags", () => {
  assert.deepEqual(read("if (flags.focusSessions) start();"), ["focusSessions"]);
  assert.deepEqual(read("if (props.flags.learnerVoice) listen();"), ["learnerVoice"]);
});

test("a producer call read directly counts, with arguments of any shape", () => {
  assert.deepEqual(read("return !killed && resolveEnterpriseFlags().focusSessions;"), ["focusSessions"]);
  assert.deepEqual(
    read("const on = resolveEnterpriseFlags(process.env as Record<string, string | undefined>).learnerVoice;"),
    ["learnerVoice"],
  );
  assert.deepEqual(
    read("const on = (await getOverrideResolver().resolveForTenant(tenant(id)))?.focusSessions;"),
    ["focusSessions"],
  );
  assert.deepEqual(read('const on = resolveEnterpriseFlags(env)["learnerVoice"];'), ["learnerVoice"]);
});

test("a name assigned from a producer becomes a holder", () => {
  assert.deepEqual(
    read(`const rollout = resolveEnterpriseFlags();
      return rollout.focusSessions && rollout.focusManagedAndroid;`),
    ["focusManagedAndroid", "focusSessions"],
  );
  assert.deepEqual(
    read(`const tenantRollout = await resolveWebTenantFlags(tenantId);
      if (tenantRollout?.learnerVoice) listen();`),
    ["learnerVoice"],
  );
  assert.deepEqual(
    read(`resolved = await getOverrideResolver().resolveForTenant(tenantId);
      return resolved["focusSessions"] === true;`),
    ["focusSessions"],
  );
});

test("a name declared with the resolved type becomes a holder", () => {
  assert.deepEqual(
    read(`let current: EnterpriseFeatureFlags;
      current = load();
      return current.learnerExperienceV2;`),
    ["learnerExperienceV2"],
  );
  assert.deepEqual(
    read(`function gate({ rollout }: { rollout: Readonly<EnterpriseFeatureFlags> }) {
      return rollout.focusSessions;
    }`),
    ["focusSessions"],
  );
});

test("destructuring a holder or a producer call counts", () => {
  assert.deepEqual(
    read("const { focusSessions, learnerVoice: voice } = resolveEnterpriseFlags(env);"),
    ["focusSessions", "learnerVoice"],
  );
  assert.deepEqual(
    read("const { learnerExperienceV2 } = enterpriseFeatureFlags;"),
    ["learnerExperienceV2"],
  );
  assert.deepEqual(
    read(`const rollout = resolveEnterpriseFlags();
      const { focusManagedAndroid = false } = rollout;`),
    ["focusManagedAndroid"],
  );
});

test("the env var named anywhere in the file counts", () => {
  assert.deepEqual(
    read('const on = process.env.AIVO_FEATURE_FOCUS_SESSIONS === "true";'),
    ["focusSessions"],
  );
});

test("a flag payload fetched from a service is not a web-pod read", () => {
  // identity-svc resolves this one; the web pod never reads its env var.
  assert.deepEqual(
    read(`.then((body: { flags?: Record<string, unknown> } | null) => {
        setFetchedFlag(body?.flags?.parentHomeschoolCurriculum === true);
      })`),
    [],
  );
});

test("other objects that merely share a key name are not reads", () => {
  assert.deepEqual(read("const total = report.focusSessions.length;"), []);
  assert.deepEqual(read("teamFlags.learnerVoice = true;"), []);
  assert.deepEqual(read("const { focusSessions } = summary;"), []);
  assert.deepEqual(read("const learnerVoice = useLearnerVoice();"), []);
});

test("a call that never closes does not throw", () => {
  assert.deepEqual(read("const broken = resolveEnterpriseFlags(env"), []);
});

test("the producers and the constant are the ones the package and the web app export", () => {
  const source = execFileSync(
    "git",
    ["grep", "-hE", "export (async )?function (resolveEnterpriseFlags|resolveWebTenantFlags)\\b|export const enterpriseFeatureFlags\\b|resolveForTenant\\(", "--", "packages/feature-flags/src", "apps/web/src"],
    { cwd: repoRoot, encoding: "utf8" },
  );
  for (const name of [...FLAG_PRODUCERS, ...FLAG_HOLDERS]) {
    assert.match(source, new RegExp(`\\b${name}\\b`), `${name} is no longer defined where the gate expects it`);
  }
});

test("the repository passes, and learnerExperienceV2 is among the flags the gate sees", () => {
  const out = execFileSync("node", ["scripts/ci/check-web-feature-flags.mjs"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.match(out, /^OK: \d+ enterprise flag\(s\) read by apps\/web/);
  assert.match(out, /AIVO_FEATURE_LEARNER_EXPERIENCE_V2="false"/);
});
