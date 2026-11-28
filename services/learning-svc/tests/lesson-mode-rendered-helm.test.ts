/**
 * Rendered-Helm + effective-mode contract for learning-svc's lesson serving
 * (C10). The Deployment is rendered with `helm template` exactly as
 * scripts/deploy/deploy-from-manifest.sh layers it, the pod's EFFECTIVE
 * environment is assembled the way Kubernetes does (the mounted
 * aivo-enterprise-flags ConfigMap first, container `env` entries winning),
 * and the service's own resolvers are run on it:
 *
 *   - shared staging and production: still pinned `authored_only`, no
 *     scorecard wiring rendered, the pod boots, and the serving state is
 *     "pending certification, target llm_required" — not a steady state;
 *   - the candidate overlay: `llm_required`, explicit flag precedence, the
 *     sealed-scorecard mount and LESSON_IMAGE_DIGEST = the image's own
 *     digest; it REFUSES TO BOOT without a sealed scorecard, boots with one,
 *     and the kill switch pauses it (no authored serving);
 *   - the overlay changes nothing but the lesson-serving keys, fails closed
 *     without a digest or a Secret name, and is referenced by no deploy
 *     workflow or script.
 *
 * The sealed scorecard used here is an IN-MEMORY TEST FIXTURE built with the
 * verifier's own hash (as lesson-source-provenance.test.ts does). It is never
 * written to disk, certifies nothing and is not evidence that any eval ran.
 *
 * Needs `helm` on PATH. Without it the suite is skipped with that reason —
 * unless AIVO_REQUIRE_HELM_RENDER=1 (set where the gate must not be skipped,
 * as in CI), in which case a missing helm fails.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { parseYamlDocuments } from "../../../scripts/ci/check-network-policy-render.mjs";
import {
  LessonCertificationBootError,
  REQUIRED_GATES,
  computeScorecardSha256,
  verifyLessonScorecardBoot,
} from "../src/certification/verify-lesson-scorecard.js";
import {
  GENERATED_LESSONS_FLAG_ENV,
  LessonScriptModeBootError,
  describeLessonServing,
  lessonServingDecision,
} from "../src/services/lesson-script-mode.js";
import {
  LESSON_PROMPT_VERSION,
  LESSON_SCHEMA_VERSION,
  MODEL_POLICY_VERSION,
} from "../src/services/lesson-script-versions.js";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const CHART = "infra/helm/aivo-service";
const CANDIDATE_OVERLAY = `${CHART}/overlays/learning-svc-generated-lesson-candidate.yaml`;
const FLAGS_CONFIGMAP = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
const DIGEST = `sha256:${"a".repeat(64)}`;
const SCORECARD_PATH = "/etc/aivo/lesson-certification/generated-lesson-scorecard.json";

function helmAvailable(): boolean {
  try {
    execFileSync("helm", ["version", "--short"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}
const HELM = helmAvailable();
if (!HELM && process.env.AIVO_REQUIRE_HELM_RENDER === "1") {
  throw new Error("helm is not on PATH and AIVO_REQUIRE_HELM_RENDER=1 — the rendered lesson-mode contract cannot be skipped here");
}
const SKIP = HELM ? false : "helm is not on PATH — rendered-Helm lesson-mode contract NOT RUN";

interface Rendered {
  env: Record<string, string>;
  envFromConfigMaps: string[];
  volumes: any[];
  volumeMounts: any[];
}

function render(environment: "staging" | "production", opts: { overlay?: boolean; sets?: string[]; digest?: string | null } = {}): Rendered {
  const args = [
    "template", "learning-svc", CHART,
    "--namespace", `aivo-${environment}`,
    "-f", `${CHART}/values-${environment}.yaml`,
    "-f", `${CHART}/values-${environment}-learning-svc.yaml`,
    ...(opts.overlay ? ["-f", CANDIDATE_OVERLAY] : []),
    "--set", "serviceName=learning-svc",
    "--set", "image.repository=ghcr.io/example/aivo-learning-svc",
    ...(opts.digest === null ? ["--set", "image.tag=not-a-digest"] : ["--set", `image.digest=${opts.digest ?? DIGEST}`]),
    ...(opts.sets ?? []).flatMap((s) => ["--set-string", s]),
  ];
  const text = execFileSync("helm", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const deployment = parseYamlDocuments(text).find((d: any) => d.kind === "Deployment");
  const pod = deployment.spec.template.spec;
  const container = pod.containers.find((c: any) => c.name === "learning-svc");
  return {
    env: Object.fromEntries((container.env ?? []).map((e: { name: string; value: string }) => [e.name, String(e.value)])),
    envFromConfigMaps: (container.envFrom ?? []).flatMap((e: any) => (e.configMapRef ? [e.configMapRef.name] : [])),
    volumes: pod.volumes ?? [],
    volumeMounts: container.volumeMounts ?? [],
  };
}

/** The committed aivo-enterprise-flags data the pods mount through envFrom. */
function enterpriseFlags(): Record<string, string> {
  const doc = parseYamlDocuments(readFileSync(join(root, FLAGS_CONFIGMAP), "utf8")).find((d: any) => d.kind === "ConfigMap");
  return Object.fromEntries(Object.entries(doc.data as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
}

/** What the process sees: envFrom ConfigMap keys, overridden by container env. */
function effectiveEnv(rendered: Rendered): Record<string, string | undefined> {
  const fromMap = rendered.envFromConfigMaps.includes("aivo-enterprise-flags") ? enterpriseFlags() : {};
  return { ...fromMap, ...rendered.env };
}

/** In-memory TEST FIXTURE of a sealed scorecard. Certifies nothing. */
function testFixtureScorecard(imageDigest: string): string {
  const card: Record<string, unknown> = {
    schemaVersion: 1,
    status: "certified",
    boundModelPolicy: MODEL_POLICY_VERSION,
    promptVersion: LESSON_PROMPT_VERSION,
    lessonSchemaVersion: LESSON_SCHEMA_VERSION,
    imageDigest,
    evaluatorVersion: "test-fixture-not-an-eval",
    results: Object.fromEntries(REQUIRED_GATES.map((g) => [g, { pass: true }])),
    sealedAt: "2026-01-01T00:00:00Z",
  };
  card.sha256 = computeScorecardSha256(card);
  return JSON.stringify(card);
}

const noScorecardOnDisk = () => {
  throw new Error("ENOENT: no scorecard mounted");
};

for (const environment of ["staging", "production"] as const) {
  test(`${environment}: the shared pin renders the expected mode, with no scorecard wiring, and boots honestly`, { skip: SKIP }, () => {
    const rendered = render(environment);
    const expectedMode = environment === "staging" ? "llm_test_bridge" : "authored_only";
    assert.equal(rendered.env.AIVO_LESSON_SCRIPT_MODE, expectedMode, `${environment} must keep its approved pin`);
    assert.equal(rendered.env.NODE_ENV, environment, "the boot gate binds (prod-like NODE_ENV)");
    assert.equal(rendered.env.LESSON_SCORECARD_PATH, undefined);
    assert.equal(rendered.env.LESSON_IMAGE_DIGEST, undefined);
    assert.equal(rendered.env.AIVO_LESSON_CANDIDATE_ID, undefined);
    assert.ok(!rendered.volumes.some((v) => v.name === "lesson-scorecard"));
    assert.ok(!rendered.volumeMounts.some((v) => v.name === "lesson-scorecard"));
    assert.ok(rendered.envFromConfigMaps.includes("aivo-enterprise-flags"));

    const env = effectiveEnv(rendered);
    // In staging, AIVO_TEST_BRIDGE_TENANTS is injected at runtime from Vault secret aivo-test-bridge-secrets.
    const bootEnv = environment === "staging"
      ? { ...env, AIVO_TEST_BRIDGE_TENANTS: "a1b00000-0000-4000-8000-000000000001" }
      : { ...env };
    const boot = verifyLessonScorecardBoot(bootEnv, noScorecardOnDisk, () => {});
    assert.deepEqual(
      boot,
      environment === "staging"
        ? { mode: "llm_test_bridge", certification: "test-bridge", errors: [] }
        : { mode: "authored_only", certification: "not-required", errors: [] },
      "the pin must keep booting",
    );
    const decision = lessonServingDecision(env);
    assert.equal(decision.state, expectedMode);
    assert.equal(decision.configuredMode, expectedMode);
    assert.equal(decision.pendingCertification, environment === "production");
    assert.equal(decision.targetMode, "llm_required");
    if (environment === "production") {
      assert.match(describeLessonServing(decision), /PENDING CERTIFICATION, target llm_required/);
    }
    // The effective kill-switch source differs by environment and is stated,
    // not assumed: staging's shared values set the flag "true" in `env`
    // (which beats the ConfigMap's "false"); production inherits the
    // ConfigMap's "false". Neither changes production's authored_only serving.
    assert.equal(decision.killSwitch, environment === "production" ? GENERATED_LESSONS_FLAG_ENV : null);
  });

  test(`${environment}: flipping only the mode, without the sealed-scorecard wiring, would refuse to boot — the reason the CI gate requires both in one file`, { skip: SKIP }, () => {
    const rendered = render(environment, {
      sets: ["env.AIVO_LESSON_SCRIPT_MODE=llm_required", "env.AIVO_FEATURE_GENERATED_LESSONS=true"],
    });
    assert.equal(rendered.env.AIVO_LESSON_SCRIPT_MODE, "llm_required");
    assert.equal(rendered.env.LESSON_IMAGE_DIGEST, undefined);
    assert.throws(() => verifyLessonScorecardBoot({ ...effectiveEnv(rendered) }, noScorecardOnDisk, () => {}), LessonCertificationBootError);
    // And llm_preferred is refused outright.
    const preferred = render(environment, { sets: ["env.AIVO_LESSON_SCRIPT_MODE=llm_preferred"] });
    assert.throws(() => verifyLessonScorecardBoot({ ...effectiveEnv(preferred) }, noScorecardOnDisk, () => {}), LessonScriptModeBootError);
  });
}

test("candidate overlay: llm_required with explicit precedence and the sealed-scorecard wiring bound to the image digest", { skip: SKIP }, () => {
  const rendered = render("staging", { overlay: true });
  assert.equal(rendered.env.AIVO_LESSON_SCRIPT_MODE, "llm_required");
  assert.equal(rendered.env.AIVO_FEATURE_GENERATED_LESSONS, "true", "stated in env, so the ConfigMap's false cannot pause it");
  assert.equal(rendered.env.AIVO_KILL_GENERATED_LESSONS, "false", "the incident switch is stated, in its released position");
  assert.equal(rendered.env.AIVO_LESSON_CANDIDATE_ID, "generated-lesson-candidate");
  assert.equal(rendered.env.NODE_ENV, "staging", "prod-like: the certification gate binds in the candidate");
  assert.equal(rendered.env.LESSON_SCORECARD_PATH, SCORECARD_PATH);
  assert.equal(rendered.env.LESSON_IMAGE_DIGEST, DIGEST, "the pod is told its OWN digest");

  const volume = rendered.volumes.find((v) => v.name === "lesson-scorecard");
  assert.equal(volume?.secret?.secretName, "lesson-eval-scorecard");
  assert.deepEqual(volume?.secret?.items, [{ key: "generated-lesson-scorecard.json", path: "generated-lesson-scorecard.json" }]);
  const mount = rendered.volumeMounts.find((v) => v.name === "lesson-scorecard");
  assert.equal(mount?.mountPath, "/etc/aivo/lesson-certification");
  assert.equal(mount?.readOnly, true);

  // A different release digest flows through; nothing is baked in.
  const other = `sha256:${"b".repeat(64)}`;
  assert.equal(render("staging", { overlay: true, digest: other }).env.LESSON_IMAGE_DIGEST, other);
});

test("candidate overlay: refuses to boot without a sealed scorecard, boots with one for THIS image only, and serves llm_required", { skip: SKIP }, () => {
  const env = effectiveEnv(render("staging", { overlay: true }));

  // No scorecard mounted (today's reality): the pod does not start.
  assert.throws(() => verifyLessonScorecardBoot({ ...env }, noScorecardOnDisk, () => {}), LessonCertificationBootError);
  // A scorecard sealed for another image: the pod does not start.
  assert.throws(
    () => verifyLessonScorecardBoot({ ...env }, () => testFixtureScorecard(`sha256:${"c".repeat(64)}`), () => {}),
    LessonCertificationBootError,
  );
  // Sealed for this image (TEST FIXTURE): verified.
  const reads: string[] = [];
  const boot = verifyLessonScorecardBoot(
    { ...env },
    (path) => {
      reads.push(path);
      return testFixtureScorecard(DIGEST);
    },
    () => {},
  );
  assert.deepEqual(boot, { mode: "llm_required", certification: "verified", errors: [] });
  assert.deepEqual(reads, [SCORECARD_PATH], "boot reads the path the chart mounts");

  const decision = lessonServingDecision(env);
  assert.equal(decision.state, "llm_required");
  assert.equal(decision.killSwitch, null);
  assert.equal(decision.decidedBy, "configured_mode");
  assert.equal(decision.pendingCertification, false);
});

test("candidate overlay: either kill switch pauses it — no authored serving — and releasing it meets the certification gate again", { skip: SKIP }, () => {
  for (const set of ["env.AIVO_KILL_GENERATED_LESSONS=true", "env.AIVO_FEATURE_GENERATED_LESSONS=false"]) {
    const rendered = render("staging", { overlay: true, sets: [set] });
    const env = effectiveEnv(rendered);
    const decision = lessonServingDecision(env);
    assert.equal(decision.state, "paused", set);
    assert.equal(decision.configuredMode, "llm_required");
    assert.equal(decision.generationMode, "authored_only", "the generation gate is closed");
    assert.match(describeLessonServing(decision), /PAUSED/);
    // The scorecard stays wired while paused, so release needs no re-wiring.
    assert.equal(rendered.env.LESSON_IMAGE_DIGEST, DIGEST);
    // A paused pod generates nothing and boots without consulting it.
    assert.deepEqual(verifyLessonScorecardBoot({ ...env }, noScorecardOnDisk, () => {}), {
      mode: "authored_only",
      certification: "not-required",
      errors: [],
    });
  }
  // Released (the overlay as committed): the gate applies again.
  const released = effectiveEnv(render("staging", { overlay: true }));
  assert.throws(() => verifyLessonScorecardBoot({ ...released }, noScorecardOnDisk, () => {}), LessonCertificationBootError);
});

test("candidate overlay: fails closed without an image digest or a Secret name", { skip: SKIP }, () => {
  assert.throws(() => render("staging", { overlay: true, digest: null }), /lessonScorecard\.enabled requires image\.digest/);
  assert.throws(
    () => render("staging", { overlay: true, sets: ["lessonScorecard.secretName="] }),
    /lessonScorecard\.enabled requires lessonScorecard\.secretName/,
  );
});

test("candidate scope isolation: the overlay changes only the lesson-serving keys and no deploy path references it", { skip: SKIP }, () => {
  const base = render("staging");
  const candidate = render("staging", { overlay: true });
  const changed = [...new Set([...Object.keys(base.env), ...Object.keys(candidate.env)])]
    .filter((key) => base.env[key] !== candidate.env[key])
    .sort();
  assert.deepEqual(changed, [
    "AIVO_KILL_GENERATED_LESSONS",
    "AIVO_LESSON_CANDIDATE_ID",
    "AIVO_LESSON_SCRIPT_MODE",
    "LESSON_IMAGE_DIGEST",
    "LESSON_SCORECARD_PATH",
  ]);
  assert.deepEqual(candidate.envFromConfigMaps, base.envFromConfigMaps);
  const addedVolumes = candidate.volumes.filter((v) => !base.volumes.some((b) => b.name === v.name)).map((v) => v.name);
  assert.deepEqual(addedVolumes, ["lesson-scorecard"]);

  // Not a values-<env>*.yaml file, so no deploy glob can pick it up...
  assert.doesNotMatch(CANDIDATE_OVERLAY.split("/").pop()!, /^values-/);
  // ...and no workflow or deploy script names it.
  const name = CANDIDATE_OVERLAY.split("/").pop()!;
  const deployPaths = [
    ...readdirSync(join(root, ".github/workflows")).map((f) => join(".github/workflows", f)),
    ...readdirSync(join(root, "scripts/deploy"), { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join("scripts/deploy", e.name)),
  ];
  const referencing = deployPaths.filter((rel) => readFileSync(join(root, rel), "utf8").includes(name));
  assert.deepEqual(referencing, [], "the candidate overlay is applied by an operator, never by a deploy workflow");
});
