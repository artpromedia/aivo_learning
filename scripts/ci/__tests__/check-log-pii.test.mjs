// SEC-3 (red team 2026-11-04): log hygiene gate self-test.
//
// Run: node --test scripts/ci/__tests__/check-log-pii.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  argumentValueText,
  findDebugLogLevels,
  findEmailLogViolations,
  scanDeployLogLevels,
  scanServices,
} from "../check-log-pii.mjs";

test("the repository is clean (admin-svc + identity-svc log calls, deploy log levels)", () => {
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
