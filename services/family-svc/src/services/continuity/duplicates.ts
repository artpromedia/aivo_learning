/**
 * F2 — duplicate-record discovery. Signals are sha256 hex HASHES supplied by
 * the caller; they are compared in SQL against hashes computed from the live
 * rows (name, date of birth, primary guardian e-mail, the learner user's
 * external id). Raw values never leave the database and are never echoed.
 *
 * Outcome rules (server-owned):
 *   candidate  exactly one other record matches ≥ 2 signals, or matches the
 *              external id (verified_external_id) — an open candidate row is
 *              created (or reused) for the pair;
 *   ambiguous  something matched but no single record is a clear candidate;
 *   none       nothing matched.
 * A non-reviewer is answered `none` for both none and ambiguous.
 */
import { sql } from "drizzle-orm";
import { learnerDuplicateCandidates } from "@aivo/db";
import type { Db } from "./context.js";
import { duplicatePairKey } from "./state.js";

const SHA256_HEX = /^[0-9a-f]{64}$/i;
const NO_MATCH = "__no_signal__";

export interface DiscoverSignals {
  externalId?: string;
  guardianEmailHash?: string;
  dobHash?: string;
  nameHash?: string;
}

export type DiscoverOutcome =
  | { outcome: "none" }
  | { outcome: "ambiguous"; matchedRecords: number }
  | {
      outcome: "candidate";
      candidateId: string;
      candidateLearnerId: string;
      candidateTenantId: string;
      verificationLevel: string;
      signals: Array<{ signal: string; match: boolean }>;
      reused: boolean;
    };

export function normalizeSignals(raw: unknown): DiscoverSignals {
  const src = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = (k: string): string | undefined => {
    const v = src[k];
    if (typeof v !== "string") return undefined;
    const t = v.trim().toLowerCase();
    if (!SHA256_HEX.test(t)) {
      throw new Error(`signals.${k} must be a sha256 hex digest`);
    }
    return t;
  };
  return {
    externalId: pick("externalId"),
    guardianEmailHash: pick("guardianEmailHash"),
    dobHash: pick("dobHash"),
    nameHash: pick("nameHash"),
  };
}

interface MatchRow {
  id: string;
  tenant_id: string;
  name_match: boolean;
  dob_match: boolean;
  email_match: boolean;
  ext_match: boolean;
}

export async function discoverDuplicates(
  db: Db,
  learner: { id: string; tenantId: string },
  signals: DiscoverSignals,
): Promise<DiscoverOutcome> {
  const any = signals.externalId || signals.guardianEmailHash || signals.dobHash || signals.nameHash;
  if (!any) return { outcome: "none" };
  const nameHash = signals.nameHash ?? NO_MATCH;
  const dobHash = signals.dobHash ?? NO_MATCH;
  const emailHash = signals.guardianEmailHash ?? NO_MATCH;
  const extHash = signals.externalId ?? NO_MATCH;
  const result = await db.execute(sql`
    select l.id, l.tenant_id,
      (encode(sha256(convert_to(lower(trim(l.name)), 'UTF8')), 'hex') = ${nameHash}) as name_match,
      (l.date_of_birth is not null and encode(sha256(convert_to(to_char(l.date_of_birth, 'YYYY-MM-DD'), 'UTF8')), 'hex') = ${dobHash}) as dob_match,
      (p.email is not null and encode(sha256(convert_to(lower(trim(p.email)), 'UTF8')), 'hex') = ${emailHash}) as email_match,
      (u.external_id is not null and encode(sha256(convert_to(u.external_id, 'UTF8')), 'hex') = ${extHash}) as ext_match
    from learners l
    join users p on p.id = l.parent_id
    join users u on u.id = l.user_id
    where l.id <> ${learner.id}
      and (
        encode(sha256(convert_to(lower(trim(l.name)), 'UTF8')), 'hex') = ${nameHash}
        or (l.date_of_birth is not null and encode(sha256(convert_to(to_char(l.date_of_birth, 'YYYY-MM-DD'), 'UTF8')), 'hex') = ${dobHash})
        or (p.email is not null and encode(sha256(convert_to(lower(trim(p.email)), 'UTF8')), 'hex') = ${emailHash})
        or (u.external_id is not null and encode(sha256(convert_to(u.external_id, 'UTF8')), 'hex') = ${extHash})
      )
    order by (
      (encode(sha256(convert_to(lower(trim(l.name)), 'UTF8')), 'hex') = ${nameHash})::int
      + (l.date_of_birth is not null and encode(sha256(convert_to(to_char(l.date_of_birth, 'YYYY-MM-DD'), 'UTF8')), 'hex') = ${dobHash})::int
      + (p.email is not null and encode(sha256(convert_to(lower(trim(p.email)), 'UTF8')), 'hex') = ${emailHash})::int
      + 2 * (u.external_id is not null and encode(sha256(convert_to(u.external_id, 'UTF8')), 'hex') = ${extHash})::int
    ) desc, l.created_at asc
    limit 50
  `);
  // Strongest matches are ordered first so a single-signal flood (e.g. a common
  // date of birth) can never push the real candidate past the cap.
  const rows: MatchRow[] = (Array.isArray(result) ? result : (result as { rows?: MatchRow[] }).rows ?? []) as MatchRow[];
  if (rows.length === 0) return { outcome: "none" };
  const scored = rows.map((r) => {
    const sigs = [
      { signal: "external_id", match: !!r.ext_match },
      { signal: "guardian_email_hash", match: !!r.email_match },
      { signal: "dob_hash", match: !!r.dob_match },
      { signal: "name_hash", match: !!r.name_match },
    ];
    const score = sigs.filter((s) => s.match).length + (r.ext_match ? 1 : 0);
    return { row: r, sigs, score };
  });
  const strong = scored.filter((s) => s.score >= 2);
  if (strong.length !== 1) {
    return { outcome: "ambiguous", matchedRecords: rows.length };
  }
  const best = strong[0];
  const pairKey = duplicatePairKey(learner.id, best.row.id);
  const [a, b] = [learner.id, best.row.id].sort();
  const tenantA = a === learner.id ? learner.tenantId : best.row.tenant_id;
  const tenantB = b === learner.id ? learner.tenantId : best.row.tenant_id;
  const verificationLevel = best.row.ext_match ? "verified_external_id" : "unverified";
  const [open] = await db
    .select()
    .from(learnerDuplicateCandidates)
    .where(sql`${learnerDuplicateCandidates.pairKey} = ${pairKey} and ${learnerDuplicateCandidates.status} = 'open'`)
    .limit(1);
  if (open) {
    return {
      outcome: "candidate",
      candidateId: open.id,
      candidateLearnerId: best.row.id,
      candidateTenantId: best.row.tenant_id,
      verificationLevel: open.verificationLevel,
      signals: best.sigs,
      reused: true,
    };
  }
  const [created] = await db
    .insert(learnerDuplicateCandidates)
    .values({
      pairKey,
      learnerAId: a,
      learnerBId: b,
      tenantAId: tenantA,
      tenantBId: tenantB,
      signals: best.sigs,
      verificationLevel,
      status: "open",
    })
    .returning();
  return {
    outcome: "candidate",
    candidateId: created.id,
    candidateLearnerId: best.row.id,
    candidateTenantId: best.row.tenant_id,
    verificationLevel,
    signals: best.sigs,
    reused: false,
  };
}
