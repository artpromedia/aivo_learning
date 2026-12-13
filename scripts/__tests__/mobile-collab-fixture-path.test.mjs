/**
 * The collaboration fixture path, end to end through the pieces that can be
 * exercised without a device: credential resolution (scripts/ci/
 * collab-credentials.mjs), per-shard fixture requirements (apps/mobile/
 * scripts/e2e-shard-fixtures.mjs), and the mobile-e2e workflow wiring that
 * has to agree with both.
 *
 * Mobile E2E run #642 (seed-preflight job 108690477728) failed before a
 * single device booted: the preflight demanded MAESTRO_COLLAB_EMAIL /
 * MAESTRO_COLLAB_PASSWORD by NAME while binding neither, the Android Maestro
 * step resolved them from an inline three-source `||` chain, and the
 * controller derived a third address from the parent. These tests hold that
 * path to one answer per platform per run.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

import {
  resolveCollabCredentials,
  collabEnv,
  deriveCollabEmail,
  deriveDeviceCollabEmail,
  deriveCollabPassword,
} from "../ci/collab-credentials.mjs";
import {
  shardVars,
  inviteAliasesForShard,
  needsCollabCredentials,
  INVITE_TOKEN_ALIASES,
} from "../../apps/mobile/scripts/e2e-shard-fixtures.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const WORKFLOW = readFileSync(path.join(ROOT, ".github/workflows/mobile-e2e.yml"), "utf8");
/** The `detect` step (fixture preflight) body, comments removed. */
const DETECT_SCRIPT = WORKFLOW.slice(
  WORKFLOW.indexOf("- name: Validate required fixtures for the selected flows"),
  WORKFLOW.indexOf('echo "required_fixtures='),
)
  .split("\n")
  .filter((line) => !/^\s*#/.test(line))
  .join("\n");

const PARENT = { MAESTRO_PARENT_EMAIL: "e2e@aivolearning.com", MAESTRO_PARENT_PASSWORD: "Pw-parent-1" };

// ── 1. One resolution, one source ───────────────────────────────────────────

test("the platform-specific pair wins over the shared and E2E_STAGING ones", () => {
  const r = resolveCollabCredentials(
    {
      ...PARENT,
      MAESTRO_ANDROID_COLLAB_EMAIL: "Android.Collab@AivoLearning.com",
      MAESTRO_ANDROID_COLLAB_PASSWORD: "pw-android",
      MAESTRO_COLLAB_EMAIL: "shared.collab@aivolearning.com",
      MAESTRO_COLLAB_PASSWORD: "pw-shared",
      E2E_STAGING_COLLAB_EMAIL: "staging.collab@aivolearning.com",
      E2E_STAGING_COLLAB_PASSWORD: "pw-staging",
    },
    "android",
  );
  assert.equal(r.ok, true);
  assert.equal(r.email, "android.collab@aivolearning.com", "canonical (trimmed, lowercased) form");
  assert.equal(r.password, "pw-android");
  assert.match(r.source, /^MAESTRO_ANDROID_COLLAB_EMAIL/);
});

test("the shared pair serves a platform that has no platform-specific one", () => {
  const env = {
    ...PARENT,
    MAESTRO_COLLAB_EMAIL: "shared.collab@aivolearning.com",
    MAESTRO_COLLAB_PASSWORD: "pw-shared",
  };
  const android = resolveCollabCredentials(env, "android");
  const ios = resolveCollabCredentials(env, "ios");
  assert.deepEqual(
    [android.email, android.password],
    [ios.email, ios.password],
    "both platforms answer with the same shared identity",
  );
  assert.equal(android.email, "shared.collab@aivolearning.com");
});

test("E2E_STAGING_COLLAB_* remains the last explicit source", () => {
  const r = resolveCollabCredentials(
    { ...PARENT, E2E_STAGING_COLLAB_EMAIL: "legacy@aivolearning.com", E2E_STAGING_COLLAB_PASSWORD: "pw-legacy" },
    "android",
  );
  assert.equal(r.ok, true);
  assert.equal(r.email, "legacy@aivolearning.com");
  assert.match(r.source, /^E2E_STAGING_COLLAB_EMAIL/);
});

test("halves are never combined across sources — a half-configured source is an error", () => {
  const r = resolveCollabCredentials(
    {
      ...PARENT,
      MAESTRO_ANDROID_COLLAB_EMAIL: "android.collab@aivolearning.com",
      MAESTRO_COLLAB_EMAIL: "shared.collab@aivolearning.com",
      MAESTRO_COLLAB_PASSWORD: "pw-shared",
    },
    "android",
  );
  assert.equal(r.ok, false, "the android email must NOT borrow the shared password");
  assert.match(r.error, /MAESTRO_ANDROID_COLLAB_\* is half-configured: MAESTRO_ANDROID_COLLAB_PASSWORD is empty/);
});

test("an empty secret is ABSENT, not configured — the derived fallback still applies", () => {
  const r = resolveCollabCredentials(
    {
      ...PARENT,
      MAESTRO_ANDROID_COLLAB_EMAIL: "",
      MAESTRO_ANDROID_COLLAB_PASSWORD: "",
      MAESTRO_COLLAB_EMAIL: "   ",
      MAESTRO_COLLAB_PASSWORD: "",
      E2E_STAGING_COLLAB_EMAIL: "",
      E2E_STAGING_COLLAB_PASSWORD: "",
    },
    "android",
  );
  assert.equal(r.ok, true, "unset GitHub secrets interpolate as empty strings");
  assert.equal(r.email, deriveDeviceCollabEmail(PARENT.MAESTRO_PARENT_EMAIL));
  assert.equal(r.password, deriveCollabPassword(PARENT.MAESTRO_PARENT_PASSWORD));
  assert.match(r.source, /^derived:MAESTRO_PARENT_EMAIL/);
});

test("device caregiver and shared parent fixture use distinct addresses", () => {
  assert.equal(deriveDeviceCollabEmail("E2E@AivoLearning.com"), "e2e+e2e-collab-caregiver@aivolearning.com");
  assert.equal(resolveCollabCredentials(PARENT, "ios").email, resolveCollabCredentials(PARENT, "android").email);
  assert.equal(deriveCollabEmail("E2E@AivoLearning.com"), "e2e+e2e-collab@aivolearning.com");
  assert.equal(deriveCollabPassword("Pw-parent-1"), "Pw-parent-1Cb7!");
});

test("no collaboration pair and no parent pair fails with a provisioning instruction", () => {
  const r = resolveCollabCredentials({}, "android");
  assert.equal(r.ok, false);
  assert.match(r.error, /MAESTRO_COLLAB_EMAIL \+ MAESTRO_COLLAB_PASSWORD/);
});

test("a half-configured parent cannot silently produce a derived identity", () => {
  const r = resolveCollabCredentials({ MAESTRO_PARENT_EMAIL: "e2e@aivolearning.com" }, "android");
  assert.equal(r.ok, false);
  assert.match(r.error, /MAESTRO_PARENT_PASSWORD is empty/);
});

test("the recipient may not alias another fixture identity", () => {
  const r = resolveCollabCredentials(
    {
      ...PARENT,
      MAESTRO_CAREGIVER_EMAIL: "caregiver@aivolearning.com",
      MAESTRO_COLLAB_EMAIL: "Caregiver@AivoLearning.com",
      MAESTRO_COLLAB_PASSWORD: "pw-shared",
    },
    "android",
  );
  assert.equal(r.ok, false);
  assert.match(r.error, /MAESTRO_CAREGIVER_EMAIL/);
});

test("an unknown platform is refused rather than silently treated as shared", () => {
  const r = resolveCollabCredentials({ ...PARENT }, "web");
  assert.equal(r.ok, false);
  assert.match(r.error, /unknown platform/);
});

test("every consumer namespace receives the SAME resolved pair", () => {
  const r = resolveCollabCredentials({ ...PARENT }, "android");
  const mapped = collabEnv(r);
  assert.deepEqual(mapped, {
    E2E_STAGING_COLLAB_EMAIL: r.email,
    E2E_STAGING_COLLAB_PASSWORD: r.password,
    MAESTRO_COLLAB_EMAIL: r.email,
    MAESTRO_COLLAB_PASSWORD: r.password,
  });
});

test("the CLI reports the source and never a value", () => {
  const res = spawnSync(process.execPath, [path.join(ROOT, "scripts/ci/collab-credentials.mjs"), "--platform", "android"], {
    env: { PATH: process.env.PATH, ...PARENT },
    encoding: "utf8",
  });
  const out = `${res.stdout}${res.stderr}`;
  assert.equal(res.status, 0, out);
  assert.match(out, /derived:MAESTRO_PARENT_EMAIL/);
  assert.ok(!out.includes(deriveCollabEmail(PARENT.MAESTRO_PARENT_EMAIL)), "no email value in the log");
  assert.ok(!out.includes(PARENT.MAESTRO_PARENT_PASSWORD), "no password value in the log");
});

test("an unresolvable pair exits non-zero with a named cause and no value", () => {
  const res = spawnSync(process.execPath, [path.join(ROOT, "scripts/ci/collab-credentials.mjs"), "--platform", "android"], {
    env: { PATH: process.env.PATH, MAESTRO_COLLAB_EMAIL: "someone@aivolearning.com" },
    encoding: "utf8",
  });
  assert.equal(res.status, 1);
  assert.match(`${res.stdout}${res.stderr}`, /half-configured/);
  assert.ok(!`${res.stdout}${res.stderr}`.includes("someone@aivolearning.com"));
});

// ── 2. Per-shard fixture requirements come from the flow YAML ───────────────

test("the collaboration shard leases the collaboration invitation on its own", () => {
  const aliases = inviteAliasesForShard("collaboration-invitation-acceptance.yaml login-parent.yaml");
  assert.deepEqual(aliases, ["invite.collaboration_existing_account"]);
  assert.ok(
    !aliases.includes("invite.identity_new_account"),
    "push-deeplink-open.yaml is NOT in this shard — its invitation must not be rotated here",
  );
  assert.equal(needsCollabCredentials("collaboration-invitation-acceptance.yaml"), true);
});

test("the identity-invite shard leases only the identity invitation", () => {
  assert.deepEqual(inviteAliasesForShard("push-deeplink-open.yaml"), ["invite.identity_new_account"]);
  assert.equal(needsCollabCredentials("push-deeplink-open.yaml"), false);
});

test("a shard that consumes no invitation leases nothing", () => {
  assert.deepEqual(inviteAliasesForShard("login-parent.yaml"), []);
  assert.equal(needsCollabCredentials("login-parent.yaml"), false);
});

test("shard variables are the RECURSIVE set the flows read (subflows included)", () => {
  const vars = shardVars("collaboration-invitation-acceptance.yaml");
  for (const name of ["MAESTRO_COLLAB_EMAIL", "MAESTRO_COLLAB_PASSWORD", "MAESTRO_COLLAB_INVITE_TOKEN"]) {
    assert.ok(vars.includes(name), `${name} is read by the collaboration flow`);
  }
  assert.deepEqual(
    Object.values(INVITE_TOKEN_ALIASES).sort(),
    ["invite.collaboration_existing_account", "invite.identity_new_account"],
    "identity and collaboration invitations stay separate",
  );
});

// ── 3. The workflow agrees with both ────────────────────────────────────────

const manifestRequired = (platform) => {
  const res = spawnSync(
    process.execPath,
    [path.join(ROOT, "apps/mobile/scripts/maestro-fixture-manifest.mjs"), "--suite", "release-critical", "--platform", platform, "--json"],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout).required;
};

test("the android suite requires the collaboration credentials and the seed preflight binds them", () => {
  const required = manifestRequired("android");
  assert.ok(required.includes("MAESTRO_COLLAB_EMAIL") && required.includes("MAESTRO_COLLAB_PASSWORD"));
  // The preflight resolves the pair through the same module the device lane
  // uses — binding a name it never reads is what produced the #642 verdict.
  assert.match(DETECT_SCRIPT, /collab-credentials\.mjs" --platform "\$platform" --mode check/);
  for (const name of [
    "MAESTRO_ANDROID_COLLAB_EMAIL",
    "MAESTRO_ANDROID_COLLAB_PASSWORD",
    "MAESTRO_COLLAB_EMAIL",
    "MAESTRO_COLLAB_PASSWORD",
    "E2E_STAGING_COLLAB_EMAIL",
    "E2E_STAGING_COLLAB_PASSWORD",
  ]) {
    assert.match(WORKFLOW, new RegExp(`${name}: \\$\\{\\{ secrets\\.${name} \\}\\}`), `${name} reaches the resolver`);
  }
});


test("the Android recipient resolver receives the same credential sources in detection, seeding and the device shard", () => {
  const step = (name) => {
    const start = WORKFLOW.indexOf(`      - name: ${name}\n`);
    assert.notEqual(start, -1, name);
    return WORKFLOW.slice(start, WORKFLOW.indexOf("\n      - ", start + 1));
  };
  // Detection checks presence only, so it reads every source as configured.
  // Seeding and the shard resolve the recipient of the Android shards' family:
  // on the unnamed family the configured sources exactly as detection reads
  // them; on a pull request's `pr` family no configured collaboration pair
  // (each pair is blanked whole) and the family's own parent pair, so the
  // recipient is derived from it. Both halves of a pair always take the same
  // form, so halves of different credential pairs are never coalesced.
  const forms = {
    detect: (key) => `${key}: \${{ secrets.${key} }}\n`,
    familyCollab: (key) => `${key}: \${{ needs.plan.outputs.android_family == 'shared' && secrets.${key} || '' }}\n`,
    familyParent: (key, field) => `${key}: \${{ env.FAMILY_PARENT_${field} || secrets.${key} }}\n`,
  };
  const expected = (stage, role, prefix) => {
    if (stage === "Validate required fixtures for the selected flows") return forms.detect;
    if (role === "COLLAB") return forms.familyCollab;
    if (prefix === "MAESTRO_ANDROID") return forms.familyParent;
    return forms.detect; // the shared parent sources, behind the family's MAESTRO_ANDROID_PARENT_*
  };
  const stages = [
    "Validate required fixtures for the selected flows",
    "Resolve the collaboration recipient (masked)",
    "Resolve the collaboration recipient (masked, shard-local)",
  ];
  for (const stage of stages) {
    const yaml = step(stage);
    for (const role of ["COLLAB", "PARENT"]) {
      for (const prefix of ["MAESTRO_ANDROID", "MAESTRO", "E2E_STAGING"]) {
        const form = expected(stage, role, prefix);
        for (const field of ["EMAIL", "PASSWORD"]) {
          const key = `${prefix}_${role}_${field}`;
          assert.ok(
            yaml.includes(form(key, field)),
            `${stage} must pass ${key} without coalescing halves of different credential pairs`,
          );
          assert.equal(yaml.split(`\n          ${key}: `).length, 2, `${stage} passes ${key} exactly once`);
        }
      }
    }
  }
});

test("the ios suite does not inherit the android-only collaboration requirement", () => {
  const required = manifestRequired("ios");
  assert.ok(!required.includes("MAESTRO_COLLAB_EMAIL"), "ios release-critical excludes the collaboration flow");
  assert.ok(!required.includes("MAESTRO_COLLAB_INVITE_TOKEN"));
});

test("no lane keys its invitation lease on a flow FILENAME", () => {
  assert.ok(
    !/\*" push-deeplink-open\.yaml "\*/.test(WORKFLOW),
    "leasing is derived from the flow YAML's variables, never from one filename",
  );
  const leaseOnly = [...WORKFLOW.matchAll(/renew \\\n(?:.*\\\n)*?\s+--only ([^\n]+)/g)].map((m) => m[1].trim());
  assert.ok(leaseOnly.length >= 2, "both device lanes lease invitations");
  for (const only of leaseOnly) {
    assert.equal(only, '"$ONLY" \\', `lease --only must be the flow-derived set, got ${only}`);
  }
  assert.equal(
    (WORKFLOW.match(/--invite-aliases/g) ?? []).length,
    2,
    "android and ios both derive their aliases from e2e-shard-fixtures.mjs",
  );
});

test("the invitation lease happens after the shard's mutable preflight holds its scopes", () => {
  for (const platform of ["android", "ios"]) {
    const preflight = WORKFLOW.indexOf(`Reconverge mutable fixture state (${platform} preflight, blocking)`);
    const lease = WORKFLOW.indexOf(
      "Lease run-scoped invite tokens (masked, shard-local)",
      preflight - 4000 > 0 ? preflight - 4000 : 0,
    );
    assert.ok(preflight > 0, `${platform} preflight step exists`);
    assert.ok(
      WORKFLOW.indexOf("Lease run-scoped invite tokens (masked, shard-local)", preflight) > preflight,
      `${platform} leases its invitations after the preflight takes the lease scopes (found lease at ${lease})`,
    );
  }
});

test("the device lanes and the converge address the SAME resolved recipient", () => {
  assert.ok(
    !/secrets\.MAESTRO_ANDROID_COLLAB_EMAIL \|\| secrets\.MAESTRO_COLLAB_EMAIL/.test(WORKFLOW),
    "the inline three-source chain is retired — the resolver owns the chain",
  );
  for (const name of ["MAESTRO_COLLAB_EMAIL", "MAESTRO_COLLAB_PASSWORD"]) {
    assert.match(
      WORKFLOW,
      new RegExp(`${name}: \\$\\{\\{ env\\.RESOLVED_${name} \\}\\}`),
      `the Maestro/health step reads the resolved ${name}`,
    );
  }
  for (const name of ["E2E_STAGING_COLLAB_EMAIL", "E2E_STAGING_COLLAB_PASSWORD"]) {
    assert.match(
      WORKFLOW,
      new RegExp(`${name}: \\$\\{\\{ env\\.RESOLVED_MAESTRO_${name.replace("E2E_STAGING_", "")} \\}\\}`),
      `the controller converge/lease addresses the invitation to the resolved ${name}`,
    );
  }

  const resolverStart = WORKFLOW.indexOf("- name: Resolve the collaboration recipient (masked)");
  const resolverEnd = WORKFLOW.indexOf("FULL fixture convergence", resolverStart);
  assert.ok(resolverStart >= 0 && resolverEnd > resolverStart, "the shared resolver step exists");
  const resolver = WORKFLOW.slice(resolverStart, resolverEnd);
  assert.match(resolver, /ANDROID_SELECTED_FLOWS: \$\{\{ needs\.plan\.outputs\.android_selected_flows \}\}/);
  assert.match(resolver, /IOS_SELECTED_FLOWS: \$\{\{ needs\.plan\.outputs\.ios_selected_flows \}\}/);
  assert.match(resolver, /selected_flows="\$ANDROID_SELECTED_FLOWS"/);
  assert.match(resolver, /\[ "\$PLATFORM" = "ios" \] && selected_flows="\$IOS_SELECTED_FLOWS"/);

  const manifestQueries =
    WORKFLOW.match(
      /^[ \t]*[^\n]*node (?:apps\/mobile\/)?scripts\/maestro-fixture-manifest\.mjs[^\n]*/gm,
    ) ?? [];
  assert.ok(manifestQueries.length > 0, "workflow has collaboration fixture manifest queries");
  for (const query of manifestQueries) {
    assert.match(query, /--flows "\$selected_flows"/, `manifest query uses selected flows: ${query.trim()}`);
  }
});

test("the fixture preflight never executes a discovered variable name", () => {
  assert.ok(!/\beval\b/.test(DETECT_SCRIPT), "printenv, not eval: the names come from parsed YAML");
  assert.match(DETECT_SCRIPT, /printenv "\$v"/);
  assert.match(DETECT_SCRIPT, /set -euo pipefail/, "a manifest parse error must not degrade into an empty required list");
});

test("missing same-repo fixtures still fail, and fork PRs still carry no device evidence", () => {
  assert.match(WORKFLOW, /Same-repo runs FAIL on missing fixtures \(never silently skip\)/);
  assert.match(WORKFLOW, /classification: "no-protected-device-evidence"/);
  assert.ok(
    !/continue-on-error: true/.test(
      WORKFLOW.slice(WORKFLOW.indexOf("Fixture preflight"), WORKFLOW.indexOf("required_fixtures=")),
    ),
    "the preflight is blocking",
  );
});

test("the collaboration recipient is proven to authenticate before any device boots", () => {
  const health = readFileSync(path.join(ROOT, "scripts/e2e/staging-fixture-health.mjs"), "utf8");
  assert.match(health, /collaboration recipient/);
  assert.match(health, /isRequired\("MAESTRO_COLLAB_EMAIL"\)/, "scoped to suites that actually read it");
});
