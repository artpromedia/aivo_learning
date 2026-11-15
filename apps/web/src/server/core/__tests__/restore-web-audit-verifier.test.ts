/**
 * P8 (owner accepted the recommended default on 2026-11-15): the restore
 * drill verifies the web BFF's `aivo_web` audit chain with the aivo_web
 * profile of infra/backup/verify-audit-chain.mjs, which runs inside the
 * backup image and therefore MIRRORS this app's computeAuditHash instead of
 * importing it. This pins the mirror to the real implementation: chains
 * hashed by the REAL computeAuditHash, exactly as appendAudit builds them
 * (payload keys, "GENESIS" seed, per-tenant seq), must verify, and an
 * altered row must not. Pure: no database.
 */
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { computeAuditHash } from "../audit";

const VERIFIER = resolve(__dirname, "../../../../../../infra/backup/verify-audit-chain.mjs");

type Payload = { tenantId: string; seq: number; actorId: string; actorRole: string; action: string; resource: string; subjectId: string; outcome: string; details: Record<string, unknown> };

function chain(tenantId: string, details: Array<Record<string, unknown>>) {
  let prev = "GENESIS";
  return details.map((d, i) => {
    const payload: Payload = { tenantId, seq: i + 1, actorId: i % 2 ? "" : "actor", actorRole: i % 2 ? "" : "DISTRICT_ADMIN", action: `a.${i}`, resource: "r", subjectId: i % 3 ? "" : "s", outcome: i % 4 ? "OK" : "Blocked", details: d };
    const hash = computeAuditHash(prev, payload);
    const row = { tenant_id: tenantId, seq: String(payload.seq), id: randomUUID(), actor_id: payload.actorId, actor_role: payload.actorRole, action: payload.action, resource: payload.resource, subject_id: payload.subjectId, outcome: payload.outcome, details: payload.details, prev_hash: prev, hash };
    prev = hash;
    return row;
  });
}

const DETAILS: Array<Record<string, unknown>> = [
  {},
  { b: 2, a: [1, { z: null, y: "é" }] },
  { 10: "ten", 9: "nine", n: 1e21, f: 0.1, s: 'line\nbreak "q"' },
  { nested: { deep: { list: [true, false, null, "x"] } }, email: "[redacted]" },
  { unicode: "😀 ✓ ü", empty: "", zero: 0, neg: -5 },
];

describe("restore drill aivo_web verifier × the real web computeAuditHash", () => {
  it("the mirrored hash equals the real one", async () => {
    const v = await import(pathToFileURL(VERIFIER).href);
    for (const [i, d] of DETAILS.entries()) {
      const payload = { tenantId: "t", seq: i + 1, actorId: "a", actorRole: "r", action: "x", resource: "y", subjectId: "", outcome: "OK", details: d };
      expect(v.computeWebAuditHash("GENESIS", payload)).toBe(computeAuditHash("GENESIS", payload));
      expect(v.computeWebAuditHash("f".repeat(64), payload)).toBe(computeAuditHash("f".repeat(64), payload));
    }
  });

  it("chains hashed by the real module verify; an altered row does not", async () => {
    const v = await import(pathToFileURL(VERIFIER).href);
    const rows = [...chain("tenant-1", DETAILS), ...chain("tenant-2", DETAILS.slice(0, 3))];
    expect(v.verifyWebRows(rows, { verifyFrom: "2026-11-20T00:00:00Z" })).toMatchObject({ ok: true, rows: 8, tenants: 2 });
    const altered = rows.map((r) => ({ ...r }));
    altered[2] = { ...altered[2], details: { ...(altered[2].details as object), f: 0.2 } };
    expect(v.verifyWebRows(altered, { verifyFrom: "2026-11-20T00:00:00Z" }).failures["content-hash"]).toBe(1);
  });
});
