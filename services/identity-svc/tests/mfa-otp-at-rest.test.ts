import { test } from "node:test";
import assert from "node:assert/strict";

test("mfa_codes.code_hash never contains plaintext 6-digit OTPs", async () => {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.warn("DATABASE_URL not set — skipping OTP-at-rest regression test");
    return;
  }
  // The repo standardised on postgres.js (via @aivo/db.createDb) — `pg` is
  // not installed at the workspace root. We use drizzle's sql tag to run
  // the column-name + content checks so the test runs without extra deps.
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const db: any = createDb(url);
  try {
    const colsRes: any = await db.execute(sql`
      SELECT column_name FROM information_schema.columns WHERE table_name='mfa_codes'
    `);
    const colRows = Array.isArray(colsRes) ? colsRes : colsRes?.rows ?? colsRes;
    const names: string[] = colRows.map((r: any) => r.column_name);
    assert.ok(names.includes("code_hash"), "code_hash column must exist");
    assert.ok(!names.includes("code"), "legacy plaintext 'code' column must be dropped");

    const badRes: any = await db.execute(sql`
      SELECT count(*)::int AS n FROM mfa_codes WHERE code_hash ~ '^[0-9]{6}$'
    `);
    const badRows = Array.isArray(badRes) ? badRes : badRes?.rows ?? badRes;
    assert.equal(
      Number(badRows[0].n),
      0,
      "no row may store a 6-digit plaintext OTP in code_hash",
    );

    const sampleRes: any = await db.execute(sql`
      SELECT code_hash FROM mfa_codes ORDER BY created_at DESC LIMIT 50
    `);
    const sampleRows = Array.isArray(sampleRes) ? sampleRes : sampleRes?.rows ?? sampleRes;
    for (const r of sampleRows) {
      assert.match(
        r.code_hash,
        /^[0-9a-f]{64}$/,
        `code_hash must be a 64-char sha256 hex digest, got: ${r.code_hash}`,
      );
    }
  } finally {
    await closeDb(db);
  }
});

