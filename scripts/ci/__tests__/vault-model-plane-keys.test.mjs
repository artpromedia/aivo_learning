// ops/vault/vault-model-plane-keys.sh against a fake `kubectl exec … vault`
// (P10). The script must follow the versioned signing policy
// (ml/approvals/signing-policy.json): it never mints a retired or
// verify-only training-receipt version (the old `ensure` minted
// AIVO_TRAINING_RECEIPT_KEY_V1 into an empty KV path — a version retired
// since 2026-09-18), never re-mints the policy-active version (V4 was minted
// by its custodian outside Vault; a second value would fork its signatures),
// rotates only after the policy was bumped, and never prints or passes a
// value through a process argument list.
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

function policyWith(overrides = {}) {
  const policy = JSON.parse(readFileSync(COMMITTED_POLICY, "utf8"));
  Object.assign(policy.keyrings["training-receipt"], overrides);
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

test("ensure on an empty KV path mints the evaluation keys but NO training-receipt version (V1 is retired)", (t) => {
  const h = harness(t);
  const r = h.run(["ensure"]);
  assert.equal(r.status, 2, r.output);
  const fields = h.state();
  assert.deepEqual(
    receiptVersions(fields),
    [],
    "a training-receipt key was minted",
  );
  assert.ok(
    fields.AIVO_EVALUATION_SUITE_KEY_V1 &&
      fields.AIVO_EVALUATION_FINGERPRINT_KEY_V1,
  );
  assert.match(
    r.stderr,
    /AIVO_TRAINING_RECEIPT_KEY_V4 \(the signing policy's ACTIVE/,
  );
  assert.match(r.stderr, /import-receipt/);
  assertNoValueLeaked(h, r);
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
    fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
  });
  const r = h.run(["ensure"]);
  assert.equal(r.status, 0, r.output);
  assert.match(
    r.stdout,
    /exists: AIVO_TRAINING_RECEIPT_KEY_V4 \(policy-active\)/,
  );
  assert.equal(h.state().AIVO_TRAINING_RECEIPT_KEY_V4, "k".repeat(128));
  assertNoValueLeaked(h, r);
});

test("rotate-receipt is policy-first: refused while the policy still names the stored version active", (t) => {
  const h = harness(t, {
    fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
  });
  const r = h.run(["rotate-receipt"]);
  assert.equal(r.status, 1, r.output);
  assert.match(r.stderr, /policy-first rotation/);
  assert.deepEqual(receiptVersions(h.state()), [4]);
});

test("rotate-receipt mints exactly the newly active version after a policy bump", (t) => {
  const h = harness(t, {
    fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
    policy: policyWith({
      activeVersion: 5,
      verifyOnlyVersions: [4, 3, 2],
      retiredVersions: [1],
    }),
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
  const skip = harness(t, {
    fields: { AIVO_TRAINING_RECEIPT_KEY_V4: "k".repeat(128) },
    policy: policyWith({
      activeVersion: 6,
      verifyOnlyVersions: [4, 3, 2],
      retiredVersions: [1],
    }),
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
    /inconsistent: active V1 is also verify-only\/retired/,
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
