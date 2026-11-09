/**
 * Contract tests (PROMPT 1) — every enterprise service's real output must parse through the frozen
 * zod schema for its published type. Compile-time the schema ⇄ type equivalence is asserted in
 * schemas.ts (__ContractFreeze); here we prove the RUNTIME output conforms. Drift fails CI.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { registerIepEngine } from "../services/iep/engine";
import { _resetSubscribers } from "../events/bus";
import { getLivingIep, listGoalBank } from "../services/iep/service";
import { getLearnerProgress } from "../services/progress/service";
import { getTrustSafety } from "../services/trust/service";
import { getIntegrations } from "../services/integrations/service";
import { getContentStudio } from "../services/content/service";
import {
  LivingIEPSchema, GoalBankItemSchema, LearnerProgressSchema, TrustSafetyDataSchema,
  IntegrationsDataSchema, ContentStudioDataSchema,
} from "@/lib/contracts/schemas";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); _resetSubscribers(); registerIepEngine(); });

describe("frozen contract conformance (real service output)", () => {
  it("LivingIEP matches the contract", async () => {
    const out = await getLivingIep(db, teacher, "liam");
    expect(() => LivingIEPSchema.parse(out)).not.toThrow();
  });
  it("GoalBankItem[] matches the contract", async () => {
    for (const g of await listGoalBank(db, teacher)) expect(() => GoalBankItemSchema.parse(g)).not.toThrow();
  });
  it("LearnerProgress matches the contract", async () => {
    const out = await getLearnerProgress(db, teacher, "liam");
    expect(() => LearnerProgressSchema.parse(out)).not.toThrow();
  });
  it("TrustSafetyData matches the contract", async () => {
    const out = await getTrustSafety(db, admin);
    expect(() => TrustSafetyDataSchema.parse(out)).not.toThrow();
  });
  it("IntegrationsData matches the contract", async () => {
    const out = await getIntegrations(db, admin);
    expect(() => IntegrationsDataSchema.parse(out)).not.toThrow();
  });
  it("ContentStudioData matches the contract", async () => {
    const out = await getContentStudio(db, admin);
    expect(() => ContentStudioDataSchema.parse(out)).not.toThrow();
  });
});
