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

// ── AIVO-DR-0021-C §06 extension (handoff §09.3): the typed-failure taxonomy
// added by the closure — complete on both platforms, each new kind with an
// icon and a catalog copy pair under mobile.recovery.
const EXPECTED = [
  "wrong-role", "wrong-account", "not-found", "revoked", "expired", "unsupported", "offline",
  "store-unavailable", "purchase-pending", "reconciliation-delayed", "restore-empty",
  "app-too-old", "offline-write", "cross-device-conflict", "verify-delay",
  // added by AIVO-DR-0021-C §06
  "forbidden", "consumed", "processing", "conflict", "rate-limited",
  "upstream-unavailable", "server-error", "invalid-response", "session-expired",
  "fixture-unavailable",
];

// Kinds whose copy predates the closure and lives in per-surface namespaces
// (billing, link-recovery, …) rather than mobile.recovery — the i18n fragment
// deliberately added no duplicate leaves for them (handoff §06 merge rule).
const PREEXISTING_COPY_NAMESPACES = new Set([
  "unsupported", "wrong-role", "wrong-account", "purchase-pending",
  "store-unavailable", "reconciliation-delayed", "restore-empty",
  "app-too-old", "offline-write", "cross-device-conflict", "verify-delay",
]);

test("mobile and web recovery unions are identical and complete (§06)", () => {
  assert.deepEqual(mobileKinds, webKinds, "one taxonomy, both platforms — same order too");
  for (const k of EXPECTED) assert.ok(mobileKinds.includes(k), `missing recovery kind ${k}`);
});

test("every §06 kind has an icon and a mobile.recovery copy pair", () => {
  const en = JSON.parse(
    fs.readFileSync(path.resolve(HERE, "../../../../apps/web/messages/en.json"), "utf8"),
  );
  const camel = (k: string) => k.replace(/-([a-z])/g, (_: string, c: string) => c.toUpperCase());
  const iconBlock = /const ICON_FOR: Record<RecoveryKind, string> = \{([\s\S]*?)\};/.exec(MOBILE);
  assert.ok(iconBlock);
  for (const k of EXPECTED) {
    const keyRe = new RegExp(`(?:"${k}"|\\b${k.replace(/-/g, "\\-")})\\s*:`);
    assert.match(iconBlock![1], keyRe, `ICON_FOR missing ${k}`);
    if (PREEXISTING_COPY_NAMESPACES.has(k)) continue;
    assert.ok(en.mobile.recovery[`${camel(k)}Title`], `missing mobile.recovery.${camel(k)}Title`);
    assert.ok(en.mobile.recovery[`${camel(k)}Body`], `missing mobile.recovery.${camel(k)}Body`);
  }
});

test("role/live-region taxonomy: status kinds announce politely, authz losses assertively (§03.2)", () => {
  // Mobile
  assert.match(MOBILE, /STATUS_KINDS = new Set<RecoveryKind>\(\["processing", "offline", "rate-limited", "fixture-unavailable"\]\)/);
  assert.match(MOBILE, /ASSERTIVE_KINDS = new Set<RecoveryKind>\(\["forbidden", "revoked", "session-expired"\]\)/);
  assert.match(MOBILE, /accessibilityRole=\{role\}/);
  assert.match(MOBILE, /accessibilityLiveRegion=\{live\}/);
  // Web sibling
  assert.match(WEB, /STATUS_KINDS = new Set<RecoveryKind>\(\["processing", "offline", "rate-limited", "fixture-unavailable"\]\)/);
  assert.match(WEB, /ASSERTIVE_KINDS = new Set<RecoveryKind>\(\["forbidden", "revoked", "session-expired"\]\)/);
  assert.match(WEB, /role=\{STATUS_KINDS\.has\(kind\) \? "status" : "alert"\}/);
});

test("fixture-unavailable is compiled out of production builds (§03.4)", () => {
  assert.match(MOBILE, /kind === "fixture-unavailable" && process\.env\.EXPO_PUBLIC_ENV === "production"/);
  assert.match(WEB, /kind === "fixture-unavailable" && process\.env\.NODE_ENV === "production"/);
});

test("supportRef renders selectable on both platforms (§03.3)", () => {
  assert.match(MOBILE, /supportRef \?/);
  assert.match(MOBILE, /testID="recovery-support-ref"/);
  assert.match(WEB, /supportRef \?/);
  assert.match(WEB, /data-testid="recovery-support-ref"/);
});
