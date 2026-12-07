/** DV4: intake answers build the support profile; DB-03 storage, evidence and the outbox event on real Postgres. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { cleanupTenants } from "./helpers/cleanup-tenants.js";
import { buildSupportProfileFromIntake, recordIntakeSupportProfile, SupportProfileConflict } from "../src/services/support-profile.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const NOW = "2026-12-06T06:00:00.000Z";

test("access answers set access only; communication answers set communication only; no academic placement", () => {
  const { profile, evidence } = buildSupportProfileFromIntake({
    learnerId: "l1",
    answers: { communicationMode: "aac_device", deviceInteraction: "eye_gaze", responseMethod: "typing", diagnoses: ["autism", "not-a-category"] },
    previous: null,
    source: "intake:a1",
    recordedAt: NOW,
    recordedByRole: "parent",
  });
  assert.deepEqual(profile.communication.expressive, ["aac_symbols", "typing"]);
  assert.equal(profile.communication.speechOptional, true);
  assert.ok(profile.communication.aac, "the AAC system is an object, not a boolean");
  assert.deepEqual(profile.access.inputs, ["eye_gaze", "keyboard"]);
  assert.equal(profile.access.primary, "eye_gaze");
  assert.deepEqual(profile.academic, {});
  assert.deepEqual(profile.reportedContext.categories, ["autism"]);
  assert.ok(evidence.every((e) => e.axis === "communication" || e.axis === "access"));
});

test("D15 health is two flags; adult-reported minutes replace the default; unknown answers change nothing", () => {
  const { profile } = buildSupportProfileFromIntake({
    learnerId: "l1",
    answers: {
      communicationMode: "unknown",
      deviceInteraction: "unknown",
      responseMethod: "unknown",
      additionalResponses: { seizurePlanOnFile: true, sessionMinutes: 8, photosensitive: true, medication: "x" },
    },
    previous: null,
    source: "intake:a2",
    recordedAt: NOW,
    recordedByRole: "parent",
  });
  assert.deepEqual(profile.healthSafety, { seizurePlanOnFile: true, checkWhenUnresponsive: false });
  assert.deepEqual(profile.regulation.sessionMinutes, { value: 8, source: "adult_report" });
  assert.equal(profile.sensory.photosensitive, true);
  assert.deepEqual(profile.access.inputs, ["touch"]);
  assert.ok(!JSON.stringify(profile).includes("medication"));
});

test("instrument regulation and sensory items map to exact slots only; academic stays empty", () => {
  const { profile, evidence } = buildSupportProfileFromIntake({
    learnerId: randomUUID(),
    answers: {
      additionalResponses: {
        "attention.REG-01": ["Movement breaks", "Fidget tool", "First–then board"],
        "home.REG-02": ["Countdown warnings", "Praise & rewards"],
        "attention.SEN-01": ["Reduced motion & calm animations", "Uncluttered screen (fewer items at once)", "High-contrast visuals"],
      },
    },
    previous: null,
    source: "test",
    recordedAt: new Date().toISOString(),
    recordedByRole: "parent",
  });
  assert.deepEqual(profile.regulation.supports, ["movement_break", "first_then", "visual_timer"]);
  assert.deepEqual(profile.regulation.triggers, ["crowded_screen"]);
  assert.equal(profile.sensory.lowStimulation, true);
  assert.deepEqual(profile.academic, {});
  assert.ok(evidence.every((e) => e.axis === "regulation" || e.axis === "sensory"));
});

test("frustration choices map only to matching regulation trigger slots", () => {
  const { profile, evidence } = buildSupportProfileFromIntake({
    learnerId: randomUUID(),
    answers: {
      additionalResponses: {
        "attention.REG-04": ["Loud sounds", "Waiting", "Changes in routine", "Too many choices", "Being rushed", "bright_light"],
      },
    },
    previous: null,
    source: "test",
    recordedAt: NOW,
    recordedByRole: "parent",
  });
  assert.deepEqual(profile.regulation.triggers, ["loud_sound", "waiting", "unexpected_change", "time_pressure"]);
  assert.deepEqual(profile.academic, {});
  assert.deepEqual(evidence.map((item) => item.axis), ["regulation"]);
});

test("switch and partner items set access only, with stated timings", () => {
  const { profile, evidence } = buildSupportProfileFromIntake({
    learnerId: randomUUID(),
    answers: {
      additionalResponses: {
        "communication.ACC-SW-01": ["Single-switch auto-scan", "Slow scan speed (2+ seconds)", "Standard scan speed"],
        "communication.ACC-PARTNER-01": ["Partner reads options aloud and waits for signal"],
      },
    },
    previous: null,
    source: "test",
    recordedAt: new Date().toISOString(),
    recordedByRole: "parent",
  });
  assert.deepEqual(profile.access.inputs, ["touch", "switch_1", "partner_assisted"]);
  assert.equal(profile.access.scanDelayMs, 2000);
  assert.equal(profile.access.dwellMs, null);
  assert.deepEqual(profile.communication.expressive, ["speech"]);
  assert.ok(evidence.every((e) => e.axis === "access"));
});

test("intake writes the profile at version 1 then 2, appends evidence, and enqueues the event", { skip: !URL }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(URL);
  const tenantId = randomUUID();
  const parentId = randomUUID();
  const childUser = randomUUID();
  const learnerId = randomUUID();
  try {
    await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'DV4 Tenant', 'B2C_FAMILY')`);
    await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${parentId}, ${tenantId}, 'DV4 Parent', 'PARENT'), (${childUser}, ${tenantId}, 'DV4 Kid', 'LEARNER')`);
    await db.execute(sql`INSERT INTO learners (id, tenant_id, user_id, parent_id, name) VALUES (${learnerId}, ${tenantId}, ${childUser}, ${parentId}, 'DV4 Kid')`);

    const first = await recordIntakeSupportProfile(db, {
      learnerId, tenantId, answers: { communicationMode: "sign_language", deviceInteraction: "switch_access", responseMethod: "switch_scan" },
      sourceRef: "a1", reporterRole: "parent", recordedBy: parentId, applyProfile: true,
    });
    assert.equal(first.version, 1);
    const again = await recordIntakeSupportProfile(db, {
      learnerId, tenantId, answers: { communicationMode: "sign_language", deviceInteraction: "switch_access", responseMethod: "switch_scan" },
      sourceRef: "a2", reporterRole: "parent", recordedBy: parentId, applyProfile: true,
    });
    assert.equal(again.version, null, "the same answers do not raise the version");
    const caregiver = await recordIntakeSupportProfile(db, {
      learnerId, tenantId, answers: { communicationMode: "verbal", deviceInteraction: "independent", responseMethod: "voice" },
      sourceRef: "a3", reporterRole: "caregiver", recordedBy: null, applyProfile: false,
    });
    assert.equal(caregiver.version, null, "a non-primary submitter only adds evidence");
    const second = await recordIntakeSupportProfile(db, {
      learnerId, tenantId, answers: { communicationMode: "sign_language", deviceInteraction: "eye_gaze", responseMethod: "eye_gaze" },
      sourceRef: "a4", reporterRole: "parent", recordedBy: parentId, applyProfile: true,
    });
    assert.equal(second.version, 2);
    assert.deepEqual(second.changedSections, ["access"]);

    const [row] = ((await db.execute(sql`SELECT support_profile, support_profile_version FROM learners WHERE id = ${learnerId}`)) as any).rows ?? [];
    const stored = row ?? ((await db.execute(sql`SELECT support_profile, support_profile_version FROM learners WHERE id = ${learnerId}`)) as any)[0];
    assert.equal(stored.support_profile_version, 2);
    assert.deepEqual(stored.support_profile.communication.expressive, ["sign"]);
    assert.deepEqual(stored.support_profile.access.inputs, ["eye_gaze"]);
    const ev: any = await db.execute(sql`SELECT count(*)::int AS n FROM learner_support_evidence WHERE learner_id = ${learnerId}`);
    assert.equal((ev.rows ?? ev)[0].n, 7, "2 + 2 + 1 (the caregiver's device answers map to no input) + 2");
    const out: any = await db.execute(sql`SELECT count(*)::int AS n FROM adaptive_event_outbox WHERE learner_id = ${learnerId} AND event_type = 'learner.support_profile.updated'`);
    assert.equal((out.rows ?? out)[0].n, 2);
  } finally {
    await cleanupTenants(db, [tenantId]);
    await closeDb(db);
  }
});

void SupportProfileConflict;
