/**
 * Immutable IEP versions (ADR 0010).
 *
 * A version is the FULL document content frozen at a point in time, hashed for
 * signature binding. v0 is always the raw AI draft; every accepted human edit,
 * team decision, or applied amendment appends a new version with parent
 * lineage. Content changes VOID open signature requests for prior versions
 * (signed records are preserved, marked `voided`, and the signer roster resets
 * to unsigned for the new version) — a signature can only ever satisfy the
 * exact version hash it was captured against.
 */
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import { stableStringify } from "./snapshot";

/** The canonical document content frozen inside a version row. */
export interface IepVersionContent {
  summary: string;
  plaafp: Array<{ area: string; icon: string; text: string; provenance: unknown[]; sufficiency: string; conflictFields: string[] }>;
  strengths: string[];
  needs: string[];
  goals: Array<{
    id?: string;
    domain: string; standard: string; text: string; baseline: string; target: string;
    measure: string; criteria: string; reviewCadence: string; responsible: string;
    objectives: Array<{ text: string; criteria: string }>;
    evidenceRefs: string[]; confidence?: number;
  }>;
  accommodations: Array<{ id?: string; name: string; detail: string; kind: string; rationale: string; evidenceRefs: string[]; enabled: boolean }>;
  services: Array<{ id?: string; name: string; serviceType: string; minutesPerWeek: number; freq: string; setting: string; providerId?: string; providerName?: string; rationale: string; evidenceRefs: string[] }>;
  assistiveTech: Array<{ name: string; rationale: string; evidenceRefs: string[] }>;
  progressMonitoring: Array<{ goalDomain: string; method: string; cadence: string; decisionRule: string }>;
  transition: { included: boolean; note: string; activities: string[] };
  behaviorSupports: Array<{ name: string; detail: string }>;
  risks: string[];
  conflicts: Array<{ field: string; description: string }>;
  questions: string[];
  sufficiencyText: string;
}

export function hashVersionContent(content: IepVersionContent): string {
  return createHash("sha256").update(stableStringify(content)).digest("hex");
}

/** Read the live child tables into a version-content document (for human-edit versions). */
export async function contentFromLiveTables(db: Db, tenantId: string, profileId: string): Promise<IepVersionContent> {
  const [plaafp, goals, accoms, services, currentVersionRow] = await Promise.all([
    db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, profileId)),
    db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, profileId)),
    db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.profileId, profileId)),
    db.select().from(s.iepServices).where(eq(s.iepServices.profileId, profileId)),
    db
      .select()
      .from(s.iepVersions)
      .where(and(eq(s.iepVersions.tenantId, tenantId), eq(s.iepVersions.profileId, profileId)))
      .orderBy(desc(s.iepVersions.versionNumber))
      .limit(1),
  ]);
  const prior = (currentVersionRow[0]?.content ?? {}) as Partial<IepVersionContent>;

  return {
    summary: prior.summary ?? "",
    plaafp: plaafp
      .map((p) => {
        const priorSection = prior.plaafp?.find((x) => x.area === p.area);
        return {
          area: p.area,
          icon: p.icon,
          text: p.text,
          provenance: priorSection?.provenance ?? [],
          sufficiency: priorSection?.sufficiency ?? "",
          conflictFields: priorSection?.conflictFields ?? [],
        };
      })
      .sort((a, b) => (a.area < b.area ? -1 : 1)),
    strengths: prior.strengths ?? [],
    needs: prior.needs ?? [],
    goals: goals
      .map((g) => {
        const priorGoal = prior.goals?.find((x) => x.id === g.id);
        return {
          id: g.id,
          domain: g.domain,
          standard: g.standard,
          text: g.text,
          baseline: g.baseline,
          target: g.target,
          measure: g.measure,
          criteria: g.criteria || priorGoal?.criteria || "",
          reviewCadence: g.reviewCadence || priorGoal?.reviewCadence || "quarterly",
          responsible: g.responsible || priorGoal?.responsible || "",
          objectives: priorGoal?.objectives ?? [],
          evidenceRefs: priorGoal?.evidenceRefs ?? [],
          confidence: priorGoal?.confidence,
        };
      })
      .sort((a, b) => (a.id! < b.id! ? -1 : 1)),
    accommodations: accoms
      .map((a) => {
        const priorAccom = prior.accommodations?.find((x) => x.id === a.id);
        return {
          id: a.id,
          name: a.name,
          detail: a.detail,
          kind: a.kind,
          rationale: priorAccom?.rationale ?? "",
          evidenceRefs: priorAccom?.evidenceRefs ?? [],
          enabled: a.enabled,
        };
      })
      .sort((a, b) => (a.id! < b.id! ? -1 : 1)),
    services: services
      .map((sv) => {
        const priorSvc = prior.services?.find((x) => x.id === sv.id);
        return {
          id: sv.id,
          name: sv.name,
          serviceType: priorSvc?.serviceType ?? "OTHER",
          minutesPerWeek: sv.minutesPerWeek,
          freq: sv.freq,
          setting: sv.setting,
          providerId: sv.providerId,
          providerName: sv.providerName,
          rationale: priorSvc?.rationale ?? "",
          evidenceRefs: priorSvc?.evidenceRefs ?? [],
        };
      })
      .sort((a, b) => (a.id! < b.id! ? -1 : 1)),
    assistiveTech: prior.assistiveTech ?? [],
    // Monitoring plans carry over from the prior version; a goal domain without
    // one derives an honest default from the goal's own entered measure so
    // human-authored drafts satisfy the "monitoring per goal" gate with real data.
    progressMonitoring: (() => {
      const carried = prior.progressMonitoring ?? [];
      const covered = new Set(carried.map((m) => m.goalDomain));
      const derived = goals
        .filter((g) => !covered.has(g.domain) && g.measure.trim().length > 0)
        .map((g) => ({
          goalDomain: g.domain,
          method: g.measure,
          cadence: g.reviewCadence || "quarterly",
          decisionRule: "",
        }));
      return [...carried, ...derived];
    })(),
    transition: prior.transition ?? { included: false, note: "", activities: [] },
    behaviorSupports: prior.behaviorSupports ?? [],
    risks: prior.risks ?? [],
    conflicts: prior.conflicts ?? [],
    questions: prior.questions ?? [],
    sufficiencyText: prior.sufficiencyText ?? "",
  };
}

export interface CreateVersionInput {
  tenantId: string;
  profileId: string;
  learnerId: string;
  content: IepVersionContent;
  source: "ai_draft" | "human_edit" | "team_decision" | "amendment" | "ingestion";
  createdByKind: "ai" | "human" | "team" | "system";
  createdBy: string;
  changeSummary: string;
  evidenceSnapshotId?: string;
  aiMeta?: Record<string, unknown>;
  status?: "draft" | "approved" | "active";
}

/**
 * Append a new immutable version (next version number), update the profile's
 * `currentVersionId`, and VOID open signature requests bound to older versions:
 * captured signature records keep their rows (validity → voided, reason
 * recorded); the signer roster resets to unsigned so the new version must be
 * re-signed. Returns the created version row.
 */
export async function createVersion(db: Db, input: CreateVersionInput): Promise<s.IepVersionRow> {
  const [latest] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, input.tenantId), eq(s.iepVersions.profileId, input.profileId)))
    .orderBy(desc(s.iepVersions.versionNumber))
    .limit(1);
  const versionNumber = latest ? latest.versionNumber + 1 : 0;
  const versionHash = hashVersionContent(input.content);

  const [version] = await db
    .insert(s.iepVersions)
    .values({
      tenantId: input.tenantId,
      profileId: input.profileId,
      learnerId: input.learnerId,
      versionNumber,
      versionHash,
      source: input.source,
      status: input.status ?? "draft",
      evidenceSnapshotId: input.evidenceSnapshotId ?? "",
      parentVersionId: latest?.id ?? "",
      content: input.content as unknown as Record<string, unknown>,
      changeSummary: input.changeSummary,
      aiMeta: input.aiMeta ?? {},
      createdByKind: input.createdByKind,
      createdBy: input.createdBy,
    })
    .returning();

  await db
    .update(s.iepProfiles)
    .set({ currentVersionId: version.id, updatedAt: new Date() })
    .where(and(eq(s.iepProfiles.tenantId, input.tenantId), eq(s.iepProfiles.id, input.profileId)));

  if (latest) await voidOpenSignatures(db, input.tenantId, input.profileId, version.id, versionNumber);
  return version;
}

/**
 * Content changed: signatures captured against ANY older version are voided
 * (kept in history, marked with the superseding version) and the signer roster
 * resets so every required signer must re-sign the new version.
 */
export async function voidOpenSignatures(
  db: Db,
  tenantId: string,
  profileId: string,
  newVersionId: string,
  newVersionNumber: number,
): Promise<number> {
  const signatures = await db
    .select()
    .from(s.iepSignatures)
    .where(and(eq(s.iepSignatures.tenantId, tenantId), eq(s.iepSignatures.profileId, profileId)));
  let voided = 0;
  for (const sig of signatures) {
    if (sig.validity !== "valid") continue;
    if (sig.versionId === newVersionId) continue;
    await db
      .update(s.iepSignatures)
      .set({
        validity: "voided",
        voidedReason: `content changed — superseded by version v${newVersionNumber} (${newVersionId})`,
        voidedAt: new Date(),
      })
      .where(eq(s.iepSignatures.id, sig.id));
    voided += 1;
  }
  const signers = await db
    .select()
    .from(s.iepSigners)
    .where(and(eq(s.iepSigners.tenantId, tenantId), eq(s.iepSigners.profileId, profileId)));
  for (const signer of signers) {
    if (!signer.signed) continue;
    await db.update(s.iepSigners).set({ signed: false, signedAt: null }).where(eq(s.iepSigners.id, signer.id));
  }
  return voided;
}

export async function getVersion(db: Db, tenantId: string, versionId: string): Promise<s.IepVersionRow | null> {
  const [row] = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, tenantId), eq(s.iepVersions.id, versionId)));
  return row ?? null;
}

export async function listVersions(db: Db, tenantId: string, profileId: string): Promise<s.IepVersionRow[]> {
  const rows = await db
    .select()
    .from(s.iepVersions)
    .where(and(eq(s.iepVersions.tenantId, tenantId), eq(s.iepVersions.profileId, profileId)));
  return rows.sort((a, b) => a.versionNumber - b.versionNumber);
}

/**
 * Apply a version's content into the LIVE child tables (used when an AI draft
 * or amendment version becomes the working document). Replaces the profile's
 * plaafp/goals/accommodations/services rows with the version content, keeping
 * row ids stable where the content carries them.
 */
export async function projectVersionToLiveTables(db: Db, tenantId: string, profileId: string, learnerId: string, content: IepVersionContent): Promise<void> {
  await db.delete(s.iepPlaafp).where(and(eq(s.iepPlaafp.tenantId, tenantId), eq(s.iepPlaafp.profileId, profileId)));
  for (const p of content.plaafp) {
    await db.insert(s.iepPlaafp).values({
      tenantId,
      profileId,
      area: p.area,
      icon: ["reading", "math", "speech", "social"].includes(p.icon) ? p.icon : "reading",
      text: p.text,
    });
  }

  await db.delete(s.iepGoals).where(and(eq(s.iepGoals.tenantId, tenantId), eq(s.iepGoals.profileId, profileId)));
  for (const g of content.goals) {
    await db.insert(s.iepGoals).values({
      ...(g.id ? { id: g.id } : {}),
      tenantId,
      profileId,
      learnerId,
      domain: g.domain,
      standard: g.standard,
      text: g.text,
      statusKind: "monitor",
      statusLabel: "Draft",
      pct: 0,
      baseline: g.baseline,
      target: g.target,
      measure: g.measure,
      criteria: g.criteria,
      reviewCadence: g.reviewCadence,
      responsible: g.responsible,
      probesLabel: "",
      objectives: g.objectives.length,
    });
  }

  await db.delete(s.iepAccommodations).where(and(eq(s.iepAccommodations.tenantId, tenantId), eq(s.iepAccommodations.profileId, profileId)));
  for (const a of content.accommodations) {
    await db.insert(s.iepAccommodations).values({
      ...(a.id ? { id: a.id } : {}),
      tenantId,
      profileId,
      kind: a.kind === "modification" ? "modification" : "accommodation",
      name: a.name,
      detail: a.detail,
      enabled: a.enabled,
    });
  }

  await db.delete(s.iepServices).where(and(eq(s.iepServices.tenantId, tenantId), eq(s.iepServices.profileId, profileId)));
  for (const sv of content.services) {
    await db.insert(s.iepServices).values({
      ...(sv.id ? { id: sv.id } : {}),
      tenantId,
      profileId,
      name: sv.name,
      freq: sv.freq,
      setting: sv.setting,
      providerId: sv.providerId ?? "",
      providerName: sv.providerName ?? "",
      minutesPerWeek: sv.minutesPerWeek,
    });
  }
}
