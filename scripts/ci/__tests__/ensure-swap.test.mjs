// scripts/ci/ensure-swap.sh adds swap to a runner that has too little before a
// browser lane starts its dev server. These tests run the real script against
// stubbed `free`, `sudo`, `fallocate`, `dd`, `mkswap` and `swapon`, so nothing
// on the machine running them is changed.
//
// Run: node --test scripts/ci/__tests__/ensure-swap.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../ensure-swap.sh", import.meta.url));

function run(context, { swapMb, want, fallocateFails = false, swaponFails = false }) {
  const root = mkdtempSync(join(tmpdir(), "ensure-swap-test-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, "fakebin");
  mkdirSync(bin);
  const stub = (name, body) => writeFileSync(join(bin, name), `#!/usr/bin/env bash\nset -eu\n${body}\n`, { mode: 0o755 });
  writeFileSync(join(root, "swap-mb"), `${swapMb}\n`);
  // `free -m` in the shape the script parses; the swap total follows the state file.
  stub("free", `swap=$(< "$STATE/swap-mb")
echo "               total        used        free      shared  buff/cache   available"
echo "Mem:            7931        1014        2523          50        4756        6917"
echo "Swap:           $swap           0        $swap"`);
  stub("sudo", `exec "$@"`);
  stub("fallocate", `echo "fallocate $*" >> "$STATE/calls"
if [ "$FALLOCATE_FAILS" = "1" ]; then exit 1; fi
: > "$3"`);
  stub("dd", `echo "dd $*" >> "$STATE/calls"
for arg in "$@"; do case "$arg" in of=*) : > "\${arg#of=}" ;; esac; done`);
  stub("mkswap", `echo "mkswap $*" >> "$STATE/calls"`);
  stub("swapon", `echo "swapon $*" >> "$STATE/calls"
if [ "$SWAPON_FAILS" = "1" ]; then echo "swapon: $1: swapon failed: Operation not permitted" >&2; exit 1; fi
echo "$(( $(< "$STATE/swap-mb") + ADD_MB ))" > "$STATE/swap-mb"`);
  const swapFile = join(root, "swapfile");
  const add = Math.max(0, Number(want) - Number(swapMb));
  const res = spawnSync("bash", [script, ...(want === undefined ? [] : [String(want)])], {
    encoding: "utf8",
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      STATE: root,
      ENSURE_SWAP_FILE: swapFile,
      FALLOCATE_FAILS: fallocateFails ? "1" : "0",
      SWAPON_FAILS: swaponFails ? "1" : "0",
      ADD_MB: String(Number.isFinite(add) ? add : 0),
    },
  });
  const calls = existsSync(join(root, "calls")) ? readFileSync(join(root, "calls"), "utf8").trim().split("\n") : [];
  return { res, calls, swapFile, root };
}

test("a runner that already has enough swap is left alone", (t) => {
  const { res, calls } = run(t, { swapMb: 3071, want: 3000 });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /swap: 3071 MiB present, 3000 MiB wanted; nothing to add/);
  assert.match(res.stdout, /memory before:/);
  assert.deepEqual(calls, []);
});

test("a runner with no swap gets the whole amount, and the log shows before and after", (t) => {
  const { res, calls, swapFile } = run(t, { swapMb: 0, want: 6144 });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /adding 6144 MiB/);
  assert.deepEqual(calls, [`fallocate -l 6144M ${swapFile}`, `mkswap ${swapFile}`, `swapon ${swapFile}`]);
  assert.match(res.stdout, /memory after:[\s\S]*Swap:\s+6144/);
  assert.equal(existsSync(swapFile), true);
});

test("a runner with some swap gets only the difference", (t) => {
  const { res, calls, swapFile } = run(t, { swapMb: 3071, want: 6144 });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(calls[0], `fallocate -l 3073M ${swapFile}`);
  assert.match(res.stdout, /memory after:[\s\S]*Swap:\s+6144/);
});

test("when fallocate is refused the file is written with dd instead", (t) => {
  const { res, calls, swapFile } = run(t, { swapMb: 0, want: 2048, fallocateFails: true });
  assert.equal(res.status, 0, res.stderr);
  assert.equal(calls[0], `fallocate -l 2048M ${swapFile}`);
  assert.equal(calls[1], `dd if=/dev/zero of=${swapFile} bs=1M count=2048 status=none`);
  assert.equal(calls.at(-1), `swapon ${swapFile}`);
});

test("a runner that refuses swap gets a warning, not a failed job, and no file is left behind", (t) => {
  const { res, swapFile } = run(t, { swapMb: 0, want: 6144, swaponFails: true });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /::warning::ensure-swap: could not add 6144 MiB of swap/);
  assert.doesNotMatch(res.stdout, /memory after:/);
  assert.equal(existsSync(swapFile), false);
});

test("a missing or non-numeric amount is a usage error", (t) => {
  for (const want of [undefined, "lots", "6g"]) {
    const { res, calls } = run(t, { swapMb: 0, want });
    assert.equal(res.status, 2);
    assert.match(res.stderr, /usage: ensure-swap\.sh <minimum-total-swap-MiB>/);
    assert.deepEqual(calls, []);
  }
});
