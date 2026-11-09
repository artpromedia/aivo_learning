/**
 * Boot-order contract for src/index.ts.
 *
 * Fastify rejects addHook() on an instance that is already listening, and the
 * relationship-outbox block is gated on ASSESSMENT_SVC_URL — an env var set
 * only in staging/production, never under NODE_ENV=test. That combination
 * once let an addHook("onClose") land AFTER app.listen(): every test stayed
 * green while the staging pod crash-looped with "Fastify instance is already
 * listening. Cannot call \"addHook\"!" (Deploy — Staging #390).
 *
 * A runtime repro would need the full staging env, so this is a source-order
 * contract instead (same style as the repo's other evidence audits): every
 * hook registration in start() must precede the listen call.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX = path.resolve(__dirname, "../src/index.ts");

test("start() wires every app.addHook() before app.listen()", () => {
  const source = readFileSync(INDEX, "utf8");

  // Anchor on the awaited call, not the bare substring — comments in
  // src/index.ts legitimately mention app.listen() when explaining this rule.
  const listenAt = source.indexOf("await app.listen(");
  assert.ok(listenAt > 0, "expected an `await app.listen(` call in src/index.ts");

  const hookRe = /app\.addHook\(/g;
  let match: RegExpExecArray | null;
  let hooks = 0;
  while ((match = hookRe.exec(source)) !== null) {
    hooks += 1;
    assert.ok(
      match.index < listenAt,
      `app.addHook() at offset ${match.index} comes after app.listen() at ${listenAt} — ` +
        "Fastify throws FastifyError once listening and the pod crash-loops in " +
        "any environment where the surrounding guard passes (e.g. staging).",
    );
  }
  assert.ok(hooks >= 1, "expected at least one app.addHook() call to audit");
});
