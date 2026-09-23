// ops/vault/vault-model-plane-keys.sh against a fake `kubectl exec … vault`
// (P10). The script must follow the versioned signing policy
// (ml/approvals/signing-policy.json): it never mints a retired or
// verify-only training-receipt version (the old `ensure` minted
// AIVO_TRAINING_RECEIPT_KEY_V1 into an empty KV path — a version retired
// since 2026-09-18), never mints a policy version whose history does not
// record Vault as its origin (`"mintedIn": "vault"`): training-receipt V4 was
// minted by its custodian outside Vault on 2026-09-20 and evaluation-suite V1
// has signed the registered edu-eval suites since 2026-08-29, so a second
// value under either would fork its signatures — both are IMPORTED. It
// rotates only after a reviewed policy bump that designates Vault, and never
// prints or passes a value through a process argument list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT = fileURLToPath(
  new URL("../../../ops/vault/vault-model-plane-keys.sh", import.meta.url),
);
const COMMITTED_POLICY = fileURLToPath(
  new URL("../../../ml/approvals/signing-policy.json", import.meta.url),
);

// A stateful stand-in for `kubectl exec -i -n NS POD -- env … vault <args>`.
// It records every argv it sees so the test can prove no value travelled
// through a process argument list.
const FAKE_KUBECTL = `#!/usr/bin/env node
const fs = require("node:fs");
const state = JSON.parse(fs.readFileSync(process.env.FAKE_VAULT_STATE, "utf8"));
const argv = process.argv.slice(2);
fs.appendFileSync(process.env.FAKE_VAULT_ARGV_LOG, JSON.stringify(argv) + "\\n");
const sep = argv.indexOf("--");
const at = argv.indexOf("vault", sep + 1);
if (sep < 0 || at < 0) { process.stderr.write("fake kubectl: not an exec of vault"); process.exit(3); }
const args = argv.slice(at + 1);
const save = () => fs.writeFileSync(process.env.FAKE_VAULT_STATE, JSON.stringify(state));
if (args[0] === "status") { process.stdout.write(JSON.stringify({ sealed: false })); process.exit(0); }
if (args[0] === "kv" && args[1] === "get") {
  const field = args.find((a) => a.startsWith("-field="));
  if (field) { process.stdout.write(state.fields[field.slice(7)] ?? ""); process.exit(0); }
  process.stdout.write(JSON.stringify({ data: { data: state.fields } })); process.exit(0);
}
if (args[0] === "kv" && args[1] === "patch") {
  const [name, value] = args[3].split(/=(.*)/s);
  const stdin = value === "-" ? fs.readFileSync(0, "utf8") : value;
  state.fields[name] = stdin;
  save();
  process.exit(0);
}
process.stderr.write("fake vault: unsupported " + JSON.stringify(args));
process.exit(3);
`;

function policyWith(overrides = {}, ring = "training-receipt") {
  const policy = JSON.parse(readFileSync(COMMITTED_POLICY, "utf8"));
  Object.assign(policy.keyrings[ring], overrides);
  return policy;
}

/** A reviewed policy bump of the training-receipt ring to V5. `mintedIn`
 * is the new history entry's recorded origin (undefined = not recorded). */
function bumpedToV5(mintedIn) {
  const policy = JSON.parse(readFileSync(COMMITTED_POLICY, "utf8"));
  const ring = policy.keyrings["training-receipt"];
  ring.activeVersion = 5;
  ring.verifyOnlyVersions = [4, 3, 2];
  ring.retiredVersions = [1];
  ring.history = ring.history.map((h) =>
    h.version === 4 ? { ...h, verifyOnlySince: "2026-10-01" } : h,
  );
  ring.history.push({
    version: 5,
    activeFrom: "2026-10-01",
    ...(mintedIn === undefined ? {} : { mintedIn }),
  });
  return policy;
}

function harness(context, { fields = {}, policy = policyWith() } = {}) {
  const root = mkdtempSync(join(tmpdir(), "vault-keys-test-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, "bin");
  mkdirSync(bin);
  writeFileSync(join(bin, "kubectl"), FAKE_KUBECTL, { mode: 0o755 });
  writeFileSync(
    join(root, "init.json"),
    JSON.stringify({ root_token: "fake-root-token-not-a-secret" }),
  );
  writeFileSync(join(root, "state.json"), JSON.stringify({ fields }));
  writeFileSync(join(root, "argv.log"), "");
  const policyPath = join(root, "signing-policy.json");
  if (policy !== null) writeFileSync(policyPath, JSON.stringify(policy));
  const run = (args, input = "") => {
    const result = spawnSync("bash", [SCRIPT, ...args], {
      encoding: "utf8",
      input,
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        HOME: root,
        AIVO_VAULT_INIT_FILE: join(root, "init.json"),
        AIVO_SIGNING_POLICY: policyPath,
        FAKE_VAULT_STATE: join(root, "state.json"),
        FAKE_VAULT_ARGV_LOG: join(root, "argv.log"),
      },
    });
    return { ...result, output: result.stdout + result.stderr };
  };
  const state = () =>
    JSON.parse(readFileSync(join(root, "state.json"), "utf8")).fields;
  const argvLog = () => readFileSync(join(root, "argv.log"), "utf8");
  return { run, state, argvLog };
}

const receiptVersions = (fields) =>
  Object.keys(fields)
    .map((k) => /^AIVO_TRAINING_RECEIPT_KEY_V(\d+)$/.exec(k))
    .filter(Boolean)
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b);

function assertNoValueLeaked(h, result) {
  for (const value of Object.values(h.state())) {
    assert.ok(
      !result.output.includes(value),
      "a key value reached stdout/stderr",
    );
    assert.ok(
      !h.argvLog().includes(value),
      "a key value reached a process argument list",
    );
  }
}

test("ensure on an empty KV path mints only the policy-uncovered fingerprint key: NO training-receipt version (V1 is retired) and NO evaluation-suite V1 (already active, signs registry suites)", (t) => {
  const h = harness(t);
  const r = h.run(["ensure"]);
  assert.equal(r.status, 2, r.output);
  const fields = h.state();
  assert.deepEqual(
    receiptVersions(fields),
    [],
    "a training-receipt key was minted",
  );
  assert.equal(
    fields.AIVO_EVALUATION_SUITE_KEY_V1,
    undefined,
    "evaluation-suite V1 was minted in Vault — a second value under V1 forks every signed suite record (edu-eval/1.0.1, 1.0.2)",
  );
  assert.ok(fields.AIVO_EVALUATION_FINGERPRINT_KEY_V1);
  assert.match(
    r.stderr,
    /AIVO_TRAINING_RECEIPT_KEY_V4 \(the signing policy's ACTIVE training-receipt/,
  );
  assert.match(
    r.stderr,
    /AIVO_EVALUATION_SUITE_KEY_V1 \(the signing policy's ACTIVE evaluation-suite/,
  );
  assert.match(r.stderr, /import-key training-receipt/);
  assert.match(r.stderr, /import-key evaluation-suite/);
  assertNoValueLeaked(h, r);
});

test("ensure reports the policy-active evaluation-suite key present and never rewrites it", (t) => {
  const h = harness(t, {
    fields: {
      AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128),
      AIVO_EVALUATION_SUITE_KEY_V1: "e".repeat(64),
    },
  });
  const r = h.run(["ensure"]);
  assert.equal(r.status, 0, r.output);
  assert.match(
    r.stdout,
    /exists: AIVO_EVALUATION_SUITE_KEY_V1 \(policy-active evaluation-suite\)/,
  );
  assert.equal(h.state().AIVO_EVALUATION_SUITE_KEY_V1, "e".repeat(64));
  assert.ok(h.state().AIVO_EVALUATION_FINGERPRINT_KEY_V1);
  assertNoValueLeaked(h, r);
});

test("ensure refuses to mint the fingerprint key once the policy covers it (it must then be imported policy-first)", (t) => {
  const policy = policyWith();
  policy.notCovered = policy.notCovered.filter(
    (n) => !n.startsWith("AIVO_EVALUATION_FINGERPRINT_KEY_V"),
  );
  const h = harness(t, {
    fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
    policy,
  });
  const r = h.run(["ensure"]);
  assert.equal(r.status, 1, r.output);
  assert.match(r.stderr, /AIVO_EVALUATION_FINGERPRINT_KEY_V1 is no longer notCovered/);
  assert.equal(h.state().AIVO_EVALUATION_FINGERPRINT_KEY_V1, undefined);
});

test("ensure with only historical versions stored still refuses to mint any receipt version", (t) => {
  const h = harness(t, {
    fields: {
      AIVO_TRAINING_RECEIPT_KEY_V1: "h".repeat(64),
      AIVO_TRAINING_RECEIPT_KEY_V2: "i".repeat(64),
      AIVO_TRAINING_RECEIPT_KEY_V3: "j".repeat(64),
    },
  });
  const r = h.run(["ensure"]);
  assert.equal(r.status, 2, r.output);
  assert.deepEqual(receiptVersions(h.state()), [1, 2, 3]);
});

test("ensure reports the policy-active key present and writes nothing for it", (t) => {
  const h = harness(t, {
    fields: {
      AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128),
      AIVO_EVALUATION_SUITE_KEY_V1: "e".repeat(64),
    },
  });
  const r = h.run(["ensure"]);
  assert.equal(r.status, 0, r.output);
  assert.match(
    r.stdout,
    /exists: AIVO_TRAINING_RECEIPT_KEY_V4 \(policy-active training-receipt\)/,
  );
  assert.equal(h.state().AIVO_TRAINING_RECEIPT_KEY_V4, "k".repeat(128));
  assertNoValueLeaked(h, r);
});

test("rotate-receipt is policy-first: refused while the policy still names the stored version active", (t) => {
  // Even where the policy records Vault as the active version's origin, a
  // stored active version is never minted again: rotation needs a bump.
  const policy = policyWith();
  for (const entry of policy.keyrings["training-receipt"].history) {
    if (entry.version === 4) entry.mintedIn = "vault";
  }
  const h = harness(t, {
    fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
    policy,
  });
  const r = h.run(["rotate-receipt"]);
  assert.equal(r.status, 1, r.output);
  assert.match(r.stderr, /policy-first rotation/);
  assert.deepEqual(receiptVersions(h.state()), [4]);
});

for (const stored of [[3], [1, 2, 3]]) {
  test(`rotate-receipt never mints the ALREADY-ACTIVE V4 (minted outside Vault on 2026-09-20) over stored V${stored.join(",V")}`, (t) => {
    const fields = Object.fromEntries(
      stored.map((v) => [`AIVO_TRAINING_RECEIPT_KEY_V${v}`, String(v).repeat(64)]),
    );
    const h = harness(t, { fields });
    const before = h.state();
    const r = h.run(["rotate-receipt"]);
    assert.equal(r.status, 1, r.output);
    assert.match(
      r.stderr,
      /does not designate Vault as the origin of AIVO_TRAINING_RECEIPT_KEY_V4/,
    );
    assert.match(r.stderr, /import-key training-receipt/);
    assert.deepEqual(h.state(), before, "rotate-receipt wrote a second value under V4");
    assert.doesNotMatch(r.output, /wrote:/);
  });
}

test("rotate-receipt refuses a policy bump that does not record Vault as the new version's origin", (t) => {
  for (const mintedIn of [undefined, "operator-host", "Vault"]) {
    const h = harness(t, {
      fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
      policy: bumpedToV5(mintedIn),
    });
    const r = h.run(["rotate-receipt"]);
    assert.equal(r.status, 1, `${mintedIn}: ${r.output}`);
    assert.match(r.stderr, /does not designate Vault as the origin/);
    assert.deepEqual(receiptVersions(h.state()), [4]);
  }
});

test("rotate-key evaluation-suite never mints over the policy-active suite key", (t) => {
  const h = harness(t, { fields: {} });
  const r = h.run(["rotate-key", "evaluation-suite"]);
  assert.equal(r.status, 1, r.output);
  assert.match(r.stderr, /import-key evaluation-suite/);
  assert.deepEqual(h.state(), {});
});

test("rotate-receipt mints exactly the newly active version after a policy bump that designates Vault", (t) => {
  const h = harness(t, {
    fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
    policy: bumpedToV5("vault"),
  });
  const r = h.run(["rotate-receipt"]);
  assert.equal(r.status, 0, r.output);
  const fields = h.state();
  assert.deepEqual(receiptVersions(fields), [4, 5]);
  assert.equal(
    fields.AIVO_TRAINING_RECEIPT_KEY_V4,
    "k".repeat(128),
    "the old version was overwritten",
  );
  assert.match(fields.AIVO_TRAINING_RECEIPT_KEY_V5, /^[0-9a-f]{64}$/);
  assert.match(
    r.stdout,
    /V4 stays for verifying historical signatures \(policy: verify-only\)/,
  );
  assertNoValueLeaked(h, r);
});

test("rotate-receipt refuses a policy that skips versions or activates a retired one", (t) => {
  const skipPolicy = bumpedToV5("vault");
  skipPolicy.keyrings["training-receipt"].activeVersion = 6;
  skipPolicy.keyrings["training-receipt"].history.push({
    version: 6,
    activeFrom: "2026-10-02",
    mintedIn: "vault",
  });
  const skip = harness(t, {
    fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
    policy: skipPolicy,
  });
  const r1 = skip.run(["rotate-receipt"]);
  assert.equal(r1.status, 1, r1.output);
  assert.match(r1.stderr, /skips versions/);
  assert.deepEqual(receiptVersions(skip.state()), [4]);

  const retired = harness(t, {
    fields: {},
    policy: policyWith({
      activeVersion: 1,
      verifyOnlyVersions: [3, 2],
      retiredVersions: [1],
    }),
  });
  const r2 = retired.run(["ensure"]);
  assert.equal(r2.status, 1, r2.output);
  assert.match(
    r2.stderr,
    /inconsistent: training-receipt active V1 is also verify-only\/retired/,
  );
  assert.deepEqual(
    retired.state(),
    {},
    "an inconsistent policy still wrote fields",
  );
});

test("an unreadable signing policy refuses before any write", (t) => {
  const h = harness(t, { policy: null });
  for (const cmd of ["ensure", "rotate-receipt", "import-receipt"]) {
    const r = h.run([cmd], "x".repeat(80) + "\n");
    assert.equal(r.status, 1, `${cmd}: ${r.output}`);
    assert.match(r.stderr, /signing policy not readable/);
  }
  assert.deepEqual(h.state(), {});
});

test("import-receipt stores the custodian's value under the policy-active version only, via stdin", (t) => {
  const h = harness(t);
  const value = "a1b2c3d4".repeat(16);
  const r = h.run(["import-receipt"], `${value}\n`);
  assert.equal(r.status, 0, r.output);
  assert.deepEqual(receiptVersions(h.state()), [4]);
  assert.equal(h.state().AIVO_TRAINING_RECEIPT_KEY_V4, value);
  assertNoValueLeaked(h, r);

  const again = h.run(["import-receipt"], `${"f".repeat(80)}\n`);
  assert.equal(again.status, 1, again.output);
  assert.match(again.stderr, /already exists — never overwritten/);
  assert.equal(h.state().AIVO_TRAINING_RECEIPT_KEY_V4, value);
});

test("import-key evaluation-suite stores the custodian's suite key under the policy-active version only, via stdin", (t) => {
  const h = harness(t);
  const value = "9f8e7d6c".repeat(8);
  const r = h.run(["import-key", "evaluation-suite"], `${value}\n`);
  assert.equal(r.status, 0, r.output);
  assert.deepEqual(Object.keys(h.state()), ["AIVO_EVALUATION_SUITE_KEY_V1"]);
  assert.equal(h.state().AIVO_EVALUATION_SUITE_KEY_V1, value);
  assertNoValueLeaked(h, r);
  const again = h.run(["import-key", "evaluation-suite"], `${"f".repeat(80)}\n`);
  assert.equal(again.status, 1, again.output);
  assert.equal(h.state().AIVO_EVALUATION_SUITE_KEY_V1, value);
});

test("import-key and rotate-key refuse a keyring this helper does not hold", (t) => {
  const h = harness(t);
  for (const args of [
    ["import-key", "serving-receipt"],
    ["rotate-key", "service-assertion"],
    ["import-key"],
  ]) {
    const r = h.run(args, `${"a".repeat(80)}\n`);
    assert.equal(r.status, 1, `${args.join(" ")}: ${r.output}`);
  }
  assert.deepEqual(h.state(), {});
});

test("import-receipt refuses short and test-pattern values", (t) => {
  const h = harness(t);
  const short = h.run(["import-receipt"], "abc\n");
  assert.equal(short.status, 1, short.output);
  assert.match(short.stderr, /shorter than the policy minimum/);
  const synthetic = h.run(["import-receipt"], `test-${"z".repeat(60)}\n`);
  assert.equal(synthetic.status, 1, synthetic.output);
  assert.match(synthetic.stderr, /test-key pattern/);
  const notSecret = h.run(
    ["import-receipt"],
    `${"q".repeat(40)}-not-a-secret\n`,
  );
  assert.equal(notSecret.status, 1, notSecret.output);
  assert.deepEqual(h.state(), {});
});

test("status names versions and their policy role, never values", (t) => {
  const h = harness(t, {
    fields: {
      AIVO_TRAINING_RECEIPT_KEY_V1: "r".repeat(64),
      AIVO_TRAINING_RECEIPT_KEY_V3: "s".repeat(64),
      AIVO_TRAINING_RECEIPT_KEY_V4: "t".repeat(64),
    },
  });
  const r = h.run(["status"]);
  assert.equal(r.status, 0, r.output);
  assert.match(r.stdout, /AIVO_TRAINING_RECEIPT_KEY_V4: present \(active\)/);
  assert.match(
    r.stdout,
    /AIVO_TRAINING_RECEIPT_KEY_V3: present \(verify-only;/,
  );
  assert.match(r.stdout, /AIVO_TRAINING_RECEIPT_KEY_V1: present \(retired;/);
  assertNoValueLeaked(h, r);
});

test("the script refuses to run under shell tracing", (t) => {
  const h = harness(t);
  const result = spawnSync("bash", ["-x", SCRIPT, "status"], {
    encoding: "utf8",
  });
  assert.equal(result.status, 4);
  assert.deepEqual(h.state(), {});
});
