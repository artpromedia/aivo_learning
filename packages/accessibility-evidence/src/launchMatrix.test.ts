import { describe, expect, it } from "vitest";
import { AAC_INPUT_METHODS } from "@aivo/accessibility-contract";
import { LEARNER_PRESENTATION_PROFILES } from "@aivo/learner-ui/presentation";
import { LAUNCH_ENVIRONMENTS, OBSERVATION_CHECKS, launchComboKey, launchMatrixCoverage, observationProblems, produceLaunchLedger, requiredLaunchCombos, type LaunchObservation } from "./launchMatrix.js";
import { requiredCombos, type MatrixResult } from "./matrix.js";

const SHA = "a".repeat(40), DIGEST = "b".repeat(64), ASOF = "2026-10-13T18:00:00Z";
const FIRST_COMBO = requiredLaunchCombos()[0];
function row(c = FIRST_COMBO): LaunchObservation {
  const env = LAUNCH_ENVIRONMENTS.find((e) => e.id === c.environment)!;
  const os = { windows_web: "Windows 11", macos_web: "macOS 15", ios_web: "iOS 19", android_web: "Android 16", ios_phone: "iOS 19", ios_small_phone: "iOS 19", ios_tablet: "iPadOS 19", android_phone: "Android 16", android_small_phone: "Android 16", android_tablet: "Android 16", aivo_pad: "AivoOS 1.0" }[c.environment];
  return { ...c, product: env.product, os, device: `fixture-only-${c.environment}`, browser: env.product === "web" ? "Fixture browser 1" : null, assistiveTechnology: c.config, atVersion: "fixture 1", journey: c.surface, appVersion: "1.0", gitSha: SHA, signedBuildId: "fixture-build-1", result: "passes", issueRefs: [], evaluator: "fixture-tester", evaluatedAt: "2026-10-13", evidenceRef: "fixture://observation", manifestSha256: DIGEST, configurationSha256: DIGEST, evidenceSha256: DIGEST, reviewer: "fixture-reviewer", reviewedAt: ASOF, execution: env.product === "mobile" || /^(ios|android)_web$/.test(c.environment) ? "human_physical" : "human_desktop", checks: Object.fromEntries(OBSERVATION_CHECKS.map((c) => [c, "passed"])) as LaunchObservation["checks"] };
}

describe("exact launch accessibility matrix (synthetic validator fixtures, not human evidence)", () => {
  it.each(["ios_web", "android_web"] as const)("requires truthful physical execution for %s", (environment) => {
    const physical = row(requiredLaunchCombos().find((c) => c.environment === environment)!);
    expect(observationProblems(physical, SHA, DIGEST, ASOF)).toEqual([]);
    for (const execution of ["human_desktop", "automated"] as const) {
      expect(observationProblems({ ...physical, execution }, SHA, DIGEST, ASOF)).not.toEqual([]);
    }
    expect(observationProblems({ ...physical, device: "Android emulator" }, SHA, DIGEST, ASOF)).not.toEqual([]);
  });

  it("does not accept physical-labelled desktop observations", () => {
    expect(observationProblems({ ...row(), execution: "human_physical" }, SHA, DIGEST, ASOF)).not.toEqual([]);
  });
  it("keeps every profile, AAC method, device class, direction and original36 combos", () => {
    const combos = requiredLaunchCombos();
    expect(new Set(combos.map(launchComboKey)).size).toBe(combos.length);
    expect(new Set(combos.map((c) => c.profile))).toEqual(new Set(LEARNER_PRESENTATION_PROFILES));
    expect(new Set(combos.filter((c) => c.config === "aac_companion").map((c) => c.inputMethod))).toEqual(new Set(AAC_INPUT_METHODS));
    expect(new Set(combos.map((c) => c.environment))).toEqual(new Set(LAUNCH_ENVIRONMENTS.map((e) => e.id)));
    const absent = launchMatrixCoverage(SHA, DIGEST, ASOF, []);
    expect(absent.requiredCombos).toBe(combos.length + 36);
    expect(absent.satisfiedCombos).toBe(0);
    expect(absent.complete).toBe(false);
  });

  it("cannot extrapolate one standard-profile math/lesson observation", () => {
    const r = row();
    const report = launchMatrixCoverage(SHA, DIGEST, ASOF, [r]);
    expect(report.satisfiedCombos).toBe(1);
    expect(report.complete).toBe(false);
  });

  it("supplemental automated/emulator observations never qualify human AT testing", () => {
    expect(observationProblems({ ...row(), execution: "automated" }, SHA, DIGEST, ASOF)).not.toEqual([]);
    const mobile = row(requiredLaunchCombos().find((c) => c.environment === "ios_phone")!);
    expect(observationProblems({ ...mobile, device: "iOS Simulator" }, SHA, DIGEST, ASOF)).not.toEqual([]);
  });

  it("rejects missing checks, attribution, exact identities and future evidence", () => {
    for (const patch of [{ checks: {} }, { gitSha: "c".repeat(40) }, { manifestSha256: "c".repeat(64) }, { reviewer: "fixture-tester" }, { reviewer: "pending" }, { reviewedAt: "2099-01-01T00:00:00Z" }, { configurationSha256: "" }, { evidenceSha256: "" }, { os: "Linux" }, { atVersion: null }]) {
      expect(observationProblems({ ...row(), ...patch } as LaunchObservation, SHA, DIGEST, ASOF), JSON.stringify(patch)).not.toEqual([]);
    }
  });

  it("cannot mask a failed row with a pass or accept a non-required combination", () => {
    const r = row();
    expect(launchMatrixCoverage(SHA, DIGEST, ASOF, [r, { ...r, result: "fails" }]).satisfiedCombos).toBe(0);
    expect(launchMatrixCoverage(SHA, DIGEST, ASOF, [{ ...r, profile: "invented" } as unknown as LaunchObservation]).problems).not.toEqual([]);
  });

  it("rejects the full additive matrix when the legacy36 are absent", () => {
    const rows = requiredLaunchCombos().map(row);
    expect(launchMatrixCoverage(SHA, DIGEST, ASOF, rows).complete).toBe(false);
  });

  it("accepts only the full additive matrix together with every legacy cell", () => {
    const rows = requiredLaunchCombos().map(row);
    const legacy = requiredCombos().map((c) => ({ ...row(), ...c })) as MatrixResult[];
    const complete = launchMatrixCoverage(SHA, DIGEST, ASOF, rows, legacy);
    expect(complete.complete).toBe(true);
    expect(complete.satisfiedCombos).toBe(complete.requiredCombos);
  });

  it("rejects the full matrix when one required offline-recovery observation fails", () => {
    const rows = requiredLaunchCombos().map(row);
    const legacy = requiredCombos().map((c) => ({ ...row(), ...c })) as MatrixResult[];
    rows[0].checks.offline_recovery = "failed";
    expect(launchMatrixCoverage(SHA, DIGEST, ASOF, rows, legacy).complete).toBe(false);
  });

  it("the P01 artifact adapter retains pending coverage and binds release/run/human metadata", () => {
    const doc = { release: { gitSha: SHA, manifestSha256: DIGEST, images: {}, opsImages: {}, schemaJournals: {} }, observations: [], legacyRows: [], reviewer: "fixture-reviewer", reviewedAt: ASOF, evidenceRef: "fixture://synthetic-only" };
    const run = { id: 84000008, attempt: 1, path: ".github/workflows/fixture-only.yml" };
    const record = produceLaunchLedger(doc, run, ASOF);
    expect(record.accessibilityMatrix.complete).toBe(false);
    expect(record.accessibilityMatrix.satisfiedCombos).toBe(0);
    expect(record.release).toEqual(doc.release);
    expect(record.workflowRun).toEqual(run);
    for (const patch of [{ reviewer: "" }, { evidenceRef: "" }, { reviewedAt: "2099-01-01" }]) expect(() => produceLaunchLedger({ ...doc, ...patch }, run, ASOF)).toThrow();
    for (const patch of [{ id: 0 }, { attempt: 0 }, { path: "invented" }]) expect(() => produceLaunchLedger(doc, { ...run, ...patch }, ASOF)).toThrow();
    expect(launchMatrixCoverage(SHA, DIGEST, "invalid", []).complete).toBe(false);
  });
});
