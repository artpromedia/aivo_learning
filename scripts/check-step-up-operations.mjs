#!/usr/bin/env node
/**
 * Step-up operation registry gate (tenth red-team round).
 *
 * The platform console's step-up exchange (`POST /api/auth/step-up`) resolves
 * the client's operation key through HIGH_RISK_OPERATIONS
 * (packages/security/src/platform.ts). An operation string that is not in the
 * registry 400s as unknown_operation — the operator can NEVER elevate, and
 * the console action is silently dead the moment the backend demands step-up
 * (this shipped: the config console passed its dialog label, the exports
 * dialog passed prose, and the serve-mode rollback passed a sentence).
 *
 * TypeScript now enforces key membership at compile time (`run(operation:
 * HighRiskOperationKey, …)`, `as const satisfies`). This gate closes what the
 * type system cannot see:
 *
 *   1. Every STRING LITERAL passed as a step-up operation anywhere in
 *      apps/platform-admin/src exists in the registry (catches `as`-casts,
 *      string-typed wrappers, and future drift if a signature loosens).
 *   2. The registry's scope for every operation the console uses matches the
 *      scope the BACKEND route actually demands — pinned here as an explicit
 *      truth table with file provenance, so a scope change on either side
 *      fails CI instead of minting grants the backend rejects (or vice
 *      versa).
 *
 * Identifier-valued first arguments (wrapper forwarding like
 * `runReload(operation, …)`) are typed HighRiskOperationKey and are the type
 * system's job; this gate deliberately checks literals only.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const REGISTRY_FILE = join(ROOT, "packages/security/src/platform.ts");
const CONSOLE_SRC = join(ROOT, "apps/platform-admin/src");

// ── 1. Parse the registry (keys + scopes) from source ─────────────────────
const registrySource = readFileSync(REGISTRY_FILE, "utf8");
const registryBlock = registrySource.match(
  /export const HIGH_RISK_OPERATIONS = \{([\s\S]*?)\} as const satisfies Record<string, HighRiskOperation>/,
);
if (!registryBlock) {
  console.error(
    "check-step-up-operations: could not locate the `HIGH_RISK_OPERATIONS = { … } as const satisfies` block in packages/security/src/platform.ts — if the declaration form changed, update this gate.",
  );
  process.exit(1);
}
const registry = new Map(); // key -> scope
for (const m of registryBlock[1].matchAll(
  /"([a-zA-Z_.]+)":\s*\{\s*permission:[^,]+,\s*scope:\s*"([a-z:_-]+)"/g,
)) {
  registry.set(m[1], m[2]);
}
if (registry.size === 0) {
  console.error("check-step-up-operations: parsed zero registry entries — parser drift, fix the gate.");
  process.exit(1);
}

// ── 2. Backend truth table: operation -> the scope the backend verifies ───
// Provenance (grep-verifiable):
//   tenant.suspend            admin-svc routes/platform.ts        verifyStepUpViaIdentity(req, "tenant:suspend")
//   billing.mutate            admin-svc routes/platform.ts        seat-limit: verifyStepUpViaIdentity(req, "config:update")
//                             billing-svc admin-subscriptions     "config:update"
//   feature_flags.write       admin-svc routes/feature-flags.ts   verifyStepUpViaIdentity(req, "config:update")
//   config.write              admin-svc routes/platform-config.ts apply+rollback: verifyStepUpViaIdentity(req, "config:update")
//   focus.release.crossTenant admin-svc routes/focus-ops.ts       verifyStepUpViaIdentity(req, "focus:release")
//   focus.quarantine          admin-svc routes/focus-ops.ts       verifyStepUpViaIdentity(req, "focus:release")
//   impersonation.start       identity-svc routes/impersonation.ts impersonationStepUpVerifier() → "user:impersonate"
//   impersonation.remote_end  identity-svc routes/impersonation.ts sessions/:id/end, same verifier → "user:impersonate"
//   pilot.create              identity-svc admin pilots           requireStepUp("pilot:create")
//   compliance.export         admin-svc evidence routes           "data:export"
//   data.export               data-governance export-jobs.ts      hasVerifiedStepUp → scope "data:export"
//   role.change               identity-svc admin staff            "role:change"
//   jobs.destructive          admin-svc jobs run-now              "config:update"
//   security.policy.write     admin-svc security incidents        "config:update"
//   tutor_agent.*             tutor-svc lib/step-up.ts            "config:update"
//   learner.profile_review    assessment-svc learner-adaptive-profile.ts review → stepUpRefused "config:update"
const BACKEND_SCOPES = {
  "tenant.suspend": "tenant:suspend",
  "billing.mutate": "config:update",
  "feature_flags.write": "config:update",
  "config.write": "config:update",
  "focus.release.crossTenant": "focus:release",
  "focus.quarantine": "focus:release",
  "impersonation.start": "user:impersonate",
  "impersonation.remote_end": "user:impersonate",
  "pilot.create": "pilot:create",
  "compliance.export": "data:export",
  "data.export": "data:export",
  "dsar.erase": "data:erase",
  "role.change": "role:change",
  "jobs.destructive": "config:update",
  "security.policy.write": "config:update",
  "tutor_agent.kill": "config:update",
  "tutor_agent.stage.write": "config:update",
  "tutor_agent.tool.kill": "config:update",
  "learner.profile_review": "config:update",
};

const failures = [];

for (const [op, backendScope] of Object.entries(BACKEND_SCOPES)) {
  const registered = registry.get(op);
  if (registered === undefined) {
    failures.push(`operation "${op}" is in this gate's backend table but MISSING from HIGH_RISK_OPERATIONS`);
  } else if (registered !== backendScope) {
    failures.push(
      `operation "${op}": registry scope "${registered}" != backend-verified scope "${backendScope}" — a grant minted for one is refused by the other`,
    );
  }
}

// ── 3. Scan the console for operation literals ────────────────────────────
// The console root must exist. A path below it came from a listing and may
// have been removed since (scripts/ci/listed-files.mjs).
function* walk(dir, list = readdirSync) {
  for (const entry of list(dir)) {
    const p = join(dir, entry);
    const st = statListed(p);
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) {
      if (entry === "node_modules" || entry === "__tests__") continue;
      yield* walk(p, readListedDir);
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.tsx?$/.test(entry)) {
      yield p;
    }
  }
}

// Literal first arguments to the step-up runners and the dialog's operation
// prop. Wrapper names are included so a wrapper whose parameter type ever
// loosens back to `string` is still caught at its literal call sites.
const CALL_RE = /\b(?:run|runReload|mutate|stepUp\.run)\(\s*(?:"([^"]+)"|`([^`]+)`)/g;
const PROP_RE = /\boperation=\{?\s*"([^"]+)"/g;

let literalCount = 0;
for (const file of walk(CONSOLE_SRC)) {
  const src = readListedFile(file);
  if (src === null) continue; // listed, then removed: nothing to scan
  const rel = file.slice(ROOT.length);
  for (const re of [CALL_RE, PROP_RE]) {
    re.lastIndex = 0;
    for (const m of src.matchAll(re)) {
      const literal = m[1] ?? m[2];
      // `mutate(` also matches plain data-layer helpers (e.g. bffMutate is
      // excluded by the \b word boundary, but a local `mutate("POST", …)`
      // style call would surface here). Only treat it as an operation when
      // it LOOKS like one (lowercase dotted key) or is registered — anything
      // else that reaches a step-up runner is exactly the drift this gate
      // exists to catch, so unknown dotted keys still fail.
      const looksLikeOperation =
        /^[a-z][a-zA-Z_]*(\.[a-zA-Z_]+)+$/.test(literal) || registry.has(literal);
      const httpVerb = /^(GET|POST|PUT|PATCH|DELETE)$/.test(literal);
      if (httpVerb) continue;
      literalCount += 1;
      if (!looksLikeOperation || !registry.has(literal)) {
        failures.push(
          `${rel}: step-up operation ${JSON.stringify(literal)} is not a registered HIGH_RISK_OPERATIONS key`,
        );
      }
    }
  }
}

if (literalCount === 0) {
  failures.push(
    "scanned zero step-up operation literals in apps/platform-admin/src — scanner drift (the console definitely has step-up call sites); fix the gate patterns",
  );
}

if (failures.length > 0) {
  console.error("Step-up operation registry gate FAILED:\n");
  for (const f of failures) console.error(`  ✗ ${f}`);
  console.error(
    "\nEvery operation passed to useStepUp/StepUpDialog must exist in HIGH_RISK_OPERATIONS (packages/security/src/platform.ts) and its scope must match what the backend route verifies.",
  );
  process.exit(1);
}

console.log(
  `Step-up operation registry gate OK: ${registry.size} registered operations, ${literalCount} console literals verified, ${Object.keys(BACKEND_SCOPES).length} backend scope pins hold.`,
);
