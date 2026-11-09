import { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import crypto from "node:crypto";
import { webCalendarEvents, lessonSessions, brainStates, learners } from "@aivo/db";
import { loadLearnerPlan, planAccessInputs } from "@aivo/entitlement-runtime";
import {
  getSubjectsForTutor,
  resolveLearnerTutorAccess,
  type TutorKey,
} from "@aivo/billing-entitlements";
import { authenticateRequest, verifyLearnerAccess } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { PROGRESS_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { getLearnersByLearnerIdTutorsSchema } from "./schemas.js";

/**
 * Family calendar + tutors (web surface-flip).
 *
 * Two web data-layer functions back onto this file:
 *  - createCalendarEvent → POST /api/family/calendar (persists into the
 *    existing web_calendar_events table; the event object lives in `data`).
 *  - listTutorsForLearner → GET /api/family/learners/:learnerId/tutors
 *    (derives the learner's tutor roster from their real lesson sessions +
 *    brain_states.activeTutors, returned in the frontend Tutor[] shape).
 *
 * Auth follows the same pattern as reports-recs.ts / recommendations.ts:
 * `authenticateRequest` for claims, `verifyParentOwnership` for learner-scoped
 * reads. `db` is decorated on the app exactly like the sibling routes.
 */

// Canonical tutor catalogue — the authoritative Tutor[] shape the web
// contract (apps/web/src/lib/contracts/types.ts) expects. Mirrors the web
// fixtures so a flipped surface is shape-identical; `unlocked` is overridden
// per-learner below from the learner's real engagement signals.
type TutorDto = {
  id: string;
  name: string;
  subject: string;
  emoji: string;
  color: string;
  tier: "core" | "expansion";
  surface: "number_line" | "choice" | "word_match" | "diagram" | "emotion" | "text";
  unlocked: boolean;
};

const TUTOR_CATALOG: TutorDto[] = [
  { id: "nova", name: "Nova", subject: "math", emoji: "🔢", color: "var(--tutor-nova)", tier: "core", surface: "number_line", unlocked: true },
  { id: "sage", name: "Sage", subject: "ela", emoji: "📚", color: "var(--tutor-sage)", tier: "core", surface: "word_match", unlocked: true },
  { id: "spark", name: "Spark", subject: "science", emoji: "🔬", color: "var(--tutor-spark)", tier: "core", surface: "diagram", unlocked: true },
  { id: "chrono", name: "Chrono", subject: "history", emoji: "🏛️", color: "var(--tutor-chrono)", tier: "core", surface: "choice", unlocked: true },
  { id: "pixel", name: "Pixel", subject: "coding", emoji: "💻", color: "var(--tutor-pixel)", tier: "core", surface: "choice", unlocked: true },
  { id: "echo", name: "Echo", subject: "speech", emoji: "🗣️", color: "var(--tutor-echo)", tier: "core", surface: "choice", unlocked: true },
  { id: "harmony", name: "Harmony", subject: "sel", emoji: "💜", color: "var(--tutor-harmony)", tier: "core", surface: "emotion", unlocked: true },
  { id: "atlas", name: "Atlas", subject: "geography", emoji: "🌍", color: "var(--tutor-atlas)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "cadence", name: "Cadence", subject: "music", emoji: "🎵", color: "var(--tutor-cadence)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "vigor", name: "Vigor", subject: "pe", emoji: "🏃", color: "var(--tutor-vigor)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "lingua", name: "Lingua", subject: "languages", emoji: "🌐", color: "var(--tutor-lingua)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "forge", name: "Forge", subject: "stem", emoji: "⚙️", color: "var(--tutor-forge)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "compass", name: "Compass", subject: "life_skills", emoji: "🧭", color: "var(--tutor-compass)", tier: "expansion", surface: "choice", unlocked: false },
  { id: "muse", name: "Muse", subject: "creative", emoji: "🎨", color: "var(--tutor-muse)", tier: "expansion", surface: "choice", unlocked: false },
];

// The same SKU → tutor mapping reports-recs.ts uses for lesson sessions.
const SKU_TO_TUTOR: Record<string, string> = {
  ADDON_TUTOR_MATH: "nova",
  ADDON_TUTOR_ELA: "sage",
  ADDON_TUTOR_SCIENCE: "spark",
};
// lesson_sessions.subject is a free-text label; normalise it to a tutor id
// so a session without a recognised SKU still credits the right tutor.
const SUBJECT_TO_TUTOR: Record<string, string> = {
  math: "nova",
  mathematics: "nova",
  ela: "sage",
  "english language arts": "sage",
  reading: "sage",
  science: "spark",
  history: "chrono",
  coding: "pixel",
  speech: "echo",
  sel: "harmony",
  geography: "atlas",
  music: "cadence",
  pe: "vigor",
  pe_health: "vigor",
  languages: "lingua",
  world_languages: "lingua",
  stem: "forge",
  stem_engineering: "forge",
  life_skills: "compass",
  executive_function: "compass",
  creative: "muse",
  creative_arts: "muse",
};

interface CalendarEventBody {
  title: string;
  date: string;
  kind?: string;
}

interface LearnerId {
  learnerId: string;
}

export async function registerFamilyCalendarTutorsRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  // createCalendarEvent — persist a parent-created calendar event into the
  // existing web_calendar_events table. The caller is the event owner
  // (teacher_user_id reuses the row's "owning user" column), tenant from
  // claims, and the {title,date,kind} object lives in `data`.
  app.post("/api/family/calendar", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const body = (request.body ?? {}) as CalendarEventBody;
    if (!body.title || !body.date) {
      return reply.code(400).send({ error: "title and date are required" });
    }

    const id = `evt-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
    const kind = body.kind ?? "meeting";
    const data = { title: body.title, date: body.date, kind };

    await db.insert(webCalendarEvents).values({
      id,
      tenantId: claims.tenantId,
      teacherUserId: claims.sub,
      data,
    });

    await emitFamilyAudit({
      db,
      request,
      eventType: "FAMILY_CALENDAR_EVENT_CREATED",
      tenantId: claims.tenantId,
      // Calendar events are owner-scoped (not learner-scoped); the empty
      // learner sentinel matches the helper's required field shape.
      learnerId: "",
      resourceId: id,
      details: { title: body.title, date: body.date, kind },
    });

    return reply.code(201).send({ id, title: body.title, date: body.date, kind });
  });

  // listTutorsForLearner — the learner's tutor roster. The catalogue is the
  // authoritative Tutor[] shape; `unlocked` is derived from REAL signals:
  // every tutor the learner has actually run a lesson_session with, plus any
  // id listed in brain_states.activeTutors, is marked unlocked.
  app.get("/api/family/learners/:learnerId/tutors", { schema: getLearnersByLearnerIdTutorsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { learnerId } = request.params as LearnerId;
    // READ (decision 3, workstream G): the tutor roster is derived from the
    // learner's lesson sessions, brain state and plan — a progress read. The
    // canonical policy admits the owner / co-parent, self, PLATFORM_ADMIN, a
    // live teacher link, an active caseload, and a caregiver/therapist grant
    // carrying a PROGRESS_READ key; revoked / suspended / expired grants and
    // grants without the key get the typed policy denial.
    const readDecision = await verifyLearnerAccess(db, claims, learnerId, PROGRESS_READ);
    if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

    const unlocked = new Set<string>();

    // Signal 1 — tutors the learner has had lesson sessions with.
    const sessions = await db
      .select({ tutorSku: lessonSessions.tutorSku, subject: lessonSessions.subject })
      .from(lessonSessions)
      .where(eq(lessonSessions.learnerId, learnerId));
    for (const s of sessions) {
      const fromSku = SKU_TO_TUTOR[s.tutorSku];
      if (fromSku) unlocked.add(fromSku);
      const fromSubject = SUBJECT_TO_TUTOR[(s.subject ?? "").trim().toLowerCase()];
      if (fromSubject) unlocked.add(fromSubject);
    }

    // Signal 2 — tutors explicitly active in the learner's brain state.
    const [brain] = await db
      .select({ activeTutors: brainStates.activeTutors })
      .from(brainStates)
      .where(eq(brainStates.learnerId, learnerId))
      .limit(1);
    for (const t of (brain?.activeTutors as unknown[]) ?? []) {
      if (typeof t === "string") unlocked.add(t);
      else if (t && typeof t === "object" && typeof (t as { id?: unknown }).id === "string") {
        unlocked.add((t as { id: string }).id);
      }
    }

    // Signal 3 — the learner's EFFECTIVE entitlement covers a subject the
    // tutor backs: the same plan + Pro-selection reading billing-svc's
    // entitlements route serves (shared loadLearnerPlan / resolver inputs —
    // read-time period-end expiry, ended sponsorships and downgrades grant
    // nothing, so a stale selection can never unlock). Without this a Pro
    // parent who selects Music still saw Cadence locked until a music
    // lesson session existed.
    const [learnerRow] = await db
      .select({ tenantId: learners.tenantId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    const requestedAt = new Date();
    const plan = await loadLearnerPlan(db, learnerId, learnerRow?.tenantId ?? claims.tenantId, requestedAt);
    const planInputs = planAccessInputs(plan);
    for (const tutor of TUTOR_CATALOG) {
      if (tutor.unlocked || unlocked.has(tutor.id)) continue;
      for (const subjectId of getSubjectsForTutor(tutor.id as TutorKey)) {
        const access = resolveLearnerTutorAccess({
          learnerId,
          tutorKey: tutor.id as TutorKey,
          subjectId,
          requestedAt,
          ...planInputs,
          selectedSubjects: plan.selectedSubjects,
          usage: { committedSeconds: 0, reservedSeconds: 0 },
        });
        if (access.allowed) {
          unlocked.add(tutor.id);
          break;
        }
      }
    }

    // Core tutors stay unlocked (default entitlement); expansion tutors flip
    // to unlocked only when a real signal says the learner uses them.
    return TUTOR_CATALOG.map((tutor) => ({
      ...tutor,
      unlocked: tutor.unlocked || unlocked.has(tutor.id),
    }));
  });
}
