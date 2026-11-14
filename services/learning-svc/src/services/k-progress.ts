/**
 * K4 — Kindergarten progress projection
 * (docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md § K4).
 *
 * A parent's or teacher's view of a K learner's skills is a PROJECTION over
 * two server-held sources, never a model value:
 *   - counts from tutor-svc's own K answer rows (K2's internal progress
 *     feed, `GET /api/tutor/internal/k-lessons/progress`), read with the
 *     service identity; when tutor-svc cannot be reached the response says
 *     so (`source.tutorEvidence: "unavailable"`, `subjects: []`) and
 *     nothing is invented;
 *   - `teacherChecked` from learning-svc's own confirmed `k_summative`
 *     reviews (K3).
 * The status words are the K screens' four (`not_started | emerging |
 * developing | secure`) — never θ, a percentile or a grade equivalent — and
 * `secure` requires the teacher's check, so a child's own clicking can never
 * read as secure.
 */
import { and, eq } from "drizzle-orm";
import { domainItemResponses, domainItems, domainResponseReviews } from "@aivo/db";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import { callInternalService } from "@aivo/security";
import { K_SUMMATIVE_SCHEMA } from "./k-summative-reviews.js";

export const K_PROGRESS_CONTRACT = "k-progress/1";
const SERVICE_NAME = "learning-svc";

/**
 * Universe subject key → display title, as scripts/curriculum/k12-6-k-lesson-packs.mjs
 * `SUBJECTS` records it for the sixteen K lesson packs (the feed's `subject`
 * is that universe key). Kept in step by hand; a key outside the map falls
 * back to the key itself so a new pack is never hidden.
 */
export const K_SUBJECT_TITLES: Readonly<Record<string, string>> = {
  math: "Math",
  reading: "Reading",
  writing: "Writing",
  science: "Science",
  "social-studies": "Social Studies",
  social: "Social-Emotional Learning",
  coding: "Coding",
  speech: "Speech and Communication",
  geography: "Geography",
  music: "Music",
  "physical-education": "PE and Health",
  "world-languages": "World Languages",
  engineering: "STEM and Engineering",
  "executive-function": "Executive Function",
  life: "Life Skills",
  art: "Creative Arts",
};

export type KSkillStatus = "not_started" | "emerging" | "developing" | "secure";

export interface KTutorSkillProgress {
  skillId: string;
  subject: string;
  tutorKey: string | null;
  independentCount: number;
  supportedCount: number;
  attempts: number;
  sessions: number;
  lastAnsweredAt: string | null;
  transferServed: boolean;
}

export interface KProgressResponse {
  contract: typeof K_PROGRESS_CONTRACT;
  learnerId: string;
  measuredAt: string;
  source: { tutorEvidence: "ok" | "unavailable"; reviews: "ok" };
  subjects: Array<{
    subject: string;
    title: string;
    skills: Array<{
      skillId: string;
      title: string;
      status: KSkillStatus;
      independentCount: number;
      supportedCount: number;
      teacherChecked: boolean;
    }>;
  }>;
}

/**
 * tutor-svc's base URL for the K progress feed. Read per call so a
 * reconfigured pod routes without a restart; production FAILS CLOSED when
 * `TUTOR_SVC_URL` is unset (the feed reads as unavailable), development
 * falls back to tutor-svc's local port.
 */
export function tutorSvcBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  const configured = env.TUTOR_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return env.NODE_ENV === "production" ? null : "http://localhost:3006";
}

/** The status rule, verbatim from the contract. */
export function kSkillStatus(input: { attempts: number; independentCount: number; sessions: number; teacherChecked: boolean }): KSkillStatus {
  if (input.attempts <= 0) return "not_started";
  if (input.independentCount <= 0) return "emerging";
  if (input.independentCount >= 3 && input.sessions >= 2 && input.teacherChecked) return "secure";
  return "developing";
}

let skillTitleIndex: Map<string, string> | null = null;
/** Skill title from the seeded graphs; the skill id itself when the graph does not know it. */
export function kSkillTitle(skillId: string): string {
  if (!skillTitleIndex) {
    skillTitleIndex = new Map();
    for (const graph of SEED_GRAPHS) {
      for (const skill of graph.skills) {
        if (!skillTitleIndex.has(skill.id)) skillTitleIndex.set(skill.id, skill.title);
      }
    }
  }
  return skillTitleIndex.get(skillId) ?? skillId;
}

const nonNegInt = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);

/** Parse the internal feed body; throws on a shape that is not the contract (the call reads as unavailable). */
export function parseKTutorProgress(json: unknown): { learnerId: string; skills: KTutorSkillProgress[] } {
  if (!json || typeof json !== "object") throw new Error("body_not_object");
  const body = json as Record<string, unknown>;
  if (!Array.isArray(body.skills)) throw new Error("skills_missing");
  const skills: KTutorSkillProgress[] = [];
  for (const raw of body.skills as unknown[]) {
    if (!raw || typeof raw !== "object") throw new Error("skill_not_object");
    const s = raw as Record<string, unknown>;
    if (typeof s.skillId !== "string" || typeof s.subject !== "string") throw new Error("skill_identity_missing");
    skills.push({
      skillId: s.skillId,
      subject: s.subject,
      tutorKey: typeof s.tutorKey === "string" ? s.tutorKey : null,
      independentCount: nonNegInt(s.independentCount),
      supportedCount: nonNegInt(s.supportedCount),
      attempts: nonNegInt(s.attempts),
      sessions: nonNegInt(s.sessions),
      lastAnsweredAt: typeof s.lastAnsweredAt === "string" ? s.lastAnsweredAt : null,
      transferServed: s.transferServed === true,
    });
  }
  return { learnerId: typeof body.learnerId === "string" ? body.learnerId : "", skills };
}

export interface KProgressDeps {
  /** Injection point for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** Injection point for tests; defaults to `tutorSvcBaseUrl()`. */
  tutorBaseUrl?: () => string | null;
  timeoutMs?: number;
}

/** Read the K2 feed; `null` when tutor-svc is unreachable, unconfigured or answers off-contract. */
export async function fetchKTutorProgress(
  input: { tenantId: string; learnerId: string },
  deps: KProgressDeps = {},
): Promise<KTutorSkillProgress[] | null> {
  const base = (deps.tutorBaseUrl ?? tutorSvcBaseUrl)();
  if (!base) return null;
  const url = `${base}/api/tutor/internal/k-lessons/progress?tenantId=${encodeURIComponent(input.tenantId)}&learnerId=${encodeURIComponent(input.learnerId)}`;
  const result = await callInternalService({
    serviceName: SERVICE_NAME,
    audience: "tutor-svc",
    url,
    method: "GET",
    tenantId: input.tenantId,
    timeoutMs: deps.timeoutMs ?? 2_500,
    retries: 1,
    parse: parseKTutorProgress,
    ...(deps.fetchImpl ? { fetchImpl: deps.fetchImpl } : {}),
  });
  return result.ok ? result.data.skills : null;
}

/** Skills with a CONFIRMED k_summative review for this learner (K3). */
export async function teacherCheckedSkills(db: any, input: { tenantId: string; learnerId: string }): Promise<Set<string>> {
  const rows = await db
    .select({ skillId: domainItems.construct })
    .from(domainResponseReviews)
    .innerJoin(domainItemResponses, eq(domainResponseReviews.responseId, domainItemResponses.id))
    .innerJoin(domainItems, eq(domainItemResponses.itemId, domainItems.id))
    .where(and(
      eq(domainItemResponses.tenantId, input.tenantId),
      eq(domainItemResponses.learnerId, input.learnerId),
      eq(domainResponseReviews.status, "confirmed"),
      eq(domainItems.schema, K_SUMMATIVE_SCHEMA),
    ));
  return new Set(rows.map((r: { skillId: string }) => r.skillId));
}

/** Pure: fold the feed + the checked set into the response body. */
export function projectKProgress(input: {
  learnerId: string;
  skills: KTutorSkillProgress[] | null;
  teacherChecked: Set<string>;
  subject?: string | null;
  now?: Date;
}): KProgressResponse {
  const measuredAt = (input.now ?? new Date()).toISOString();
  if (input.skills === null) {
    return { contract: K_PROGRESS_CONTRACT, learnerId: input.learnerId, measuredAt, source: { tutorEvidence: "unavailable", reviews: "ok" }, subjects: [] };
  }
  const bySubject = new Map<string, KProgressResponse["subjects"][number]>();
  for (const skill of input.skills) {
    if (input.subject && skill.subject !== input.subject) continue;
    let bucket = bySubject.get(skill.subject);
    if (!bucket) {
      bucket = { subject: skill.subject, title: K_SUBJECT_TITLES[skill.subject] ?? skill.subject, skills: [] };
      bySubject.set(skill.subject, bucket);
    }
    const teacherChecked = input.teacherChecked.has(skill.skillId);
    bucket.skills.push({
      skillId: skill.skillId,
      title: kSkillTitle(skill.skillId),
      status: kSkillStatus({ attempts: skill.attempts, independentCount: skill.independentCount, sessions: skill.sessions, teacherChecked }),
      independentCount: skill.independentCount,
      supportedCount: skill.supportedCount,
      teacherChecked,
    });
  }
  const subjects = [...bySubject.values()].sort((a, b) => a.title.localeCompare(b.title));
  for (const s of subjects) s.skills.sort((a, b) => a.title.localeCompare(b.title));
  return { contract: K_PROGRESS_CONTRACT, learnerId: input.learnerId, measuredAt, source: { tutorEvidence: "ok", reviews: "ok" }, subjects };
}

export async function buildKProgress(
  db: any,
  input: { tenantId: string; learnerId: string; subject?: string | null },
  deps: KProgressDeps = {},
): Promise<KProgressResponse> {
  const [skills, teacherChecked] = await Promise.all([
    fetchKTutorProgress({ tenantId: input.tenantId, learnerId: input.learnerId }, deps),
    teacherCheckedSkills(db, { tenantId: input.tenantId, learnerId: input.learnerId }),
  ]);
  return projectKProgress({ learnerId: input.learnerId, skills, teacherChecked, subject: input.subject ?? null });
}
