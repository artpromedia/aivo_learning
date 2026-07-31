import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * RecoveryKind union parity (design board 1j): the mobile RecoveryCard and
 * the web RecoveryState are siblings with ONE taxonomy. This test parses both
 * sources and asserts the two unions stay member-for-member identical, so a
 * kind added on one platform without the other fails the build.
 */
const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOBILE = fs.readFileSync(path.resolve(HERE, "../components/RecoveryCard.tsx"), "utf8");
const WEB = fs.readFileSync(
  path.resolve(HERE, "../../../../apps/web/src/components/states/RecoveryState.tsx"),
  "utf8",
);

function unionMembers(src: string, file: string): string[] {
  const m = /export type RecoveryKind =([\s\S]*?);/.exec(src);
  assert.ok(m, `no RecoveryKind union found in ${file}`);
  const members = [...m![1].matchAll(/"([a-z-]+)"/g)].map((x) => x[1]);
  assert.ok(members.length > 0, `empty RecoveryKind union in ${file}`);
  return members;
}

const mobileKinds = unionMembers(MOBILE, "RecoveryCard.tsx");
const webKinds = unionMembers(WEB, "RecoveryState.tsx");

test("mobile and web RecoveryKind unions are identical (order-insensitive)", () => {
  assert.deepEqual([...mobileKinds].sort(), [...webKinds].sort());
});

test("the union has no duplicate members on either platform", () => {
  assert.equal(new Set(mobileKinds).size, mobileKinds.length);
  assert.equal(new Set(webKinds).size, webKinds.length);
});

test("the 8 wave-2 billing/recovery kinds exist on both platforms", () => {
  const expected = [
    "store-unavailable",
    "purchase-pending",
    "reconciliation-delayed",
    "restore-empty",
    "app-too-old",
    "offline-write",
    "cross-device-conflict",
    "verify-delay",
  ];
  for (const kind of expected) {
    assert.ok(mobileKinds.includes(kind), `mobile union missing ${kind}`);
    assert.ok(webKinds.includes(kind), `web union missing ${kind}`);
  }
});

test("every mobile kind has an icon (exhaustive ICON_FOR record)", () => {
  const iconBlock = /const ICON_FOR: Record<RecoveryKind, string> = \{([\s\S]*?)\};/.exec(MOBILE);
  assert.ok(iconBlock, "ICON_FOR record not found");
  for (const kind of mobileKinds) {
    const keyRe = new RegExp(`(?:"${kind}"|\\b${kind.replace(/-/g, "\\-")})\\s*:`);
    assert.match(iconBlock![1], keyRe, `ICON_FOR missing entry for ${kind}`);
  }
});

test("the billing recovery surfaces are wired in Billing.tsx with actions", () => {
  const billing = fs.readFileSync(path.resolve(HERE, "../screens/Billing.tsx"), "utf8");
  for (const kind of ["store-unavailable", "purchase-pending", "reconciliation-delayed", "restore-empty", "verify-delay"]) {
    assert.ok(billing.includes(`"${kind}"`), `Billing.tsx must render the ${kind} recovery state`);
  }
  // Every card carries at least one action; server-tracked ones re-check with
  // a 2s debounce and auto-refresh on foreground.
  assert.match(billing, /actions=\{\[/);
  assert.match(billing, /lastCheckRef\.current < 2000/);
  assert.match(billing, /AppState\.addEventListener\("change"/);
});
