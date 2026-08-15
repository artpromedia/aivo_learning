/**
 * IEP Ingestion — web-side DRAFT persistence ONLY (WS7).
 *
 * The document intake, malware scanning, storage, extraction, and the
 * accept/edit/reject review rows now live on assessment-svc
 * (services/assessment-svc/src/routes/iep-documents.ts): the browser uploads
 * real multipart to `/api/bff/assessment/api/iep/documents` and reviews via
 * the assessment ingestion routes. The legacy base64-in-JSON path — hand-
 * rolled PDF extraction, an unauthenticated OCR call, and fabricated
 * `blob://` sourceRefs — is GONE from this app.
 *
 * What remains web-side is the piece whose tables are web-local: promoting
 * the reviewed, ACCEPTED items into a **draft** iep_profile (+ child rows) in
 * the exact shape the Living IEP UI expects. Nothing here accepts bytes or
 * document text over JSON — only the already-reviewed item texts. Nothing is
 * auto-finalized: the draft still enters the normal team-agreement + e-sign
 * flow.
 */
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { assertCanReadLearner } from "../../core/scope";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";
import { assertLegacyIepWritesAllowed } from "./cutover";

export type IngestionItemKind = "goal" | "service" | "accommodation" | "present_level";

/** Domain classification keywords (kept for draft-goal categorization; the
 * extraction-side copy lives in assessment-svc's iep-extract.ts). */
const DOMAIN_KEYWORDS: Array<[string, RegExp]> = [
  ["Reading", /\b(read|decod|phonic|fluency|comprehension|passage|letter sounds?)\b/i],
  ["Math", /\b(math|subtract|addition|number|regroup|multiplication|division|fractions?)\b/i],
  ["Writing", /\b(writ|composition|handwriting|spelling|grammar)\b/i],
  ["Speech/Language", /\b(speech|articulation|language|expressive|receptive)\b/i],
  ["Social/Emotional", /\b(social|self-regulation|behavior|impulse|coping)\b/i],
  ["Motor", /\b(motor|coordination|mobility|physical)\b/i],
];
export const domainOf = (text: string): string =>
  DOMAIN_KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? "General";

export interface AcceptedIngestionItem {
  kind: IngestionItemKind | string;
  text: string;
}

/**
 * Persist the reviewed, accepted items as a **DRAFT** iep_profile + child
 * records (ported unchanged from the legacy finalizeDraft persistence).
 * Authorization: the actor must be able to read the learner (same
 * tenant-scoped check as before); route-level RBAC (iep:write) still applies
 * upstream. Returns null when the learner is out of scope.
 */
export async function persistDraftFromAccepted(
  db: Db,
  actor: Actor,
  input: {
    ingestionId: string;
    learnerId: string;
    sourceFileName?: string;
    acceptedItems: AcceptedIngestionItem[];
  },
): Promise<{ profileId: string; learnerId: string; importedCount: number } | null> {
  await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/versions");
  if (!(await assertCanReadLearner(db, actor, input.learnerId))) return null;
  const accepted = input.acceptedItems.filter((i) => i.text && i.text.trim());
  if (accepted.length === 0) throw new Error("no_accepted_items");

  const [profile] = await db.insert(s.iepProfiles).values({
    tenantId: actor.tenantId, learnerId: input.learnerId, status: "draft",
    reviewDate: new Date(Date.now() + 30 * 86_400_000), eligibilityPrimary: "Imported (pending review)",
    lastAutoUpdateAt: new Date(), lastAutoUpdateSource: `imported from ${input.sourceFileName || "document"}`,
  }).returning();

  for (const it of accepted) {
    const text = it.text;
    if (it.kind === "goal") {
      await db.insert(s.iepGoals).values({ tenantId: actor.tenantId, profileId: profile.id, learnerId: input.learnerId, domain: domainOf(text), text, statusKind: "monitor", statusLabel: "Imported — monitor", measure: "Imported" });
    } else if (it.kind === "service") {
      const min = Number(/(\d+)\s*min/i.exec(text)?.[1] ?? 0);
      await db.insert(s.iepServices).values({ tenantId: actor.tenantId, profileId: profile.id, name: text, minutesPerWeek: min, freq: min ? `${min} min/week` : "" });
    } else if (it.kind === "accommodation") {
      await db.insert(s.iepAccommodations).values({ tenantId: actor.tenantId, profileId: profile.id, kind: "accommodation", name: text });
    } else {
      await db.insert(s.iepPlaafp).values({ tenantId: actor.tenantId, profileId: profile.id, area: "Imported present levels", text });
    }
  }

  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "finalize_iep_ingestion", resource: `iep/ingestion/${input.ingestionId}`, subjectId: input.learnerId, details: { profileId: profile.id, imported: accepted.length } });
  await publish(db, { type: EVENTS.IEP_INGESTED, tenantId: actor.tenantId, subjectId: input.learnerId, source: "iep", payload: { ingestionId: input.ingestionId, profileId: profile.id, imported: accepted.length } });

  return { profileId: profile.id, learnerId: input.learnerId, importedCount: accepted.length };
}
