#!/usr/bin/env node
/**
 * run-maestro-with-secure-pin.mjs — audited secure-PIN transport for the
 * Maestro device lanes (mobile E2E security response, P0).
 *
 * WHY THIS EXISTS (credential-exposure incident, run 33433327407): the old
 * workflow split MAESTRO_LEARNER_PIN in shell (`${PIN:0:1}`…) and appended the
 * four one-character digits to $GITHUB_ENV. GitHub Actions echoes every
 * GITHUB_ENV-accumulated variable into the `env:` header of EVERY LATER STEP's
 * log group — the full PIN was masked, the digits were not, so all four
 * appeared in clear text in every device job's log and the PIN was trivially
 * reconstructable. Masking one-character values is not an option (it corrupts
 * unrelated log output), so the digits must never reach $GITHUB_ENV or a log
 * at all.
 *
 * This wrapper is the ONLY sanctioned path from the single protected
 * MAESTRO_LEARNER_PIN secret to the per-digit variables the PIN-pad flows
 * read. It:
 *
 *   1. reads the full PIN from EXACTLY ONE protected environment variable
 *      (MAESTRO_LEARNER_PIN — step-level env from the secret store, which the
 *      runner masks as `***` in the step's env header);
 *   2. validates only the SHAPE (exactly four ASCII digits) — the value is
 *      never compared, logged, or echoed;
 *   3. derives MAESTRO_LEARNER_PIN_D1..D4 in process memory;
 *   4. places the digit variables ONLY in the spawned child's environment —
 *      never in $GITHUB_ENV, never in the wrapper's own environment exports,
 *      never on stdout/stderr;
 *   5. removes the full MAESTRO_LEARNER_PIN from the child environment (no
 *      flow reads it, and Maestro embeds the child env verbatim into its
 *      debug artifacts — the fewer copies exist, the fewer scrubs must hold);
 *   6. refuses argument shapes whose purpose is to dump an environment
 *      (`env`/`printenv` as the command, `--print-env`-style flags, `sh -x`);
 *   7. preserves the child's exit status exactly (and its terminating signal
 *      by convention, 128+n);
 *   8. redacts every PIN-derived variable if the diagnostic child-env listing
 *      (--print-child-env) is requested.
 *
 * The wrapper also mirrors the fixture controller's collab-account derivation
 * in process memory, so Maestro signs into the account the controller
 * registered when explicit collab credentials are not provisioned.
 *
 * Usage:
 *   MAESTRO_LEARNER_PIN=**** node scripts/ci/run-maestro-with-secure-pin.mjs \
 *     [--require-pin] [--print-child-env] -- <command> [args...]
 *
 * Exit codes: child's own code on a normal run; 2 usage error; 1 refusal
 * (malformed PIN, denylisted argument, missing PIN under --require-pin).
 */
import { spawn } from "node:child_process";
import process from "node:process";

/** Env names this wrapper owns end-to-end. Everything matching is redacted in diagnostics. */
export const PIN_ENV_NAMES = [
  "MAESTRO_LEARNER_PIN",
  "MAESTRO_LEARNER_PIN_D1",
  "MAESTRO_LEARNER_PIN_D2",
  "MAESTRO_LEARNER_PIN_D3",
  "MAESTRO_LEARNER_PIN_D4",
];

export const COLLAB_PASSWORD_SUFFIX = "Cb7!";
export const COLLAB_EMAIL_TAG = "e2e-collab";

/**
 * Derive the collaboration account exactly as the staging fixture controller
 * does. Explicit non-empty collab credentials always win.
 */
export function deriveCollabCredentials(env) {
  const derived = {};
  const parentEmail = env.MAESTRO_PARENT_EMAIL;
  const parentPassword = env.MAESTRO_PARENT_PASSWORD;
  if (
    (env.MAESTRO_COLLAB_EMAIL === undefined || env.MAESTRO_COLLAB_EMAIL === "") &&
    typeof parentEmail === "string" &&
    parentEmail !== ""
  ) {
    const at = parentEmail.indexOf("@");
    const email = at < 0
      ? `${parentEmail}+${COLLAB_EMAIL_TAG}`
      : `${parentEmail.slice(0, at)}+${COLLAB_EMAIL_TAG}@${parentEmail.slice(at + 1)}`;
    derived.MAESTRO_COLLAB_EMAIL = email.trim().toLowerCase();
  }
  if (
    (env.MAESTRO_COLLAB_PASSWORD === undefined || env.MAESTRO_COLLAB_PASSWORD === "") &&
    typeof parentPassword === "string" &&
    parentPassword !== ""
  ) {
    derived.MAESTRO_COLLAB_PASSWORD = `${parentPassword}${COLLAB_PASSWORD_SUFFIX}`;
  }
  return derived;
}

/** True for env names whose VALUE must never be printed by this wrapper. */
export function isRedactedEnvName(name) {
  return (
    /^MAESTRO_LEARNER_PIN(_D[1-4])?$/.test(name) ||
    /PASSWORD|TOKEN|SECRET|OTP|COOKIE|AUTHORIZATION|PIN/i.test(name)
  );
}

/**
 * Argument shapes that exist to dump an environment. The child commands this
 * wrapper runs (node runners, maestro test) never need any of these, and a
 * verbose/debug mode that prints the child env would republish the digits the
 * wrapper exists to contain — so they are refused outright, never warned past.
 */
const ENV_DUMPING_COMMANDS = new Set(["env", "printenv", "set", "export"]);
const ENV_DUMPING_FLAGS = new Set([
  "--print-env",
  "--env",
  "--env-debug",
  "--debug-env",
  "--dump-env",
  "--show-env",
  "--verbose-env",
]);

/**
 * Returns a refusal reason when the child argv would dump its environment,
 * else null. Exported so the unit tests pin the exact policy.
 */
export function envDumpRefusal(argv) {
  if (argv.length === 0) return "no child command given";
  const command = String(argv[0]).split(/[\\/]/).pop() ?? "";
  if (ENV_DUMPING_COMMANDS.has(command)) {
    return `refusing to run "${command}": it prints the child environment, which carries the derived PIN digits`;
  }
  for (const raw of argv.slice(1)) {
    const arg = String(raw);
    if (ENV_DUMPING_FLAGS.has(arg)) {
      return `refusing argument "${arg}": an env-dumping debug mode would republish the derived PIN digits`;
    }
    // `sh -x` / `bash -xe` trace every expansion — including env values —
    // into stderr, which lands in the job log.
    if ((command === "sh" || command === "bash" || command === "dash" || command === "zsh") && /^-[a-z]*x[a-z]*$/i.test(arg)) {
      return `refusing shell trace flag "${arg}": xtrace echoes expansions (and their values) into the log`;
    }
  }
  return null;
}

/** Exactly four ASCII digits — shape only; the value itself is never inspected further. */
export function pinShapeValid(pin) {
  return typeof pin === "string" && /^[0-9]{4}$/.test(pin);
}

/**
 * Build the child environment: parent env minus every PIN-derived name, plus
 * freshly derived digit variables when a PIN is present. Pure — unit-tested
 * without spawning.
 */
export function buildChildEnv(parentEnv, pin) {
  const child = {};
  for (const [k, v] of Object.entries(parentEnv)) {
    if (PIN_ENV_NAMES.includes(k)) continue; // never inherit a stale copy
    if (v !== undefined) child[k] = v;
  }
  Object.assign(child, deriveCollabCredentials(child));
  if (pin !== null) {
    child.MAESTRO_LEARNER_PIN_D1 = pin[0];
    child.MAESTRO_LEARNER_PIN_D2 = pin[1];
    child.MAESTRO_LEARNER_PIN_D3 = pin[2];
    child.MAESTRO_LEARNER_PIN_D4 = pin[3];
  }
  return child;
}

/** Diagnostic listing with every sensitive value replaced — NAMES only carry information. */
export function renderChildEnvDiagnostic(childEnv) {
  return Object.keys(childEnv)
    .sort()
    .map((k) => `${k}=${isRedactedEnvName(k) ? "[redacted]" : "[set]"}`)
    .join("\n");
}

const SIGNAL_EXIT = { SIGHUP: 129, SIGINT: 130, SIGQUIT: 131, SIGKILL: 137, SIGTERM: 143 };

async function main() {
  const argv = process.argv.slice(2);
  const sep = argv.indexOf("--");
  const ownArgs = sep >= 0 ? argv.slice(0, sep) : [];
  const childArgs = sep >= 0 ? argv.slice(sep + 1) : argv;
  const requirePin = ownArgs.includes("--require-pin");
  const printChildEnv = ownArgs.includes("--print-child-env");
  const unknown = ownArgs.filter((a) => !["--require-pin", "--print-child-env"].includes(a));
  if (unknown.length > 0) {
    console.error(`usage error: unknown wrapper flag(s) ${unknown.join(", ")} (wrapper flags go before --)`);
    process.exit(2);
  }
  if (childArgs.length === 0) {
    console.error("usage: run-maestro-with-secure-pin.mjs [--require-pin] [--print-child-env] -- <command> [args...]");
    process.exit(2);
  }
  const refusal = envDumpRefusal(childArgs);
  if (refusal) {
    console.error(`::error title=secure-pin wrapper refused::${refusal}`);
    process.exit(1);
  }

  const rawPin = process.env.MAESTRO_LEARNER_PIN;
  let pin = null;
  if (rawPin === undefined || rawPin === "") {
    if (requirePin) {
      console.error(
        "::error title=MAESTRO_LEARNER_PIN required::this lane's flows read the PIN digits and --require-pin is set. " +
          "Provision the single four-digit MAESTRO_LEARNER_PIN repository secret (the legacy D1..D4 secrets are never read).",
      );
      process.exit(1);
    }
    console.error(
      "::notice title=MAESTRO_LEARNER_PIN not provisioned::the child runs WITHOUT PIN digit variables; " +
        "PIN-dependent flows will fail with an honest missing-fixture symptom.",
    );
  } else if (!pinShapeValid(rawPin)) {
    // Shape failure only — the value is never echoed, described, or partially shown.
    console.error("::error title=MAESTRO_LEARNER_PIN malformed::the secret must be exactly four digits. The value was not logged.");
    process.exit(1);
  } else {
    pin = rawPin;
  }

  const childEnv = buildChildEnv(process.env, pin);
  if (printChildEnv) {
    console.error("child environment (values redacted — names only):");
    console.error(renderChildEnvDiagnostic(childEnv));
  }

  const child = spawn(childArgs[0], childArgs.slice(1), {
    env: childEnv,
    stdio: "inherit",
    shell: false, // arguments pass through verbatim; no shell re-expansion
  });
  child.on("error", (err) => {
    console.error(`::error title=secure-pin wrapper spawn failed::${err.message}`);
    process.exit(1);
  });
  child.on("exit", (code, signal) => {
    if (signal) {
      console.error(`child terminated by ${signal}`);
      process.exit(SIGNAL_EXIT[signal] ?? 1);
    }
    process.exit(code ?? 1);
  });
}

// Import-safe for the unit tests: only run as a CLI when executed directly.
import { pathToFileURL } from "node:url";
import path from "node:path";
const runDirectly = (() => {
  try {
    return Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  } catch {
    return false;
  }
})();
if (runDirectly) {
  main().catch((err) => {
    console.error(String(err instanceof Error ? err.message : err));
    process.exit(1);
  });
}
