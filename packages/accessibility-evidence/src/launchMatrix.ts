import { AAC_INPUT_METHODS, type AacInputMethod } from "@aivo/accessibility-contract";
import { LEARNER_PRESENTATION_PROFILES, type LearnerPresentationProfile } from "@aivo/learner-ui/presentation";
import { MATRIX_CONFIGS, MATRIX_SURFACES, bindingComplete, isStale, matrixCoverageForSha, type MatrixConfig, type MatrixResult } from "./matrix.js";

/** Device classes, not a claim that an unobserved OS/browser version works. */
export const LAUNCH_ENVIRONMENTS = [
  { id: "windows_web", product: "web", os: /^Windows/i, configs: ["nvda", "jaws", "switch_hid", "keyboard", "aac_companion", "eye_gaze", "head_pointer"] },
  { id: "macos_web", product: "web", os: /^macOS/i, configs: ["voiceover", "switch_os", "keyboard", "aac_companion", "head_pointer"] },
  { id: "ios_web", product: "web", os: /^(iOS|iPadOS)/i, configs: ["voiceover", "switch_os", "keyboard", "aac_companion"] },
  { id: "android_web", product: "web", os: /^Android/i, configs: ["talkback", "switch_os", "keyboard", "aac_companion"] },
  { id: "ios_phone", product: "mobile", os: /^iOS/i, configs: ["voiceover", "switch_os", "keyboard", "aac_companion"] },
  { id: "ios_small_phone", product: "mobile", os: /^iOS/i, configs: ["voiceover", "switch_os", "keyboard", "aac_companion"] },
  { id: "ios_tablet", product: "mobile", os: /^iPadOS/i, configs: ["voiceover", "switch_os", "keyboard", "aac_companion"] },
  { id: "android_phone", product: "mobile", os: /^Android/i, configs: ["talkback", "switch_os", "keyboard", "aac_companion"] },
  { id: "android_small_phone", product: "mobile", os: /^Android/i, configs: ["talkback", "switch_os", "keyboard", "aac_companion"] },
  { id: "android_tablet", product: "mobile", os: /^Android/i, configs: ["talkback", "switch_os", "keyboard", "aac_companion"] },
  { id: "aivo_pad", product: "mobile", os: /^(AivoOS|Android)/i, configs: ["talkback", "switch_os", "keyboard", "aac_companion"] },
] as const;
export type LaunchEnvironment = (typeof LAUNCH_ENVIRONMENTS)[number]["id"];

const VISUAL_CONFIGS: readonly MatrixConfig[] = ["magnification", "text_scaling", "high_contrast", "reduced_motion", "captions"];
export const LAUNCH_SURFACES = [...MATRIX_SURFACES, "s10_auth_recovery", "s11_learner_switch", "s12_assessment", "s13_progress", "s14_adult_approval"] as const;
export type LaunchSurface = (typeof LAUNCH_SURFACES)[number];
export const OBSERVATION_CHECKS = ["focus_order", "names_states", "announcements", "target_reachability", "rtl", "contrast", "error_recovery", "offline_recovery"] as const;

export interface LaunchCombo {
  environment: LaunchEnvironment;
  config: MatrixConfig;
  surface: LaunchSurface;
  profile: LearnerPresentationProfile;
  direction: "ltr" | "rtl";
  inputMethod: AacInputMethod | null;
}

export interface LaunchObservation extends Omit<MatrixResult, "surface">, LaunchCombo {
  manifestSha256: string;
  configurationSha256: string;
  evidenceSha256: string;
  reviewer: string;
  reviewedAt: string;
  execution: "human_physical" | "human_desktop" | "automated";
  checks: Record<(typeof OBSERVATION_CHECKS)[number], "passed" | "failed" | "not_tested">;
}

export function requiredLaunchCombos(): LaunchCombo[] {
  const combos: LaunchCombo[] = [];
  for (const environment of LAUNCH_ENVIRONMENTS) {
    for (const config of [...environment.configs, ...VISUAL_CONFIGS] as MatrixConfig[]) {
      for (const surface of LAUNCH_SURFACES) for (const profile of LEARNER_PRESENTATION_PROFILES) {
        for (const direction of ["ltr", "rtl"] as const) {
          for (const inputMethod of config === "aac_companion" ? AAC_INPUT_METHODS : [null]) {
            combos.push({ environment: environment.id, config, surface, profile, direction, inputMethod });
          }
        }
      }
    }
  }
  return combos;
}

export const launchComboKey = (c: LaunchCombo): string => [c.environment, c.config, c.surface, c.profile, c.direction, c.inputMethod ?? "none"].join("/");
const digest = (v: unknown): boolean => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
const namedHuman = (v: unknown): boolean => typeof v === "string" && !!v.trim() && !/\[bot\]|^bot$|^automated$|^pending$|^unknown$/i.test(v.trim());

export function observationProblems(r: LaunchObservation, sha: string, manifestSha256: string, asOf: string): string[] {
  const problems: string[] = [];
  const environment = LAUNCH_ENVIRONMENTS.find((e) => e.id === r.environment);
  const asMatrix = { ...r, surface: "s3_lesson_shell" } as MatrixResult;
  if (!environment || r.product !== environment.product || !environment.os.test(r.os)) problems.push("environment/product/OS mismatch");
  if (r.product === "web" ? !r.browser?.trim() : r.browser !== null) problems.push("exact browser or native identity required");
  if (!(MATRIX_CONFIGS as readonly string[]).includes(r.config)) problems.push("unknown AT configuration");
  if (!bindingComplete(asMatrix) || r.gitSha !== sha) problems.push("incomplete or wrong exact-build binding");
  if (isStale(asMatrix, asOf)) problems.push("stale/invalid/future test date");
  if (!digest(manifestSha256) || r.manifestSha256 !== manifestSha256 || !digest(r.configurationSha256) || !digest(r.evidenceSha256)) problems.push("manifest/configuration/evidence digest required");
  if (!namedHuman(r.evaluator) || !namedHuman(r.reviewer) || r.evaluator === r.reviewer) problems.push("actual tester and independent human reviewer required");
  const reviewed = Date.parse(r.reviewedAt);
  if (!Number.isFinite(reviewed) || reviewed > Date.parse(asOf) || reviewed < Date.parse(`${r.evaluatedAt}T00:00:00Z`)) problems.push("invalid review time");
  const expectedExecution = r.product === "mobile" ? "human_physical" : "human_desktop";
  if (r.execution !== expectedExecution || /emulator|simulator|cuttlefish/i.test(r.device)) problems.push("real assistive-technology execution required; automation is supplemental");
  if (!["keyboard", ...VISUAL_CONFIGS].includes(r.config) && !r.atVersion?.trim()) problems.push("AT version required");
  if (OBSERVATION_CHECKS.some((check) => r.checks?.[check] !== "passed")) problems.push("required observation check missing/failed");
  return problems;
}

export function launchMatrixCoverage(sha: string, manifestSha256: string, asOf: string, rows: LaunchObservation[], legacyRows: MatrixResult[] = []) {
  const combos = requiredLaunchCombos();
  const required = new Set(combos.map(launchComboKey));
  const byKey = new Map<string, LaunchObservation[]>();
  const problems: string[] = [];
  if (!/^[0-9a-f]{40}$/i.test(sha) || !digest(manifestSha256) || !Number.isFinite(Date.parse(asOf))) problems.push("full candidate, manifest digest and valid evaluation time required");
  for (const r of rows) {
    const key = launchComboKey(r);
    if (!required.has(key)) problems.push(`${key}: unknown/non-required combination`);
    const matches = byKey.get(key) ?? [];
    matches.push(r);
    byKey.set(key, matches);
  }
  const unsatisfied = combos.flatMap((c) => {
    const observations = byKey.get(launchComboKey(c)) ?? [];
    if (!observations.length) return [{ ...c, status: "untested", problems: ["no observation"] }];
    const rowProblems = observations.flatMap((r) => observationProblems(r, sha, manifestSha256, asOf));
    if (observations.some((r) => r.result !== "passes")) rowProblems.push("failed/partial/untested observation cannot be masked by a pass");
    return rowProblems.length ? [{ ...c, status: "blocked", problems: rowProblems }] : [];
  });
  const legacy = matrixCoverageForSha(sha, asOf, legacyRows);
  return {
    gitSha: sha, manifestSha256, requiredCombos: combos.length + legacy.total,
    satisfiedCombos: problems.length ? 0 : combos.length - unsatisfied.length + legacy.satisfied,
    unsatisfied: [...unsatisfied, ...legacy.unsatisfied], problems,
    complete: problems.length === 0 && unsatisfied.length === 0 && legacy.complete,
  };
}

export interface LaunchLedgerInput {
  release: { gitSha: string; manifestSha256: string; images: Record<string, unknown>; opsImages: Record<string, unknown>; schemaJournals: Record<string, unknown> };
  observations: LaunchObservation[];
  legacyRows: MatrixResult[];
  reviewer: string;
  reviewedAt: string;
  evidenceRef: string;
}

export function produceLaunchLedger(doc: LaunchLedgerInput, run: { id: number; attempt: number; path: string }, now: string) {
  if (!Array.isArray(doc.observations) || !Array.isArray(doc.legacyRows)) throw new Error("observation and legacy row arrays required");
  const release = doc.release;
  if (!/^[0-9a-f]{40}$/.test(release?.gitSha ?? "") || !digest(release?.manifestSha256)) throw new Error("full frozen candidate/manifest binding required");
  for (const key of ["images", "opsImages", "schemaJournals"] as const) if (!release[key] || typeof release[key] !== "object" || Array.isArray(release[key])) throw new Error(`${key} binding required`);
  if (!Number.isSafeInteger(run.id) || run.id <= 0 || !Number.isSafeInteger(run.attempt) || run.attempt <= 0 || !run.path?.startsWith(".github/workflows/")) throw new Error("actual Actions run/attempt/path required");
  if (!Number.isFinite(Date.parse(now)) || !/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}$/.test(doc.reviewer ?? "") || !Number.isFinite(Date.parse(doc.reviewedAt)) || Date.parse(doc.reviewedAt) > Date.parse(now) || !doc.evidenceRef?.trim()) throw new Error("actual reviewer/review time and substantive evidence reference required");
  const report = launchMatrixCoverage(release.gitSha, release.manifestSha256, now, doc.observations, doc.legacyRows);
  return {
    schema: "aivo.launch-ledger/v1", release, observedAt: now, workflowRun: run,
    accessibilityMatrix: { ...report, evidenceRef: doc.evidenceRef, reviewer: doc.reviewer, reviewedAt: doc.reviewedAt },
    validationOnly: "Artifact provenance/latest attempt and real observations still require P01/P11 verification; this file is not GO.",
  };
}
