/**
 * Migration 0059_focus_pairing_trust — executable up/down evidence (audit
 * F07). The chain boots a fresh store, the DOWN restores the pre-0059
 * schema, legacy-shaped rows are written exactly as the old pairing route
 * persisted them (client-claimed managed modes, no provenance), and the UP
 * is re-applied to prove the backfill + demotion semantics on real rows:
 * admin-enrolled hardware keeps its authority, BYOD-minted managed claims
 * are demoted to unmanaged, untouched rows stay unknown-and-unprivileged.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql, eq } from "drizzle-orm";
import { createTestDb } from "../client";
import * as s from "../schema";
import { isVerifiedAivoPad } from "../../services/focus/entitlement";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const UP = path.join(HERE, "../migrations/0059_focus_pairing_trust.sql");
const DOWN = path.join(HERE, "../migrations/down/0059_focus_pairing_trust.down.sql");

const statements = (file: string): string[] =>
  fs
    .readFileSync(file, "utf8")
    .split("--> statement-breakpoint")
    .map((stmt) => stmt.trim())
    .filter(Boolean);

describe("0059_focus_pairing_trust up/down", () => {
  it("down drops the trust columns; up backfills provenance and demotes BYOD-minted managed claims", async () => {
    const db = await createTestDb(); // full chain, 0059 included

    // Sanity: the chain's UP added the columns with safe defaults.
    const cols = async () =>
      (
        await db.execute(
          sql`SELECT column_name FROM information_schema.columns WHERE table_name = 'devices' AND column_name IN ('installation_id','enrollment_provenance')`,
        )
      ).rows.map((r) => (r as { column_name: string }).column_name);
    expect((await cols()).sort()).toEqual(["enrollment_provenance", "installation_id"]);

    // DOWN: restores the pre-0059 schema.
    for (const stmt of statements(DOWN)) await db.execute(sql.raw(stmt));
    expect(await cols()).toEqual([]);

    // Legacy rows, exactly as the old route persisted them.
    const T = "tenant-demo";
    await db.execute(
      sql.raw(`
        INSERT INTO devices (id, tenant_id, name, serial, enroll_token_hash, platform, device_class, management_mode) VALUES
          ('pad-legit',  '${T}', 'Real Pad',    'PAD-0001', 'aaaa', 'aivoos',  'aivo_pad', 'aivo_pad'),
          ('pad-forged', '${T}', 'Fake Pad',    'BYOD-1',   'bbbb', 'aivoos',  'aivo_pad', 'aivo_pad'),
          ('do-forged',  '${T}', 'Fake DO',     'BYOD-2',   'cccc', 'android', 'tablet',   'android_device_owner'),
          ('ios-forged', '${T}', 'Fake iPad',   'BYOD-3',   'dddd', 'ios',     'tablet',   'ios_supervised'),
          ('plain',      '${T}', 'Family tab',  'BYOD-4',   'eeee', 'android', 'tablet',   'android_unmanaged')
      `),
    );
    await db.execute(
      sql.raw(`
        INSERT INTO device_enrollments (id, tenant_id, code_hash, status, expires_at, redeemed_device_id)
        VALUES ('enr-1', '${T}', 'hash-enr-1', 'redeemed', now(), 'pad-legit')
      `),
    );
    await db.execute(
      sql.raw(`
        INSERT INTO focus_pairing_codes (id, tenant_id, learner_id, code_hash, state, expires_at, device_id) VALUES
          ('fpc-1', '${T}', 'liam', 'hash-fpc-1', 'parent_confirmed', now(), 'pad-forged'),
          ('fpc-2', '${T}', 'maya', 'hash-fpc-2', 'parent_confirmed', now(), 'do-forged'),
          ('fpc-3', '${T}', 'liam', 'hash-fpc-3', 'device_connected', now(), 'ios-forged')
      `),
    );

    // UP again: the real backfill + demotion run against real legacy rows.
    for (const stmt of statements(UP)) await db.execute(sql.raw(stmt));

    const device = async (id: string) => (await db.select().from(s.devices).where(eq(s.devices.id, id)))[0];

    const legit = await device("pad-legit");
    expect(legit).toMatchObject({
      enrollmentProvenance: "admin_enrollment",
      managementMode: "aivo_pad",
      platform: "aivoos",
      deviceClass: "aivo_pad",
    });
    expect(isVerifiedAivoPad(legit)).toBe(true); // real hardware keeps inclusion

    expect(await device("pad-forged")).toMatchObject({
      enrollmentProvenance: "byod_pairing",
      managementMode: "android_unmanaged",
      platform: "android",
      deviceClass: "tablet",
    });
    expect(isVerifiedAivoPad(await device("pad-forged"))).toBe(false);
    // Credentials and links were NOT touched: the learner keeps working.
    expect((await device("pad-forged")).enrollTokenHash).toBe("bbbb");

    expect(await device("do-forged")).toMatchObject({
      enrollmentProvenance: "byod_pairing",
      managementMode: "android_unmanaged",
    });
    expect(await device("ios-forged")).toMatchObject({
      enrollmentProvenance: "byod_pairing",
      managementMode: "ios_unsupervised",
    });
    expect(await device("plain")).toMatchObject({
      enrollmentProvenance: "unknown",
      managementMode: "android_unmanaged",
    });

    // Idempotent: re-running UP changes nothing further.
    for (const stmt of statements(UP)) await db.execute(sql.raw(stmt));
    expect(await device("pad-legit")).toMatchObject({ enrollmentProvenance: "admin_enrollment", managementMode: "aivo_pad" });
    expect(await device("pad-forged")).toMatchObject({ enrollmentProvenance: "byod_pairing", managementMode: "android_unmanaged" });
  }, 120_000);
});
