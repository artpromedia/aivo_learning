/**
 * Clerk observability metric-contract tests (design contract spec/12).
 *
 * DB-free: exercises the module-level counters in
 * src/lib/clerk-observability.ts against the @aivo/observability registry's
 * Prometheus-text export. The counters are module-level and shared for the
 * process, so every assertion here is order-independent (presence, `\d+`
 * counts, and vocabulary subsets — never exact global totals) instead of
 * relying on a reset hook.
 *
 * Contract under test:
 *  - the four documented series exist with exactly the documented names and
 *    label keys: clerk_exchange_success_total{resolution},
 *    clerk_exchange_failure_total{reason},
 *    clerk_identity_collision_total{kind},
 *    auth_provider_usage_total{provider};
 *  - hostile webhook types collapse to the bounded label "other" — a hostile
 *    payload cannot mint unbounded label values;
 *  - every recorded label value stays inside the typed enum vocabulary.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { exportMetrics } from "@aivo/observability";
import {
  recordExchangeSuccess,
  recordExchangeFailure,
  recordIdentityCollision,
  recordLegacyAuthUsage,
  recordWebhookReceived,
  type ExchangeResolution,
  type ExchangeFailureReason,
} from "../src/lib/clerk-observability.js";

const AIVO_USER_ID = "00000000-0000-4000-8000-000000000001";

/** All members of the typed enums (compile-checked against the union types). */
const RESOLUTIONS: readonly ExchangeResolution[] = [
  "linked",
  "ledger",
  "invitation",
  "email",
  "phone",
  "bootstrap",
];
const FAILURE_REASONS: readonly ExchangeFailureReason[] = [
  "token_invalid",
  "token_expired",
  "token_expiring",
  "issuer_mismatch",
  "authorized_party_mismatch",
  "wrong_token_type",
  "clerk_unconfigured",
  "identity_review",
  "account_deactivated",
  "tenant_suspended",
  "tenant_legacy_only",
  "signup_disabled",
  "rate_limited",
  "clerk_api_error",
  "internal_error",
];
const COLLISION_KINDS = ["email", "phone", "link", "invitation"] as const;
const PROVIDERS = ["clerk", "legacy"] as const;

/** The bounded Clerk webhook-type shape recordWebhookReceived enforces. */
const KNOWN_WEBHOOK_TYPE = /^(user|session|email|sms|organization)\.[a-z_]+$/;

/** Parse every label set recorded for one metric out of the export text. */
function labelSets(metricsText: string, metric: string): Array<Record<string, string>> {
  const sets: Array<Record<string, string>> = [];
  for (const line of metricsText.split("\n")) {
    if (!line.startsWith(`${metric}{`)) continue;
    const body = line.slice(metric.length + 1, line.indexOf("}"));
    const labels: Record<string, string> = {};
    for (const pair of body.split(",")) {
      const eq = pair.indexOf("=");
      labels[pair.slice(0, eq)] = pair.slice(eq + 1).replace(/^"|"$/g, "");
    }
    sets.push(labels);
  }
  return sets;
}

test("the four documented series exist with exactly the documented names and label keys", () => {
  recordExchangeSuccess({ resolution: "linked", aivoUserId: AIVO_USER_ID, durationMs: 42 });
  recordExchangeFailure("token_expired");
  recordIdentityCollision("phone");
  recordLegacyAuthUsage("admin"); // drives auth_provider_usage_total{provider="legacy"}

  const text = exportMetrics();

  // Series names verbatim (no identity_ prefix — migration contract).
  assert.match(text, /^# TYPE clerk_exchange_success_total counter$/m);
  assert.match(text, /^# TYPE clerk_exchange_failure_total counter$/m);
  assert.match(text, /^# TYPE clerk_identity_collision_total counter$/m);
  assert.match(text, /^# TYPE auth_provider_usage_total counter$/m);

  // The recorded values show up under the documented label keys.
  assert.match(text, /^clerk_exchange_success_total\{resolution="linked"\} \d+$/m);
  assert.match(text, /^clerk_exchange_failure_total\{reason="token_expired"\} \d+$/m);
  assert.match(text, /^clerk_identity_collision_total\{kind="phone"\} \d+$/m);
  // recordExchangeSuccess also drives provider="clerk"; legacy usage drives provider="legacy".
  assert.match(text, /^auth_provider_usage_total\{provider="clerk"\} \d+$/m);
  assert.match(text, /^auth_provider_usage_total\{provider="legacy"\} \d+$/m);

  // EXACTLY the documented label key on every recorded series — no extras.
  const expectedLabelKey: Record<string, string> = {
    clerk_exchange_success_total: "resolution",
    clerk_exchange_failure_total: "reason",
    clerk_identity_collision_total: "kind",
    auth_provider_usage_total: "provider",
  };
  for (const [metric, labelKey] of Object.entries(expectedLabelKey)) {
    const sets = labelSets(text, metric);
    assert.ok(sets.length > 0, `${metric} has at least one recorded series`);
    for (const set of sets) {
      assert.deepEqual(Object.keys(set), [labelKey], `${metric} labels`);
    }
  }
});

test("hostile webhook types collapse to the bounded label 'other'; known types pass through", () => {
  const knownTypes = [
    "user.created",
    "user.deleted",
    "session.ended",
    "email.created",
    "sms.created",
    "organization.membership_created",
  ];
  const hostileTypes = [
    'user.created; DROP TABLE clerk_webhook_events;--',
    "z".repeat(500),
    "user.créated\u{1F4A5}", // unicode: é + 💥
    "USER.CREATED", // case matters — the vocabulary is lowercase
    "", // empty
    "session.ended.extra", // extra dotted segment
    'sms.created"}{injected="1', // Prometheus exposition-format injection
    "user.created\nuser.forged", // newline / line-splitting injection
  ];
  for (const t of knownTypes) recordWebhookReceived(t);
  for (const t of hostileTypes) recordWebhookReceived(t);

  const text = exportMetrics();

  // Known types pass through verbatim.
  for (const t of knownTypes) {
    const esc = t.replace(/\./g, "\\.");
    assert.match(text, new RegExp(`^clerk_webhook_received_total\\{type="${esc}"\\} \\d+$`, "m"));
  }

  // Every hostile input collapsed into the single bounded "other" bucket.
  const other = text.match(/^clerk_webhook_received_total\{type="other"\} (\d+)$/m);
  assert.ok(other, 'clerk_webhook_received_total{type="other"} series exists');
  assert.ok(
    Number(other![1]) >= hostileTypes.length,
    `"other" absorbed all ${hostileTypes.length} hostile types (saw ${other![1]})`,
  );

  // No hostile fragment ever reaches the export text as a minted label —
  // asserted on the RAW text so a parser-evading injection can't hide.
  assert.ok(!text.includes("DROP TABLE"), "SQL-looking type never minted");
  assert.ok(!text.includes("z".repeat(10)), "500-char type never minted");
  assert.ok(!text.includes("créated"), "unicode type never minted");
  assert.ok(!text.includes("\u{1F4A5}"), "emoji never minted");
  assert.ok(!text.includes("USER.CREATED"), "uppercase type never minted");
  assert.ok(!text.includes("session.ended.extra"), "extra-segment type never minted");
  assert.ok(!text.includes('injected='), "format injection never minted");
  assert.ok(!text.includes("user.forged"), "newline-smuggled type never minted");
});

test("recorded label values are a subset of the typed enum vocabulary, even after hostile input", () => {
  // Exercise the full vocabulary so the subset check sees every member...
  for (const resolution of RESOLUTIONS) {
    recordExchangeSuccess({ resolution, aivoUserId: AIVO_USER_ID, durationMs: 7 });
  }
  for (const reason of FAILURE_REASONS) recordExchangeFailure(reason);
  for (const kind of COLLISION_KINDS) recordIdentityCollision(kind);
  // ...and some more hostile webhook types on top of the previous test's.
  recordWebhookReceived("user.created'; DELETE FROM users; --");
  recordWebhookReceived("organization.حذف"); // arabic script

  const text = exportMetrics();

  const subset = (metric: string, labelKey: string, vocabulary: readonly string[]) => {
    const seen = labelSets(text, metric).map((s) => s[labelKey]);
    assert.ok(seen.length > 0, `${metric} recorded at least one series`);
    for (const value of seen) {
      assert.ok(
        vocabulary.includes(value),
        `${metric}{${labelKey}="${value}"} is outside the typed vocabulary`,
      );
    }
  };

  subset("clerk_exchange_success_total", "resolution", RESOLUTIONS);
  subset("clerk_exchange_failure_total", "reason", FAILURE_REASONS);
  subset("clerk_identity_collision_total", "kind", COLLISION_KINDS);
  subset("auth_provider_usage_total", "provider", PROVIDERS);

  // Webhook types: every recorded label is either a known-shaped Clerk type
  // or the bounded collapse bucket — nothing unbounded.
  const types = labelSets(text, "clerk_webhook_received_total").map((s) => s.type);
  assert.ok(types.length > 0, "webhook type series recorded");
  for (const value of types) {
    assert.ok(
      value === "other" || KNOWN_WEBHOOK_TYPE.test(value),
      `clerk_webhook_received_total{type="${value}"} is outside the bounded vocabulary`,
    );
  }
});
