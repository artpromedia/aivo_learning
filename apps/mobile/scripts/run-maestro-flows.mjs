#!/usr/bin/env node
/**
 * Per-flow Maestro runner (Prompt 4 WS1.4/WS3) — replaces the single
 * suite-wide `maestro test .maestro` invocation whose evidence died with it
 * on 2026-08-25 (run 32806966311: job-cap kill → NO JUnit, no per-flow
 * timestamps, passed flows indistinguishable from never-run flows; see
 * docs/mobile-app/25-e2e-incident-2026-08-25.md).
 *
 * Contract:
 *  - ONE `maestro test <flow>` process per flow, with a hard per-flow
 *    wall-clock cap (SIGTERM, then SIGKILL). A hung driver costs one flow's
 *    budget, never the job's.
 *  - The journal (JSONL) and the merged JUnit are rewritten after EVERY
 *    flow — an external kill can no longer erase completed evidence.
 *  - Per-flow start/end timestamps, duration, exit code, attempts and
 *    classification are recorded for the certification manifest.
 *  - AT MOST ONE retry, and ONLY for infrastructure-class failures: the
 *    attempt produced NO test verdict (no JUnit, or a timeout/driver death
 *    before any assertion evidence). A flow that produced an assertion
 *    verdict is a PRODUCT failure and is never retried — a red flow stays
 *    red (Prompt 4: "Product assertion failures must remain failures").
 *  - Run-budget guard: when the remaining budget cannot fit another flow,
 *    the rest are recorded as not-executed (a FAILURE in the merged JUnit —
 *    a required flow that did not run is never green) and the runner exits
 *    nonzero. Honest partial evidence beats a runner kill.
 *  - EXCLUSIVE SEGMENT (P06): the trailing `exclusiveFlows` run only after
 *    `gateCmd acquire` has taken the plan's exclusive fixture domains (every
 *    reader lane drained — e2e-journey-groups.mjs), and `gateCmd release`
 *    always runs afterwards (it restores the domain canonical, then releases).
 *    A gate that cannot be acquired within the allowed wait records the
 *    segment NOT-EXECUTED (a failure) — never run unguarded, never green.
 *  - MAIN-PHASE BUDGET (P06): `mainBudgetSeconds` guards the flows before
 *    the segment the way `budgetSeconds` guards the run — the lane's
 *    preflight leases are not renewed, and the plan sizes this bound to end
 *    inside their TTL. Main flows past it are NOT-EXECUTED (failures); the
 *    segment still gets its gate attempt.
 *  - The Maestro process never receives the fixture-control credentials the
 *    gate needs (Maestro embeds its environment in debug artifacts).
 *  - Exit 0 iff every selected flow's final status is passed.
 */
import { execSync, spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, createWriteStream, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { registerLeaseProcess } from "../../../scripts/ci/lease-process-registry.mjs";

export const DEFAULT_PER_FLOW_TIMEOUT_SECONDS = 480;
export const DEFAULT_MAESTRO_DEBUG_ROOT = join(homedir(), ".maestro", "tests");

/**
 * Parse `--flow-timeout "name=seconds,name2=seconds"` into { name: seconds }.
 *
 * Per-FLOW wall-clock overrides exist for the one measured case the uniform
 * cap cannot fit: learner-lesson-complete walks the real staging lesson to
 * its server-confirmed completion, and on the GitHub-hosted emulator that
 * walk reached only stage 3 of 5 in exactly 480s (runs 33506173643 and
 * 33535154147, exit 143, timedOut). A lane-wide raise would let every OTHER
 * hung flow burn the same budget, so the exception is named per flow.
 * Malformed entries fail loudly — a typo silently falling back to the
 * default is how a budget fix evaporates without anyone noticing.
 */
export function parseFlowTimeoutOverrides(raw) {
  const overrides = {};
  for (const part of String(raw ?? "").split(/[\s,]+/).filter(Boolean)) {
    const m = /^(.+?)=(\d+)$/.exec(part);
    const seconds = m ? Number(m[2]) : NaN;
    if (!m || !Number.isInteger(seconds) || seconds <= 0) {
      throw new Error(`--flow-timeout entry "${part}" is not <flow>=<positive seconds>`);
    }
    overrides[basename(m[1], ".yaml")] = seconds;
  }
  return overrides;
}

/**
 * Failure-log signatures that identify an INFRASTRUCTURE failure even when a
 * (failure-free) JUnit was produced — the device or driver died, not an
 * assertion. Grounded in observed failure classes: run #93's
 * IOSDriverTimeoutException, adb device losses, install failures.
 */
export const INFRA_SIGNATURES = [
  /IOSDriverTimeoutException/i,
  /MaestroDriverStartupException/i,
  // Android driver/gRPC channel deaths (run 237: DeviceServerDiedException at
  // 'deviceInfo' 769ms in — the flow never reached the app, yet Maestro wrote
  // the exception into a JUnit <failure> node).
  /DeviceServerDiedException/i,
  /StatusRuntimeException:\s*UNAVAILABLE/i,
  /Command failed \(tcp:\d+\): closed/i,
  /device .* not found/i,
  /device offline/i,
  /adb: no devices/i,
  // iOS device/driver loss mid-handshake (run #82: "Device became unreachable
  // during deviceInfo" while the XCUITest driver was still installing; run
  // #76: DeviceUnreachable at setPermissions before any flow ran).
  /Device became unreachable/i,
  /DeviceUnreachable/i,
  /Unable to launch app/i,
  /Failed to install/i,
  /UiAutomator .*(crash|died|not responding)/i,
  /Connection (refused|reset)/i,
  /No running emulator/i,
];

/** Run 37144077693: iOS simulator launch after reinstall failed because FrontBoard did not know the app. */
export const LAUNCH_INFRA_SIGNATURES = [/is unknown to FrontBoard/i];

/**
 * Failure signatures that identify STATE CONTAMINATION: the flow tripped
 * inside the normalize-auth-state contract — a PREVIOUS flow's residue (a
 * held invitation surviving iOS clearState, a restored session) left the
 * device in a non-normalized auth state. The helper's labelled commands carry
 * "normalize-auth-state" so the verdict names the leaking flow class, not
 * the innocent flow that hit the residue (iOS run 33433327407:
 * rbac-learner-denied-parent-billing failed on push-deeplink-open's held
 * invitation).
 */
export const CONTAMINATION_SIGNATURES = [/normalize-auth-state/i];

/**
 * Classify one finished attempt.
 *  - "passed"              exit 0 and a failure-free JUnit; a timed-out
 *                          teardown after that verdict is still a pass.
 *  - "product-failure"     a JUnit with failure/error nodes exists, OR the
 *                          attempt timed out after reaching the app and
 *                          producing step hierarchies (stuck walk). FINAL,
 *                          never retried.
 *  - "state-contamination" the failure fired inside the normalize-auth-state
 *    contract — residue from an earlier flow, not this flow's product verdict.
 *    FINAL like a product failure (never auto-retried: the leak must be fixed).
 *  - "repeated-failure"    FINAL class only (never an attempt's): both attempts
 *    were infrastructure-class and stopped at the same step with the same
 *    message. Red like every other failure; see isRepeatedFailure.
 *  - "infrastructure"      no verdict was produced and the flow did not get
 *    stuck inside the app (missing/empty JUnit with no step hierarchies,
 *    timeout kill before reaching the app, or an infra signature in the log).
 */
export function classifyAttempt(args) {
  return explainAttempt(args).classification;
}

const matchedSignature = (signatures, text) => signatures.find((re) => re.test(text)) ?? null;

/**
 * classifyAttempt's verdict WITH its reason. Run 49390751469 (android shard
 * 5): three flows were classed "infrastructure" and the log said only "no
 * test verdict was produced", which was false: each had a JUnit failure
 * naming the step, and the class came from a signature match. The reason
 * names the rule that fired: no JUnit, or which signature matched and where.
 */
export function explainAttempt({ exitCode, timedOut = false, junitText, logText, debugLogText, hasStepHierarchy = false }) {
  const hasVerdict = typeof junitText === "string" && /<testcase[\s>]/.test(junitText);
  const hasFailure = hasVerdict && /<(failure|error)[\s>/]/.test(junitText);
  const verdict = (classification, reason) => ({ classification, reason });
  if (hasFailure) {
    // A <failure> node is a PRODUCT verdict only when the app actually said
    // no. Maestro also funnels driver deaths into the same node — judge the
    // failure text (and the attempt log) against the infra signatures first.
    const inJunit = matchedSignature(INFRA_SIGNATURES, junitText);
    if (inJunit) return verdict("infrastructure", `the JUnit failure matched the infrastructure signature ${inJunit}`);
    const inLog = typeof logText === "string" ? matchedSignature(INFRA_SIGNATURES, logText) : null;
    if (inLog) return verdict("infrastructure", `the JUnit has a failure and the attempt log matched the infrastructure signature ${inLog}`);
    const launchEvidence = `${junitText}\n${typeof logText === "string" ? logText : ""}\n${typeof debugLogText === "string" ? debugLogText : ""}`;
    const launch = matchedSignature(LAUNCH_INFRA_SIGNATURES, launchEvidence);
    if (launch) return verdict("infrastructure", `the JUnit has a failure and the launch evidence matched the signature ${launch}`);
    const contamination = matchedSignature(CONTAMINATION_SIGNATURES, junitText);
    if (contamination) return verdict("state-contamination", `the JUnit failure matched the state-contamination signature ${contamination}`);
    return verdict("product-failure", "the JUnit has a failure and no infrastructure signature matched");
  }
  if (exitCode === 0 && hasVerdict) return verdict("passed", "the JUnit has a verdict with no failure and Maestro exited 0");
  if (hasVerdict && exitCode !== 0) {
    // Verdict says all green but the process failed → the harness, not the
    // product (e.g. driver died after the last assertion).
    return verdict("infrastructure", `the JUnit has no failure but Maestro exited ${exitCode}${timedOut ? " (timed out)" : ""}`);
  }
  const noJunit = typeof junitText === "string" ? "the JUnit file has no test case" : "no JUnit file was written";
  const inLog = typeof logText === "string" ? matchedSignature(INFRA_SIGNATURES, logText) : null;
  if (inLog) return verdict("infrastructure", `${noJunit} and the attempt log matched the infrastructure signature ${inLog}`);
  const launch = typeof debugLogText === "string" ? matchedSignature(LAUNCH_INFRA_SIGNATURES, debugLogText) : null;
  if (launch) return verdict("infrastructure", `${noJunit} and the Maestro debug log matched the launch signature ${launch}`);
  if (timedOut && hasStepHierarchy) {
    // Timed out after reaching the app and emitting step hierarchies: the walk
    // got stuck in the product (not a dead driver/emulator), so record it final
    // and never burn another full timeout retrying it.
    return verdict("product-failure", `${noJunit}; the flow timed out after reaching the app (a screen hierarchy exists)`);
  }
  // no verdict and no in-app hierarchy → infrastructure
  return verdict("infrastructure", `${noJunit} and no screen hierarchy exists${timedOut ? " (timed out)" : ""}`);
}

const XML_ENTITIES = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&apos;": "'" };

/** The first line of a JUnit's failure text, entities decoded, at most 300 characters. */
export function firstFailureLine(junitText) {
  const message = extractFailureMessage(junitText);
  if (!message) return null;
  const line = message
    .replace(/&(?:lt|gt|amp|quot|apos);/g, (entity) => XML_ENTITIES[entity])
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find((part) => part.length > 0);
  return line ? line.slice(0, 300) : null;
}

function findCommandFiles(dir) {
  const found = [];
  const walk = (current) => {
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && /^commands.*\.json$/i.test(entry.name)) {
        try {
          found.push({ path: full, mtimeMs: statSync(full).mtimeMs });
        } catch {
          // ignore races
        }
      }
    }
  };
  walk(dir);
  found.sort((a, b) => b.mtimeMs - a.mtimeMs || b.path.localeCompare(a.path));
  return found;
}

/**
 * One line for a Maestro command record: its kind and its selector. Typed
 * text is never included: an inputText command is described by its kind only.
 */
export function describeCommand(command) {
  if (!command || typeof command !== "object") return "unknown command";
  const kind = Object.keys(command)[0];
  if (!kind) return "unknown command";
  const body = command[kind];
  const selector = body && typeof body === "object" ? body.selector ?? body.condition?.visible ?? body.condition?.notVisible ?? null : null;
  const target =
    selector && typeof selector === "object"
      ? selector.idRegex
        ? ` id=${selector.idRegex}`
        : selector.textRegex
          ? ` text=${String(selector.textRegex).slice(0, 80)}`
          : ""
      : "";
  return `${kind.replace(/Command$/, "")}${target}`;
}

/**
 * The step an attempt stopped at, from the commands file Maestro writes in the
 * attempt's debug directory: the last command recorded as FAILED, or else the
 * last one still RUNNING when the attempt ended. Null when there is none.
 */
export function readFailingStep(debugDir) {
  if (typeof debugDir !== "string" || !debugDir) return null;
  for (const file of findCommandFiles(debugDir)) {
    let records;
    try {
      records = JSON.parse(readFileSync(file.path, "utf8"));
    } catch {
      continue; // truncated by a kill: try an older file
    }
    if (!Array.isArray(records)) continue;
    const stopped = (status) => records.filter((r) => r?.metadata?.status === status).pop() ?? null;
    const record = stopped("FAILED") ?? stopped("RUNNING");
    if (!record) continue;
    const sequence = Number.isInteger(record.metadata.sequenceNumber) ? ` (command ${record.metadata.sequenceNumber})` : "";
    return `${describeCommand(record.command)}${sequence}, ${String(record.metadata.status).toLowerCase()}`;
  }
  return null;
}

/**
 * What two failures are compared by: the failing step and the failure's first
 * line with every number replaced, so that a port, a duration or a timestamp
 * does not make the same failure look different. Null without a failure text:
 * two attempts with no verdict at all are not known to be the same failure.
 */
export function failureFingerprint({ failureText, failingStep }) {
  if (typeof failureText !== "string" || failureText.trim() === "") return null;
  const normalize = (text) => String(text).replace(/\d+(?:\.\d+)?/g, "#").replace(/\s+/g, " ").trim();
  return `${failingStep ? normalize(failingStep) : "(step unknown)"} :: ${normalize(failureText)}`;
}

/** True when both attempts stopped at the same step with the same failure text. */
export function isRepeatedFailure(first, second) {
  const a = failureFingerprint(first ?? {});
  const b = failureFingerprint(second ?? {});
  return a !== null && a === b;
}

const PIN_OR_SECRET_LINE = /(MAESTRO_LEARNER_PIN(?:_D[1-4])?\s*[:=]\s*|PASSWORD\s*[:=]\s*)(?:"(?:[^"\\]|\\.)*"|[^\s,}\]]+)/gi;

/**
 * Return a bounded, PIN-safe tail of a Maestro attempt's `maestro.log`.
 * Strips `Inputting text` trace lines (which can carry single-digit PIN taps)
 * and redacts PIN/password key-value pairs before anything lands in journal.jsonl.
 */
export function sanitizeMaestroLogTail(text, maxLines = 80, maxChars = 8192) {
  if (typeof text !== "string" || text.trim().length === 0) return null;
  const safeLines = text
    .split(/\r?\n/)
    .filter((line) => line.length > 0 && !/Inputting text/i.test(line))
    .map((line) => line.replace(PIN_OR_SECRET_LINE, "$1[REDACTED]"));
  if (safeLines.length === 0) return null;
  const tail = safeLines.slice(-maxLines).join("\n");
  return tail.length > maxChars ? tail.slice(-maxChars) : tail;
}

const ROOT_PRIORITY_PATTERNS = [
  /^lesson-support-sheet$/,
  /^lesson-root-/,
  /^teaching-studio-/,
  /^generated-studio-workspace-native$/,
  /^learner-session-complete$/,
  /^auth-(?:signed-(?:in|out)-root|pin-screen|legacy-screen|clerk-.*)$/,
  /^shell-body-/,
  /-root(?:$|-)/,
];

/**
 * Extract the most diagnostic screen root identifier from a Maestro hierarchy JSON tree.
 */
export function extractLastRootFromHierarchy(node) {
  if (!node || typeof node !== "object") return null;
  const ids = [];
  const visit = (n) => {
    if (!n || typeof n !== "object") return;
    const attrs = n.attributes && typeof n.attributes === "object" ? n.attributes : {};
    const rawId = attrs["resource-id"] || attrs.accessibilityIdentifier || "";
    if (typeof rawId === "string" && rawId && !rawId.startsWith("com.")) {
      ids.push(rawId);
    } else if (
      typeof attrs.accessibilityText === "string" &&
      /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/.test(attrs.accessibilityText)
    ) {
      ids.push(attrs.accessibilityText);
    }
    if (Array.isArray(n.children)) {
      for (const child of n.children) visit(child);
    }
  };
  visit(node);
  if (ids.length === 0) return null;
  for (const pattern of ROOT_PRIORITY_PATTERNS) {
    const hit = ids.find((id) => pattern.test(id));
    if (hit) return hit;
  }
  return ids[0];
}

/**
 * Render a compact indented text + id digest from a Maestro hierarchy JSON tree.
 */
export function formatHierarchyDigest(node, maxLines = 60, maxChars = 4096) {
  if (!node || typeof node !== "object") return null;
  const lines = [];
  const visit = (n, depth = 0) => {
    if (!n || typeof n !== "object" || lines.length >= maxLines) return;
    const attrs = n.attributes && typeof n.attributes === "object" ? n.attributes : {};
    let label = attrs.text || attrs.accessibilityText || attrs.hintText || "";
    const ident = attrs["resource-id"] || attrs.accessibilityIdentifier || "";
    if (ident && !String(ident).startsWith("com.")) {
      label = label ? `${label} #${ident}` : `#${ident}`;
    }
    if (label) {
      lines.push(`${"  ".repeat(Math.min(depth, 10))}${String(label).replace(/\s+/g, " ").slice(0, 110)}`);
    }
    if (Array.isArray(n.children)) {
      for (const child of n.children) visit(child, depth + 1);
    }
  };
  visit(node, 0);
  if (lines.length === 0) return null;
  const joined = lines.join("\n");
  return joined.length > maxChars ? joined.slice(0, maxChars) : joined;
}

function findHierarchyFiles(dir) {
  const found = [];
  const walk = (current) => {
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /hierarchy/i.test(entry.name) && entry.name.endsWith(".json")) {
        try {
          found.push({ path: full, mtimeMs: statSync(full).mtimeMs });
        } catch {
          // ignore races
        }
      }
    }
  };
  walk(dir);
  found.sort((a, b) => b.mtimeMs - a.mtimeMs || b.path.localeCompare(a.path));
  return found;
}

/**
 * Inspect THIS attempt's Maestro debug directory under `root`: returns its path,
 * raw & sanitized `maestro.log`, and the latest step hierarchy's root + digest.
 */
export function readAttemptDebugArtifacts(root, startedAtMs, { excludeDirs } = {}) {
  const empty = {
    debugDir: null,
    debugLogText: "",
    maestroLogTail: null,
    hasStepHierarchy: false,
    lastRoot: null,
    hierarchyDigest: null,
  };
  if (!Number.isFinite(startedAtMs)) return empty;
  try {
    const newest = readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => {
        const path = join(root, entry.name);
        if (excludeDirs && excludeDirs.has(path)) return null;
        try {
          return { path, mtimeMs: statSync(path).mtimeMs };
        } catch {
          return null;
        }
      })
      .filter((entry) => entry !== null && entry.mtimeMs >= startedAtMs - 10)
      .sort((a, b) => b.mtimeMs - a.mtimeMs || b.path.localeCompare(a.path))[0];
    if (!newest) return empty;
    const logFile = join(newest.path, "maestro.log");
    const debugLogText = existsSync(logFile) ? readFileSync(logFile, "utf8") : "";
    const maestroLogTail = sanitizeMaestroLogTail(debugLogText);
    const hierarchyFiles = findHierarchyFiles(newest.path);
    let hasStepHierarchy = false;
    let lastRoot = null;
    let hierarchyDigest = null;
    for (const file of hierarchyFiles) {
      try {
        const parsed = JSON.parse(readFileSync(file.path, "utf8"));
        if (parsed && typeof parsed === "object") {
          hasStepHierarchy = true;
          lastRoot = extractLastRootFromHierarchy(parsed) ?? "unknown";
          hierarchyDigest = formatHierarchyDigest(parsed);
          break;
        }
      } catch {
        // try older hierarchy file if the newest was truncated by SIGKILL
      }
    }
    return {
      debugDir: newest.path,
      debugLogText,
      maestroLogTail,
      hasStepHierarchy,
      lastRoot,
      hierarchyDigest,
    };
  } catch {
    return empty;
  }
}

export function readAttemptDebugLog(root, startedAtMs) {
  return readAttemptDebugArtifacts(root, startedAtMs).debugLogText;
}

/**
 * Capture the Android crash ring buffer while the emulator/device is still up.
 * Returns null gracefully when `adb` is unavailable (e.g. iOS lanes) or empty.
 */
export function captureAdbCrashLog(maxLines = 80, maxChars = 8192) {
  try {
    const devices = spawnSync("adb", ["devices"], {
      encoding: "utf8",
      timeout: 1500,
    });
    if (devices.error || devices.status !== 0 || typeof devices.stdout !== "string") return null;
    if (!/\tdevice\b/.test(devices.stdout)) return null;
    const res = spawnSync("adb", ["logcat", "-b", "crash", "-d"], {
      encoding: "utf8",
      timeout: 3000,
    });
    if (res.error || res.status !== 0 || typeof res.stdout !== "string") return null;
    const lines = res.stdout
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l.length > 0 && !/^-+\s*beginning of crash/i.test(l));
    if (lines.length === 0) return null;
    const tail = lines.slice(-maxLines).join("\n");
    return tail.length > maxChars ? tail.slice(-maxChars) : tail;
  } catch {
    return null;
  }
}

/**
 * Environment the gate needs and flows never do: the staging fixture-route
 * secret and the controller's parent credentials. Stripped from every Maestro
 * child — Maestro copies its environment into the debug artifacts CI uploads.
 */
export const GATE_ONLY_ENV = [/^FIXTURE_AUTH_TOKEN$/, /^E2E_STAGING_/];

/** The environment a Maestro attempt receives (GATE_ONLY_ENV removed). */
export function maestroEnv(env) {
  return Object.fromEntries(Object.entries(env).filter(([k]) => !GATE_ONLY_ENV.some((re) => re.test(k))));
}

/**
 * The exclusive segment must be the TRAILING part of the flow list: the gate
 * waits for every reader lane, so anything scheduled after the segment would
 * run under a lease it does not need, and anything in it but earlier would
 * run unguarded. Fail loudly on any other shape.
 */
export function validateExclusiveFlows(flows, exclusiveFlows) {
  if (exclusiveFlows.length === 0) return;
  const tail = flows.slice(flows.length - exclusiveFlows.length);
  const same = tail.length === exclusiveFlows.length && tail.every((f, i) => f === exclusiveFlows[i]);
  if (!same) {
    throw new Error(
      `--exclusive-flows must be the trailing segment of --flows in the same order (got [${exclusiveFlows.join(" ")}], ` +
        `flows end with [${tail.join(" ")}]) — a gated flow must never run before its gate`,
    );
  }
}

/** Run `gateCmd <phase>` with the FULL environment; never throws. */
function runGate(gateCmd, phase, { env, waitSeconds, deadline = null, log }) {
  const startedAt = Date.now();
  const res = spawnSync(`${gateCmd} ${phase}`, {
    shell: true,
    env: {
      ...env,
      GATE_PHASE: phase,
      GATE_WAIT_SECONDS: String(Math.floor(waitSeconds)),
      GATE_ACQUIRE_DEADLINE_MS: deadline === null ? "" : String(deadline),
    },
    stdio: ["ignore", "inherit", "inherit"],
    // The gate enforces the deadline for every child. Keep a backstop for
    // an unresponsive wrapper, and preserve the legacy command timeout.
    timeout: deadline === null ? (waitSeconds + 600) * 1000 : Math.max(0, deadline - startedAt) + 1_000,
  });
  const exitCode = res.status ?? (res.error ? -1 : 1);
  if (res.error) log(`::warning title=Exclusive gate ${phase} errored::${String(res.error).slice(0, 200)}`);
  return { ok: exitCode === 0, exitCode, durationMs: Date.now() - startedAt };
}

/** XML-escape for the merged JUnit. */
const esc = (s) =>
  String(s).replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]);

/** First failure/error message from a Maestro JUnit, for the merged report. */
export function extractFailureMessage(junitText) {
  if (typeof junitText !== "string") return null;
  const m = junitText.match(/<(?:failure|error)[^>]*message="([^"]*)"/);
  if (m) return m[1];
  const body = junitText.match(/<(?:failure|error)[^>]*>([\s\S]*?)<\/(?:failure|error)>/);
  return body ? body[1].trim().slice(0, 500) : null;
}

/**
 * Render the merged JUnit from final per-flow records. not-executed flows are
 * FAILURES: a required flow that never ran must not read as green to any
 * consumer, JUnit-naive ones included.
 */
export function renderMergedJunit(records, { suiteName }) {
  const cases = records
    .map((r) => {
      const time = (r.durationMs ?? 0) / 1000;
      const open = `  <testcase name="${esc(r.flow)}" classname="${esc(suiteName)}" time="${time.toFixed(1)}"`;
      if (r.status === "passed") return `${open}/>`;
      const message =
        r.status === "not-executed"
          ? `not-executed: ${r.reason ?? "run budget exhausted"}`
          : (r.failureMessage ?? `${r.classification} after ${r.attempts} attempt(s)`);
      return `${open}>\n    <failure message="${esc(message)}"/>\n  </testcase>`;
    })
    .join("\n");
  const failures = records.filter((r) => r.status !== "passed").length;
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<testsuite name="${esc(suiteName)}" tests="${records.length}" failures="${failures}">\n` +
    `${cases}\n</testsuite>\n`
  );
}

/** Spawn one maestro attempt with a hard wall-clock cap. */
function runAttempt({ maestroBin, flowPath, junitPath, logPath, timeoutSeconds, extraArgs, env }) {
  return new Promise((resolveAttempt) => {
    const startedAt = new Date();
    const log = createWriteStream(logPath);
    const child = spawn(maestroBin, ["test", flowPath, "--format", "junit", "--output", junitPath, ...extraArgs], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
      detached: false,
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 10_000).unref();
    }, timeoutSeconds * 1000);
    child.stdout.on("data", (d) => {
      log.write(d);
      process.stdout.write(d);
    });
    child.stderr.on("data", (d) => {
      log.write(d);
      process.stderr.write(d);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      log.end();
      resolveAttempt({
        startedAt: startedAt.toISOString(),
        finishedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt.getTime(),
        exitCode: code,
        timedOut,
      });
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      log.end(`spawn error: ${err.message}\n`);
      resolveAttempt({
        startedAt: startedAt.toISOString(),
        finishedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt.getTime(),
        exitCode: -1,
        timedOut,
        spawnError: err.message,
      });
    });
  });
}

export async function runFlows(opts) {
  const {
    flows, // ["a.yaml", …] in execution order
    flowsDir,
    reportDir,
    journalPath,
    mergedJunitPath,
    suiteName,
    maestroBin = "maestro",
    maestroDebugRoot = DEFAULT_MAESTRO_DEBUG_ROOT,
    perFlowTimeoutSeconds = DEFAULT_PER_FLOW_TIMEOUT_SECONDS,
    /** { [flow basename]: seconds } — see parseFlowTimeoutOverrides. */
    flowTimeoutOverrides = {},
    budgetSeconds = null,
    recoverCmd = null,
    recoverTimeoutMs = 180_000,
    extraArgs = [],
    env = process.env,
    log = console.error,
    /** Trailing flows run only under the gate (see the contract above). */
    exclusiveFlows = [],
    /** Shell command; invoked as `<gateCmd> acquire` / `<gateCmd> release`. */
    gateCmd = null,
    /** The plan's bound on how long the acquire may wait for readers to drain. */
    gateWaitSeconds = 0,
    /** The plan's budget for the whole segment, reserved when allowing same-run reader waits. */
    exclusiveSegmentBudgetSeconds = null,
    /**
     * Guard for the flows BEFORE the exclusive segment (null = budgetSeconds):
     * the lane's preflight leases are not renewed, so the plan bounds the
     * main phase to keep them inside their TTL on the shard that also waits
     * at the gate (e2e-plan.mjs mainBudgetSeconds).
     */
    mainBudgetSeconds = null,
    /** Collector for Android crash ring buffer captured immediately after a failed attempt. */
    captureCrashLog = captureAdbCrashLog,
  } = opts;
  validateExclusiveFlows(flows, exclusiveFlows);
  if (exclusiveSegmentBudgetSeconds !== null && (!Number.isFinite(exclusiveSegmentBudgetSeconds) || exclusiveSegmentBudgetSeconds < 0)) {
    throw new Error("--exclusive-segment-budget-seconds must be a non-negative number");
  }
  if (exclusiveSegmentBudgetSeconds > 0 && !Number.isFinite(budgetSeconds)) {
    throw new Error("--exclusive-segment-budget-seconds requires a finite --budget-seconds");
  }
  const firstExclusive = exclusiveFlows.length > 0 ? flows.length - exclusiveFlows.length : -1;
  const childEnv = maestroEnv(env);
  let gateAttempted = false;
  const claimedDebugDirs = new Set();

  mkdirSync(reportDir, { recursive: true });
  writeFileSync(journalPath, "");
  const journal = (entry) => appendFileSync(journalPath, `${JSON.stringify(entry)}\n`);
  const records = [];
  const persist = () => writeFileSync(mergedJunitPath, renderMergedJunit(records, { suiteName }));
  const runStart = Date.now();

  journal({
    kind: "run-start",
    suiteName,
    flows,
    exclusiveFlows,
    gateWaitSeconds,
    exclusiveSegmentBudgetSeconds,
    mainBudgetSeconds,
    perFlowTimeoutSeconds,
    flowTimeoutOverrides,
    budgetSeconds,
    at: new Date().toISOString(),
  });

  const notExecutedFrom = (i, reason) => {
    for (const skipped of flows.slice(i)) {
      const rec = { flow: skipped, status: "not-executed", reason, attempts: 0, durationMs: 0, classification: "not-executed" };
      records.push(rec);
      journal({ kind: "flow-final", ...rec });
    }
    persist();
  };

  try {
  for (let i = 0; i < flows.length; i++) {
    const flow = flows[i];
    // The budget guard measures against THIS flow's cap, not the lane
    // default: an overridden flow must reserve its own (larger) slice, and
    // an un-overridden flow must not be refused because some other flow is
    // allowed to run long.
    const flowTimeoutSeconds = flowTimeoutOverrides[basename(flow, ".yaml")] ?? perFlowTimeoutSeconds;
    if (i === firstExclusive) {
      const availableSeconds = budgetSeconds === null ? Infinity : budgetSeconds - (Date.now() - runStart) / 1000;
      const segmentNeed = Math.max(flowTimeoutSeconds, exclusiveSegmentBudgetSeconds ?? 0);
      const deadline = exclusiveSegmentBudgetSeconds > 0
        ? Math.floor(runStart + (budgetSeconds - segmentNeed) * 1000)
        : null;
      const waitSeconds = Math.max(0, Math.min(gateWaitSeconds, availableSeconds - segmentNeed));
      const maxWaitSeconds = deadline === null ? waitSeconds : Math.max(0, availableSeconds - segmentNeed);
      gateAttempted = Boolean(gateCmd) && (deadline === null || deadline > Date.now());
      const gate = gateAttempted
        ? runGate(gateCmd, "acquire", { env, waitSeconds, deadline, log })
        : { ok: false, exitCode: null, durationMs: 0 };
      journal({ kind: "gate", phase: "acquire", ok: gate.ok, exitCode: gate.exitCode, waitSeconds: Math.floor(waitSeconds), maxWaitSeconds: Math.floor(maxWaitSeconds), durationMs: gate.durationMs, at: new Date().toISOString() });
      if (!gate.ok) {
        let why = "no --gate-cmd: an exclusive segment never runs without its lease";
        if (gateCmd && !gateAttempted) {
          why = `run budget cannot spare time for the exclusive gate with ${segmentNeed}s reserved for the segment`;
        } else if (gateCmd) {
          const waited = deadline === null
            ? `within ${Math.floor(waitSeconds)}s`
            : `after ${Math.round(gate.durationMs / 1000)}s (planned wait ${Math.floor(waitSeconds)}s, maximum ${Math.floor(maxWaitSeconds)}s)`;
          why = `exclusive gate not acquired (exit ${gate.exitCode}) ${waited} — see the gate diagnostics`;
        }
        notExecutedFrom(i, why);
        log(`::error title=Exclusive segment not executed::${flows.length - i} flow(s) recorded as failures — ${why}`);
        break;
      }
    }
    const elapsedSeconds = (Date.now() - runStart) / 1000;
    const remainingBudget = budgetSeconds === null ? Infinity : budgetSeconds - elapsedSeconds;
    const inMainPhase = firstExclusive < 0 || i < firstExclusive;
    const remainingMain = inMainPhase && mainBudgetSeconds !== null ? mainBudgetSeconds - elapsedSeconds : Infinity;
    if (remainingMain < flowTimeoutSeconds && remainingBudget >= flowTimeoutSeconds && firstExclusive > i) {
      // The main phase's lease window is spent: its remaining flows are
      // failures, and the exclusive segment still gets its gate attempt.
      for (const skipped of flows.slice(i, firstExclusive)) {
        const rec = {
          flow: skipped,
          status: "not-executed",
          reason: `main-phase budget (${mainBudgetSeconds}s, the lane's lease window) exhausted after ${Math.round(elapsedSeconds)}s`,
          attempts: 0,
          durationMs: 0,
          classification: "not-executed",
        };
        records.push(rec);
        journal({ kind: "flow-final", ...rec });
      }
      persist();
      log(`::error title=E2E main-phase budget exhausted::${firstExclusive - i} flow(s) not executed — recorded as failures, never as green.`);
      i = firstExclusive - 1; // the loop's i++ lands on the first exclusive flow (the gate)
      continue;
    }
    if (remainingBudget < flowTimeoutSeconds || remainingMain < flowTimeoutSeconds) {
      // Honest exhaustion: everything not yet run is recorded as a failure.
      notExecutedFrom(i, `run budget exhausted after ${Math.round(elapsedSeconds)}s (${i}/${flows.length} flows executed)`);
      log(
        `::error title=E2E run budget exhausted::${flows.length - i} flow(s) not executed — recorded as failures, never as green. Shard is over-packed or the device is slow; see the journal.`,
      );
      break;
    }

    const standardPath = join(flowsDir, flow);
    const acceptancePath = join(dirname(flowsDir), "acceptance", flow);
    const flowPath = !existsSync(standardPath) && existsSync(acceptancePath) ? acceptancePath : standardPath;
    const stem = basename(flow, ".yaml");
    let final = null;
    let firstInfraEvidence = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      const junitPath = join(reportDir, `${stem}.attempt${attempt}.xml`);
      const logPath = join(reportDir, `${stem}.attempt${attempt}.log`);
      log(`── flow ${i + 1}/${flows.length}: ${flow} (attempt ${attempt}) ──`);
      const res = await runAttempt({
        maestroBin,
        flowPath,
        junitPath,
        logPath,
        timeoutSeconds: flowTimeoutSeconds,
        extraArgs,
        env: childEnv,
      });
      const junitText = existsSync(junitPath) ? readFileSync(junitPath, "utf8") : null;
      const logText = existsSync(logPath) ? readFileSync(logPath, "utf8") : "";
      const artifacts = readAttemptDebugArtifacts(maestroDebugRoot, Date.parse(res.startedAt), {
        excludeDirs: claimedDebugDirs,
      });
      if (artifacts.debugDir) claimedDebugDirs.add(artifacts.debugDir);
      const { classification, reason: classificationReason } = explainAttempt({
        ...res,
        junitText,
        logText,
        debugLogText: artifacts.debugLogText,
        hasStepHierarchy: artifacts.hasStepHierarchy,
      });
      const failureEvidence =
        classification === "passed"
          ? {}
          : {
              classificationReason,
              failureText: firstFailureLine(junitText),
              failingStep: readFailingStep(artifacts.debugDir),
              debugDir: artifacts.debugDir,
              lastRoot: artifacts.lastRoot,
              hierarchyDigest: artifacts.hierarchyDigest,
              maestroLogTail: artifacts.maestroLogTail,
              adbCrashLog: typeof captureCrashLog === "function" ? captureCrashLog() : null,
            };
      journal({
        kind: "attempt",
        flow,
        attempt,
        ...res,
        classification,
        junit: junitText ? junitPath : null,
        ...failureEvidence,
      });

      if (classification === "passed") {
        if (res.timedOut) {
          log(
            `::warning title=Flow finished at the wall-clock cap::${flow} passed but the ${flowTimeoutSeconds}s cap fired during teardown — raise its timeout floor`,
          );
        }
        final = { flow, status: "passed", classification, attempts: attempt, ...res };
        break;
      }
      if (classification === "product-failure" || classification === "state-contamination") {
        // An assertion verdict or in-app stuck timeout exists — final, NEVER retried.
        // A state-contamination verdict is equally final: retrying would only
        // re-trip on the same residue and hide the flow that leaked it.
        const junitMessage = extractFailureMessage(junitText);
        const failureMessage =
          junitMessage ??
          (res.timedOut && artifacts.hasStepHierarchy
            ? `product-failure: stuck at ${artifacts.lastRoot ?? "unknown"}`
            : classification);
        log(
          `::error title=Product failure on ${flow}::${failureMessage}${artifacts.debugDir ? ` (debugDir=${artifacts.debugDir})` : ""}`,
        );
        final = {
          flow,
          status: "failed",
          classification,
          attempts: attempt,
          failureMessage,
          ...failureEvidence,
          ...res,
        };
        break;
      }
      // infrastructure-class: one diagnostic retry, then final.
      const stoppedAt = `${failureEvidence.failingStep ? ` at ${failureEvidence.failingStep}` : ""}${failureEvidence.failureText ? `: ${failureEvidence.failureText}` : ""}`;
      const exitNote = `exit ${res.exitCode}${res.timedOut ? ", timed out" : ""}`;
      if (attempt === 2) {
        // Two attempts that stop at the same step with the same message are
        // one repeatable failure, not two device accidents (run 49390751469:
        // language-family-parent died twice in the first inputText). The flow
        // is red either way; the class tells the reader not to blame the device.
        const repeated = isRepeatedFailure(firstInfraEvidence, failureEvidence);
        const failureMessage = repeated
          ? `repeated failure: both attempts failed${stoppedAt} (${exitNote})`
          : `infrastructure failure persisted across ${attempt} attempts (${exitNote})${stoppedAt ? `; attempt ${attempt} failed${stoppedAt}` : ""}`;
        log(
          `::error title=${repeated ? "Repeated failure" : "Infrastructure failure"} on ${flow}::${failureMessage} [${classificationReason}]${artifacts.debugDir ? ` (debugDir=${artifacts.debugDir})` : ""}`,
        );
        final = {
          flow,
          status: "failed",
          classification: repeated ? "repeated-failure" : classification,
          attempts: attempt,
          failureMessage,
          ...failureEvidence,
          ...res,
        };
      } else {
        firstInfraEvidence = failureEvidence;
        log(
          `::warning title=Infrastructure-class failure on ${flow}::${classificationReason}${stoppedAt ? `; failed${stoppedAt}` : ""} (${exitNote}) — ONE diagnostic retry.`,
        );
        if (recoverCmd) {
          // Device recovery between attempts (e.g. simulator reboot for the
          // run-#93 XCUITest-driver death class), including re-warming the
          // driver before attempt 2. Recovery failing is itself an infra
          // signal — logged, and attempt 2 renders the verdict.
          try {
            execSync(recoverCmd, { stdio: "inherit", timeout: recoverTimeoutMs });
            journal({ kind: "recovery", flow, cmd: recoverCmd, ok: true, at: new Date().toISOString() });
          } catch (err) {
            journal({ kind: "recovery", flow, cmd: recoverCmd, ok: false, error: String(err).slice(0, 300), at: new Date().toISOString() });
            log(`::warning title=Recovery command failed::${String(err).slice(0, 200)}`);
          }
        }
      }
    }
    records.push(final);
    journal({ kind: "flow-final", ...final });
    persist(); // evidence survives an external kill from here on
  }
  } finally {
    // RELEASE, whatever happened in the segment (flow failure, timeout, budget
    // exhaustion, or unexpected error): the gate restores the domain canonical,
    // then releases it, so a writer flow that died mid-switch never leaks into
    // the next reader lane.
    if (gateAttempted && gateCmd) {
      const rel = runGate(gateCmd, "release", { env, waitSeconds: 0, log });
      journal({ kind: "gate", phase: "release", ok: rel.ok, exitCode: rel.exitCode, durationMs: rel.durationMs, at: new Date().toISOString() });
      if (!rel.ok) {
        log(`::warning title=Exclusive gate release failed::exit ${rel.exitCode} — the lane cleanup step retries the restore-and-release; an unreleased lease expires on its own`);
      }
    }
  }

  const passed = records.filter((r) => r.status === "passed").length;
  const failed = records.filter((r) => r.status === "failed").length;
  const notExecuted = records.filter((r) => r.status === "not-executed").length;
  journal({ kind: "run-end", passed, failed, notExecuted, at: new Date().toISOString() });
  persist();
  log(`per-flow runner: ${passed} passed, ${failed} failed, ${notExecuted} not-executed (of ${flows.length})`);
  return { records, passed, failed, notExecuted, ok: failed === 0 && notExecuted === 0 && passed === flows.length };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  // A cancelled step does not stop this process (GitHub signals the step's
  // shell only), and it would go on to its gate and take a lease after the
  // job's release step. The release step finds it here and stops it first
  // (scripts/ci/stop-lease-processes.mjs).
  registerLeaseProcess("flow-runner");
  const arg = (name, dflt) => {
    const i = process.argv.indexOf(`--${name}`);
    return i >= 0 ? process.argv[i + 1] : dflt;
  };
  const flows = (arg("flows", "") ?? "").split(/[\s,]+/).filter(Boolean);
  if (flows.length === 0) {
    console.error("::error title=run-maestro-flows::--flows is empty — a runner invoked with no flows must never report green.");
    process.exit(1);
  }
  const reportDir = arg("report-dir", "maestro-report");
  const budget = arg("budget-seconds", "");
  const exclusiveSegmentBudget = arg("exclusive-segment-budget-seconds", "");
  runFlows({
    flows,
    flowsDir: arg("flows-dir", ".maestro/flows"),
    reportDir,
    journalPath: arg("journal", join(reportDir, "journal.jsonl")),
    mergedJunitPath: arg("merged-junit", join(reportDir, "report.xml")),
    suiteName: arg("suite-name", "maestro"),
    maestroBin: arg("maestro-bin", "maestro"),
    maestroDebugRoot: arg("maestro-debug-root", DEFAULT_MAESTRO_DEBUG_ROOT),
    perFlowTimeoutSeconds: Number(arg("per-flow-timeout", String(DEFAULT_PER_FLOW_TIMEOUT_SECONDS))),
    flowTimeoutOverrides: parseFlowTimeoutOverrides(arg("flow-timeout", "")),
    budgetSeconds: budget === "" ? null : Number(budget),
    recoverCmd: arg("recover-cmd", "") || null,
    recoverTimeoutMs: Number(arg("recover-timeout-seconds", "180")) * 1000,
    exclusiveFlows: (arg("exclusive-flows", "") ?? "").split(/[\s,]+/).filter(Boolean),
    gateCmd: arg("gate-cmd", "") || null,
    gateWaitSeconds: Number(arg("gate-wait-seconds", "0")) || 0,
    exclusiveSegmentBudgetSeconds: exclusiveSegmentBudget === "" ? null : Number(exclusiveSegmentBudget),
    mainBudgetSeconds: arg("main-budget-seconds", "") === "" ? null : Number(arg("main-budget-seconds", "")),
  }).then(
    (r) => process.exit(r.ok ? 0 : 1),
    (err) => {
      console.error(`::error title=run-maestro-flows crashed::${err.stack ?? err}`);
      process.exit(1);
    },
  );
}
