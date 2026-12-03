/**
 * Rendered-Helm contract for the generated-lesson PROMOTION decision (C20),
 * built the way tests/lesson-mode-rendered-helm.test.ts (C10) is: the
 * Deployment is rendered with `helm template` as
 * scripts/deploy/deploy-from-manifest.sh layers it, the pod's effective
 * environment is assembled as Kubernetes does, and the service's own mode and
 * certification resolvers are run on it.
 *
 * What it ties together is the promotion tool
 * (scripts/release/generated-lesson-promotion.mjs) and the chart:
 *
 *   - INELIGIBLE (the committed evidence — today's reality): the tool moves
 *     neither pin, what it reads from the source files is what Helm renders,
 *     and both shared environments keep the incumbent pin;
 *   - ELIGIBLE (TEST SCENARIO only): the tool's promotion edit, rendered,
 *     gives `llm_required` with the sealed-scorecard wiring and changes
 *     nothing else; staging and production are promoted separately;
 *   - explicit `llm_required` refusal: the promoted render does not boot
 *     without a scorecard sealed for the deployed image, and the tool does
 *     not offer the edit without one;
 *   - kill-switch precedence over the promoted pin, which is the rollback
 *     control the tool names; returning the pin restores today's render.
 *
 * The eligible scenario is built from unit-test journeys and a hand-written
 * scorecard result (scripts/release/__tests__/generated-lesson-promotion.fixture.mjs).
 * The sealed scorecard read at "boot" is an IN-MEMORY TEST FIXTURE. The
 * promoted values file exists only in a temporary directory. None of it is
 * evidence, and no committed values file is changed.
 *
 * Needs `helm` on PATH. Without it the suite is skipped with that reason —
 * unless AIVO_REQUIRE_HELM_RENDER=1, in which case a missing helm fails.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { after, test } from "node:test";
import { parseYamlDocuments } from "../../../scripts/ci/check-network-policy-render.mjs";
import {
  SECRET_NAME,
  TEST_IMAGE_DIGEST,
  baselineValuesText,
  decideCommittedEvidence,
  decideTestScenario,
  promotedValuesTextOf,
} from "../../../scripts/release/__tests__/generated-lesson-promotion.fixture.mjs";
import {
  LessonCertificationBootError,
  REQUIRED_GATES,
  computeScorecardSha256,
  verifyLessonScorecardBoot,
} from "../src/certification/verify-lesson-scorecard.js";
import {
  GENERATED_LESSONS_FLAG_ENV,
  GENERATED_LESSONS_KILL_ENV,
  LESSON_SCRIPT_MODE_ENV,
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
const FLAGS_CONFIGMAP = "infra/k8s/base/enterprise/feature-flags-configmap.yaml";
const SCORECARD_PATH = "/etc/aivo/lesson-certification/generated-lesson-scorecard.json";
const SERVING_KEYS = [LESSON_SCRIPT_MODE_ENV, GENERATED_LESSONS_FLAG_ENV, GENERATED_LESSONS_KILL_ENV];
type Environment = "staging" | "production";
const serviceValues = (environment: Environment) => `${CHART}/values-${environment}-learning-svc.yaml`;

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
  throw new Error("helm is not on PATH and AIVO_REQUIRE_HELM_RENDER=1 — the rendered lesson-promotion contract cannot be skipped here");
}
const SKIP = HELM ? false : "helm is not on PATH — rendered-Helm lesson-promotion contract NOT RUN";

const scratch = mkdtempSync(join(tmpdir(), "c20-promoted-values-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

/**
 * A COPY of the per-service values in a temporary directory: the
 * `authored_only` baseline, or the baseline with the promotion edit applied.
 * (The baseline is the committed file today; see the fixture module.)
 */
function valuesCopy(environment: Environment, state: "baseline" | "promoted"): string {
  const file = join(scratch, `values-${environment}-learning-svc.${state}.yaml`);
  writeFileSync(file, state === "promoted" ? promotedValuesTextOf(environment) : baselineValuesText(environment));
  return file;
}

interface Rendered {
  env: Record<string, string>;
  envFromConfigMaps: string[];
  volumes: any[];
  volumeMounts: any[];
}

function render(environment: Environment, opts: { values?: "committed" | "baseline" | "promoted"; sets?: string[] } = {}): Rendered {
  const values = opts.values ?? "committed";
  const args = [
    "template", "learning-svc", CHART,
    "--namespace", `aivo-${environment}`,
    "-f", `${CHART}/values-${environment}.yaml`,
    "-f", values === "committed" ? serviceValues(environment) : valuesCopy(environment, values),
    "--set", "serviceName=learning-svc",
    "--set", "image.repository=ghcr.io/example/aivo-learning-svc",
    "--set", `image.digest=${TEST_IMAGE_DIGEST}`,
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

const servingEnv = (env: Record<string, string | undefined>) => Object.fromEntries(SERVING_KEYS.map((key) => [key, env[key] ?? null]));
const changedKeys = (a: Rendered, b: Rendered) =>
  [...new Set([...Object.keys(a.env), ...Object.keys(b.env)])].filter((key) => a.env[key] !== b.env[key]).sort();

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
  test(`${environment}, ineligible (the committed evidence): the decision moves nothing, reads what Helm renders, and the incumbent pin serves`, { skip: SKIP }, () => {
    const decision = decideCommittedEvidence();
    const pin = decision.pins[environment];
    assert.equal(pin.mayMove, false);
    assert.equal(pin.servingEnv.afterPromotion, null);
    assert.equal(decision.scope.counts.eligible, 0);

    const rendered = render(environment);
    const env = effectiveEnv(rendered);
    const expectedMode = environment === "staging" ? "llm_required" : "llm_test_bridge";
    // What the tool read from the source files is the environment Helm gives the pod.
    assert.deepEqual(pin.servingEnv.source, servingEnv(env));
    assert.equal(rendered.env.AIVO_LESSON_SCRIPT_MODE, expectedMode);
    if (environment === "staging") {
      assert.deepEqual(pin.unmet, ["already_at_target"]);
      assert.equal(rendered.env.LESSON_SCORECARD_PATH, SCORECARD_PATH);
      assert.equal(rendered.env.LESSON_IMAGE_DIGEST, TEST_IMAGE_DIGEST);
      assert.equal(rendered.volumes.find((v) => v.name === "lesson-scorecard")?.secret?.secretName, SECRET_NAME);
      assert.throws(() => verifyLessonScorecardBoot({ ...env }, noScorecardOnDisk, () => {}), LessonCertificationBootError);
      assert.deepEqual(verifyLessonScorecardBoot({ ...env }, () => testFixtureScorecard(TEST_IMAGE_DIGEST), () => {}), {
        mode: "llm_required", certification: "verified", errors: [],
      });
    } else {
      assert.equal(rendered.env.LESSON_SCORECARD_PATH, undefined);
      assert.ok(!rendered.volumes.some((v) => v.name === "lesson-scorecard"));
      const bootEnv = { ...env, AIVO_TEST_BRIDGE_TENANTS: "a1b00000-0000-4000-8000-000000000001" };
      assert.deepEqual(verifyLessonScorecardBoot(bootEnv, noScorecardOnDisk, () => {}), {
        mode: "llm_test_bridge", certification: "test-bridge", errors: [],
      });
    }

    const serving = lessonServingDecision(env);
    assert.equal(serving.state, expectedMode, "the configured mode");
    assert.equal(serving.pendingCertification, false);
    assert.equal(serving.targetMode, "llm_required");
  });
}

test("[TEST SCENARIO] eligible: the staging promotion edit renders llm_required with the sealed-scorecard wiring, changes nothing else, and leaves production alone", { skip: SKIP }, () => {
  const decision = decideTestScenario();
  assert.equal(decision.pins.staging.mayMove, true);
  assert.equal(decision.pins.production.mayMove, false, "production is a separate step");

  const before = render("staging", { values: "baseline" });
  const promoted = render("staging", { values: "promoted" });
  assert.deepEqual(changedKeys(before, promoted), ["AIVO_LESSON_SCRIPT_MODE", "LESSON_IMAGE_DIGEST", "LESSON_SCORECARD_PATH"]);
  assert.deepEqual(servingEnv(effectiveEnv(promoted)), decision.pins.staging.servingEnv.afterPromotion, "the render is the environment the decision states");
  assert.equal(promoted.env.AIVO_FEATURE_GENERATED_LESSONS, "true", "stated in the pin file, so nothing inherited can pause it");
  assert.equal(promoted.env.LESSON_SCORECARD_PATH, SCORECARD_PATH);
  assert.equal(promoted.env.LESSON_IMAGE_DIGEST, TEST_IMAGE_DIGEST, "the pod is told its own digest");
  assert.equal(promoted.env.NODE_ENV, "staging", "the certification gate binds");
  assert.equal(promoted.env.AIVO_LESSON_CANDIDATE_ID, undefined, "a shared environment is not labelled a candidate");
  assert.deepEqual(promoted.envFromConfigMaps, before.envFromConfigMaps);
  assert.deepEqual(promoted.volumes.filter((v) => !before.volumes.some((b) => b.name === v.name)).map((v) => v.name), ["lesson-scorecard"]);
  assert.equal(promoted.volumes.find((v) => v.name === "lesson-scorecard")?.secret?.secretName, SECRET_NAME);
  // Every other rendered value is today's.
  for (const key of Object.keys(before.env)) if (key !== "AIVO_LESSON_SCRIPT_MODE") assert.equal(promoted.env[key], before.env[key], key);
});

test("[TEST SCENARIO] eligible: production is promoted on its own, and its stated flag overrides the ConfigMap's false", { skip: SKIP }, () => {
  const decision = decideTestScenario({ promoted: ["staging"] });
  assert.equal(decision.pins.production.mayMove, true);
  assert.deepEqual(decision.pins.staging.unmet, ["already_at_target"]);

  const before = render("production", { values: "baseline" });
  const promoted = render("production", { values: "promoted" });
  assert.deepEqual(changedKeys(before, promoted), ["AIVO_FEATURE_GENERATED_LESSONS", "AIVO_LESSON_SCRIPT_MODE", "LESSON_IMAGE_DIGEST", "LESSON_SCORECARD_PATH"]);
  const env = effectiveEnv(promoted);
  assert.equal(enterpriseFlags().AIVO_FEATURE_GENERATED_LESSONS, "false", "the mounted ConfigMap still says false");
  assert.deepEqual(servingEnv(env), decision.pins.production.servingEnv.afterPromotion);
  const serving = lessonServingDecision(env);
  assert.equal(serving.state, "llm_required", "a container env entry beats the ConfigMap copy: not deployed paused by accident");
  assert.equal(serving.killSwitch, null);
});

for (const environment of ["staging", "production"] as const) {
  test(`${environment}: explicit llm_required refusal — the promoted render boots only with a scorecard sealed for the deployed image`, { skip: SKIP }, () => {
    const env = effectiveEnv(render(environment, { values: "promoted" }));
    // No scorecard exists today: the promoted pods would not start.
    assert.throws(() => verifyLessonScorecardBoot({ ...env }, noScorecardOnDisk, () => {}), LessonCertificationBootError);
    // A scorecard sealed for another image does not start them either.
    assert.throws(
      () => verifyLessonScorecardBoot({ ...env }, () => testFixtureScorecard(`sha256:${"c".repeat(64)}`), () => {}),
      LessonCertificationBootError,
    );
    // Sealed for this image (TEST FIXTURE): verified, and the serving state is generated-only.
    assert.deepEqual(verifyLessonScorecardBoot({ ...env }, () => testFixtureScorecard(TEST_IMAGE_DIGEST), () => {}), {
      mode: "llm_required",
      certification: "verified",
      errors: [],
    });
    const serving = lessonServingDecision(env);
    assert.equal(serving.state, "llm_required");
    assert.equal(serving.decidedBy, "configured_mode");
    assert.equal(serving.pendingCertification, false);
    assert.match(describeLessonServing(serving), /never an authored substitute/);

    // And the tool does not offer the edit without the scorecard, whatever the journeys say.
    const withoutScorecard = decideTestScenario({ scorecard: null, promoted: environment === "production" ? ["staging"] : [] });
    assert.equal(withoutScorecard.scope.counts.journeyProven, 672);
    assert.equal(withoutScorecard.pins[environment].mayMove, false);
    assert.ok(withoutScorecard.pins[environment].unmet.includes("sealed_scorecard_not_verified"));
  });

  test(`${environment}: kill-switch precedence over the promoted pin — the rollback control pauses, never serves authored — and returning the pin restores today's render`, { skip: SKIP }, () => {
    const decision = decideTestScenario({ promoted: environment === "production" ? ["staging"] : [] });
    const rollback = decision.pins[environment].rollback;
    assert.equal(rollback.pause.control, GENERATED_LESSONS_KILL_ENV);

    // The named control, set as named.
    const paused = render(environment, { values: "promoted", sets: [`env.${rollback.pause.control}=${rollback.pause.set}`] });
    const pausedServing = lessonServingDecision(effectiveEnv(paused));
    assert.equal(pausedServing.state, "paused");
    assert.equal(pausedServing.decidedBy, "kill_switch");
    assert.equal(pausedServing.killSwitch, GENERATED_LESSONS_KILL_ENV);
    assert.equal(pausedServing.configuredMode, "llm_required", "the pin is untouched by the pause");
    assert.equal(pausedServing.generationMode, "authored_only", "the generation gate is closed");
    assert.match(describeLessonServing(pausedServing), /PAUSED/);
    assert.equal(paused.env.LESSON_IMAGE_DIGEST, TEST_IMAGE_DIGEST, "the scorecard stays wired, so release needs no re-wiring");
    // A paused pod generates nothing and boots without consulting the scorecard.
    assert.deepEqual(verifyLessonScorecardBoot({ ...effectiveEnv(paused) }, noScorecardOnDisk, () => {}), { mode: "authored_only", certification: "not-required", errors: [] });

    // The back-compat flag pauses too; with both engaged the incident switch is the one named.
    const flagOff = lessonServingDecision(effectiveEnv(render(environment, { values: "promoted", sets: ["env.AIVO_FEATURE_GENERATED_LESSONS=false"] })));
    assert.equal(flagOff.state, "paused");
    assert.equal(flagOff.killSwitch, GENERATED_LESSONS_FLAG_ENV);
    const both = lessonServingDecision(
      effectiveEnv(render(environment, { values: "promoted", sets: ["env.AIVO_KILL_GENERATED_LESSONS=true", "env.AIVO_FEATURE_GENERATED_LESSONS=false"] })),
    );
    assert.equal(both.state, "paused");
    assert.equal(both.killSwitch, GENERATED_LESSONS_KILL_ENV);
    // Released: the certification gate applies again.
    assert.throws(() => verifyLessonScorecardBoot({ ...effectiveEnv(render(environment, { values: "promoted" })) }, noScorecardOnDisk, () => {}), LessonCertificationBootError);

    // Returning the pin is reverting the edit: the file without it renders the incumbent state.
    const returned = render(environment, { values: "baseline" });
    assert.equal(returned.env.AIVO_LESSON_SCRIPT_MODE, "authored_only");
    assert.equal(returned.env.LESSON_SCORECARD_PATH, undefined);
    const returnedServing = lessonServingDecision(effectiveEnv(returned));
    assert.equal(returnedServing.state, "authored_only");
    assert.equal(returnedServing.pendingCertification, true, "returning the pin is not the target state, and says so");
  });
}
