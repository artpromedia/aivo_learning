// SEC-3 (red team 2026-11-04): log hygiene gate self-test. Ported from the
// #374 branch (d6a09508b) as deferred item X19, which widened the scan from
// admin-svc and identity-svc to every service and app source root.
//
// Run: node --test scripts/ci/__tests__/check-log-pii.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";

import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  argumentValueText,
  findDebugLogLevels,
  findEmailLogViolations,
  recipientIdentifier,
  scanDeployLogLevels,
  scanServices,
  scannedRoots,
  SCANNED_SERVICES,
} from "../check-log-pii.mjs";

test("the repository is clean (every service and app log call, deploy log levels)", () => {
  assert.deepEqual(scanServices(), []);
  assert.deepEqual(scanDeployLogLevels(), []);
});

test("flags every shape the red team found (pre-fix identity-svc / admin-svc lines)", () => {
  const cases = [
    `request.log.error({ email: normalizedEmail }, "Failed to send password reset email");`,
    `request.log.error({ err, email: normalizedEmail }, "forgot-password handler error");`,
    `req.log.warn({ slug, email, role }, "SAML JIT rejected: role not provisionable via SSO");`,
    `req.log.warn(\n  { slug, email, otherTenant: collision.tenantId },\n  "OIDC JIT rejected: email belongs to a different tenant",\n);`,
    `logger.warn({ err: String(err), email }, "Newsletter confirmation email failed");`,
    "app.log.info(`invite sent to ${user.email}`);",
    `console.log("reset for", parentEmail);`,
    `this.log.debug({ to: input.email }, "dispatch");`,
  ];
  for (const src of cases) {
    const found = findEmailLogViolations(src);
    assert.equal(found.length, 1, `expected a finding for: ${src}`);
  }
  // Line numbers point at the call.
  const multi = findEmailLogViolations(`const a = 1;\n\nreq.log.warn(\n  { email },\n  "x",\n);`);
  assert.equal(multi[0].line, 3);
  assert.equal(multi[0].identifier, "email");
});

test("flags recipient-address fields and named loggers the first gate missed (X19 review)", () => {
  // Each line was on this branch before the review, logging a raw address
  // under a name that does not contain "email", or through a named logger.
  const cases = [
    `app.log.warn({ to: payload.to, role: payload.role, status: res.status }, "team-invite email dispatch returned non-2xx");`,
    `app.log.error({ err: reason, to: args.to, learnerId: args.learnerId }, "access-invite email dispatch failed");`,
    `logger.warn("iep-notify email dispatch failed", { template, to, err: err?.message });`,
    `logger.error({ to: s.target, kind: event.kind }, "status_notification_failed");`,
    `logger.error({ to, kind: event.kind, status: res.status }, "status_notification_rejected");`,
    `log.warn({ recipient: user?.address }, "x");`,
    `rosterLogger.error("roster write failed", { email: row.email });`,
    `adminLoginLog.info("admin-login", { to: input.to });`,
  ];
  for (const src of cases) {
    assert.equal(findEmailLogViolations(src).length, 1, `expected a finding for: ${src}`);
  }
  assert.equal(recipientIdentifier(argumentValueText(`{ to: payload.to }`)), "to");
});

test("recipient ids, counts and state transitions are not addresses", () => {
  const ok = [
    `log.info("subscription.upsert: status transition", { from: prevStatus, to: stripeStatus });`,
    `log.warn({ planId: plan.id, toState: to, code }, "holiday lifecycle: activation refused");`,
    `log.warn({ recipient: recipient.userId, error: result.error }, "notify_delivery_failed");`,
    `logger.warn({ recipientCount: recipients.length }, "x");`,
    `app.log.warn({ toHash: emailLogHash(payload.to), status: res.status }, "dispatch returned non-2xx");`,
    `catalog.warn({ to: payload.to });`,
  ];
  for (const src of ok) assert.deepEqual(findEmailLogViolations(src), [], src);
});

test("allows redacted forms, message text and non-address email fields", () => {
  const ok = [
    `request.log.error({ userId: user.id }, "Failed to send password reset email");`,
    `request.log.error({ err, emailHash: emailLogHash(normalizedEmail) }, "forgot-password handler error");`,
    `logger.error({ err, toHash: hashAddress(to) }, "Failed to send admin safety alert");`,
    `logger.error("invite email not sent: INTERNAL_SERVICE_TOKEN unset", { role: opts.role });`,
    `logger.info({ emailVerified: true, emailSent: false }, "status");`,
    `logger.warn(\`email \${"x"} queued\`, { count: 2 });`,
    `// logger.warn({ email }, "commented out");`,
    `const email = user.email; logger.info({ userId: user.id }, "ok");`,
  ];
  for (const src of ok) assert.deepEqual(findEmailLogViolations(src), [], src);
});

test("argument value text drops strings, keeps template expressions, redacts helpers", () => {
  assert.equal(argumentValueText(`"an email message", { a }`).includes("email"), false);
  assert.match(argumentValueText("`to ${user.email}`"), /user\.email/);
  assert.equal(argumentValueText(`{ h: emailLogHash(trim(email)) }`), `{ h: REDACTED }`);
});

test("debug/trace LOG_LEVEL in a deploy file is flagged; info and comments are not", () => {
  assert.equal(findDebugLogLevels(`env:\n  LOG_LEVEL: debug\n`).length, 1);
  assert.equal(findDebugLogLevels(`literals:\n  - LOG_LEVEL=trace\n`).length, 1);
  assert.equal(findDebugLogLevels(`env:\n  LOG_LEVEL: "debug"\n`).length, 1);
  assert.equal(findDebugLogLevels(`env:\n  LOG_LEVEL: info\n  # LOG_LEVEL: debug for incidents\n`).length, 0);
});

test("the scan covers every service and app source root, not only admin-svc and identity-svc (X19)", () => {
  for (const root of [
    "services/admin-svc/src",
    "services/identity-svc/src",
    "services/comms-svc/src",
    "services/family-svc/src",
    "apps/web/src",
    "apps/platform-admin/src",
  ]) {
    assert.ok(SCANNED_SERVICES.includes(root), `${root} must be scanned`);
  }
  assert.deepEqual(SCANNED_SERVICES, scannedRoots());
});

test("a raw-email log call anywhere in a scanned tree fails the gate; tests and audit rows do not", () => {
  const root = mkdtempSync(join(tmpdir(), "log-pii-"));
  try {
    mkdirSync(join(root, "services/some-svc/src/routes"), { recursive: true });
    mkdirSync(join(root, "services/some-svc/src/__tests__"), { recursive: true });
    mkdirSync(join(root, "apps/some-app/src/components"), { recursive: true });
    writeFileSync(
      join(root, "services/some-svc/src/routes/reset.ts"),
      `export async function h(req: any, email: string) {\n  await logAuditEvent({ details: { email } });\n  req.log.warn({ email }, "reset failed");\n}\n`,
    );
    writeFileSync(join(root, "services/some-svc/src/__tests__/reset.test.ts"), `console.log({ email: "x" });\n`);
    writeFileSync(join(root, "services/some-svc/src/routes/reset.test.ts"), `console.log({ email: "x" });\n`);
    writeFileSync(join(root, "apps/some-app/src/components/Form.tsx"), "export const f = (user: any) => console.error(`bad ${user.email}`);\n");

    const roots = scannedRoots(root);
    assert.deepEqual(roots, ["services/some-svc/src", "apps/some-app/src"]);
    const found = scanServices(root, roots);
    assert.deepEqual(
      found.map((f) => `${f.file}:${f.line}:${f.identifier}`).sort(),
      ["apps/some-app/src/components/Form.tsx:1:email", "services/some-svc/src/routes/reset.ts:3:email"],
      "the log line is flagged (with its line); the audit row and the test files are not",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
