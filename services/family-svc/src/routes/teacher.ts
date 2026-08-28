import { FastifyInstance } from "fastify";
import { eq, and, isNull, desc, inArray } from "drizzle-orm";
import {
  learnerTeachers,
  learners,
  brainStates,
  iepGoals,
  classrooms,
  classroomEnrollments,
  teacherParentInvites,
  lessonSessions,
  gradebookEntries,
  syllabusUploads,
} from "@aivo/db";
import { authenticateRequest, isUuid } from "../auth.js";
import { storeSyllabus } from "../lib/syllabus-storage.js";
import { extractSyllabusText, alignSyllabus, type SyllabusAlignmentEntry } from "../lib/syllabus-alignment.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { gradeBandLabel } from "../lib/grade-display.js";
import { normalizeMasteryPct } from "../lib/mastery.js";
import { getTeacherAttentionCountSchema, getTeacherSyllabusSchema, postTeacherSyllabusSchema } from "./schemas.js";

function level(pct: number): "new" | "building" | "on_grade" | "advanced" {
  if (pct >= 85) return "advanced";
  if (pct >= 70) return "on_grade";
  if (pct >= 40) return "building";
  return "new";
}
function masteryAvg(levels: Record<string, Record<string, number> | number>): number {
  let total = 0;
  let n = 0;
  // Leaves may be 0..1 floats (brain-svc / mastery-svc writers) or 0..100 pcts
  // (completion rollup / seeds) — normalize each before averaging.
  for (const v of Object.values(levels ?? {})) {
    if (typeof v === "number") { total += normalizeMasteryPct(v); n += 1; }
    else if (v && typeof v === "object") {
      for (const x of Object.values(v)) if (typeof x === "number") { total += normalizeMasteryPct(x); n += 1; }
    }
  }
  return n ? Math.round(total / n) : 0;
}
const COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];
function initials(name: string): string {
  return (name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("") || "?").toUpperCase();
}

/** Composite teacher roster + KPIs (M4/Phase-2): the teacher's ACCEPTED learners, with mastery
 * (brain_states) and IEP (iep_goals) joined into the frontend RosterStudent / Kpi shapes. */
export async function registerTeacherRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  async function roster(teacherSub: string) {
    // Unified set: parent-invited links (learner_teachers ACCEPTED) + district classroom
    // enrollments (classroom_enrollments for the teacher's classrooms), deduped — same
    // sources as GET /api/teacher/roster, so a learner enrolled via /api/teacher/enroll
    // appears here too, not only in the source-badge roster.
    const links = await db
      .select({ learnerId: learnerTeachers.learnerId })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.teacherUserId, teacherSub), eq(learnerTeachers.status, "ACCEPTED")));
    const enrolled = await db
      .select({ learnerId: classroomEnrollments.learnerId })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
      .where(and(eq(classrooms.teacherId, teacherSub), isNull(classroomEnrollments.removedAt)));
    const learnerIds = Array.from(new Set([...links, ...enrolled].map((r) => r.learnerId)));
    const out = [];
    for (const learnerId of learnerIds) {
      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
      if (!learner) continue;
      const [brain] = await db.select({ masteryLevels: brainStates.masteryLevels }).from(brainStates).where(eq(brainStates.learnerId, learnerId)).limit(1);
      const goals = await db.select({ id: iepGoals.id }).from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
      const [lastSession] = await db
        .select({ startedAt: lessonSessions.startedAt })
        .from(lessonSessions)
        .where(eq(lessonSessions.learnerId, learnerId))
        .orderBy(desc(lessonSessions.startedAt))
        .limit(1);
      const pct = masteryAvg((brain?.masteryLevels ?? {}) as Record<string, Record<string, number> | number>);
      const name = (learner.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim();
      const lastActiveAt = lastSession?.startedAt ? new Date(lastSession.startedAt).toISOString() : null;
      // Real, actionable attention flags — never fabricated: a learner who has
      // never started, or one who is working but stuck below 40% mastery. The
      // `kind` is the stable machine value the clients translate; tag/note are
      // the English fallbacks.
      const flag = !lastActiveAt
        ? { kind: "not_started", tag: "Not started", note: "No lessons yet", tone: "info" as const }
        : pct < 40
          ? { kind: "low_mastery", tag: "Support", note: "Mastery below 40%", tone: "warn" as const }
          : undefined;
      out.push({
        id: learner.id, name, initials: initials(name),
        avatarColor: COLORS[name.length % COLORS.length],
        focus: gradeBandLabel(learner.gradeLevel) || "Learner",
        hasIep: goals.length > 0, masteryPct: pct, masteryLevel: level(pct),
        lastActive: lastActiveAt ? lastActiveAt.slice(0, 10) : "—",
        lastActiveAt,
        ...(flag ? { flag } : {}),
        goalsCount: goals.length, provisioning: "district" as const,
      });
    }
    return out;
  }

  /** Start of "today" in server time — the boundary for the Active-today KPI. */
  function startOfToday(): Date {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }

  app.get("/api/family/teacher/students", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    return roster(claims.sub);
  });

  app.get("/api/family/teacher/kpis", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const students = await roster(claims.sub);
    const withIep = students.filter((s) => s.hasIep).length;
    const avg = students.length ? Math.round(students.reduce((a, s) => a + s.masteryPct, 0) / students.length) : 0;
    // Active today = learners with a REAL lesson session since midnight (was
    // fabricated as the roster size).
    const activeToday = students.filter(
      (s) => s.lastActiveAt && new Date(s.lastActiveAt) >= startOfToday(),
    ).length;
    return [
      { label: "Students", value: String(students.length) },
      { label: "On IEP", value: String(withIep) },
      { label: "Avg mastery", value: `${avg}%` },
      { label: "Active today", value: String(activeToday) },
    ];
  });

  /**
   * Count of roster learners that need the teacher's attention.
   *
   * This is the SAME rule the roster already applies — `flag` is set for a
   * learner who has never started, or one working below 40% mastery — counted
   * server-side so a client can render the nav badge without pulling the whole
   * roster on every foreground, and so the number is the service's assertion
   * rather than a client's interpretation of it.
   *
   * The nav registry has declared `attention.count` on the teacher's home
   * destination all along; there was no endpoint behind it, so the badge
   * rendered nothing rather than a number invented on the device.
   */
  app.get("/api/family/teacher/attention-count", { schema: getTeacherAttentionCountSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const students = await roster(claims.sub);
    return { count: students.filter((s) => Boolean(s.flag)).length };
  });

  // Teacher reports KPIs + list (getTeacherReportKpis / listTeacherReports), from the roster.
  app.get("/api/family/teacher/report-kpis", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const students = await roster(claims.sub);
    const avg = students.length ? Math.round(students.reduce((a, s) => a + s.masteryPct, 0) / students.length) : 0;
    return [
      { label: "Reports", value: String(students.length) },
      { label: "Students covered", value: String(students.length) },
      { label: "Avg mastery", value: `${avg}%` },
      { label: "On IEP", value: String(students.filter((s) => s.hasIep).length) },
    ];
  });

  app.get("/api/family/teacher/reports", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const students = await roster(claims.sub);
    // Reports are generated on demand from live data — stamp them with the
    // learner's real last activity (or now for not-yet-active learners), not a
    // fabricated list-index date.
    return students.map((s) => ({
      id: `rpt-teacher-${s.id}`, learnerId: s.id, title: `${s.name} — Progress Report`,
      type: "progress", generatedAt: s.lastActiveAt ?? new Date().toISOString(),
    }));
  });

  // Mastery gradebook (getTeacherGradebook) — AIVO's native, mastery-driven gradebook: each
  // roster learner's per-skill mastery (gradebook_entries), pivoted by subject for the grid.
  // masteryScore is normalised to a 0–100 percentage.
  app.get("/api/family/teacher/gradebook", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const students = await roster(claims.sub);
    const toPct = (v: number | null) => {
      const n = v ?? 0;
      return n <= 1 ? Math.round(n * 100) : Math.round(n);
    };
    const subjects = new Set<string>();
    const learnersOut = [];
    for (const s of students) {
      const entries = await db
        .select({
          subject: gradebookEntries.subject,
          skill: gradebookEntries.skill,
          masteryScore: gradebookEntries.masteryScore,
          trend: gradebookEntries.trend,
          lastAssessedAt: gradebookEntries.lastAssessedAt,
        })
        .from(gradebookEntries)
        .where(eq(gradebookEntries.learnerId, s.id));
      const mapped = entries.map((e) => ({
        subject: e.subject,
        skill: e.skill,
        mastery: toPct(e.masteryScore),
        trend: e.trend ?? "stable",
        lastAssessedAt: e.lastAssessedAt ? new Date(e.lastAssessedAt).toISOString() : null,
      }));
      mapped.forEach((e) => subjects.add(e.subject));
      const bySubject: Record<string, number[]> = {};
      for (const e of mapped) (bySubject[e.subject] ??= []).push(e.mastery);
      const subjectAvgs: Record<string, number> = {};
      for (const [subj, arr] of Object.entries(bySubject)) {
        subjectAvgs[subj] = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
      }
      // Fall back to the brain-state mastery (roster avg) when no skill rows exist yet.
      const avgMastery = mapped.length
        ? Math.round(mapped.reduce((a, e) => a + e.mastery, 0) / mapped.length)
        : s.masteryPct;
      learnersOut.push({
        learnerId: s.id,
        name: s.name,
        hasIep: s.hasIep,
        avgMastery,
        subjectAvgs,
        entries: mapped,
      });
    }
    return { subjects: Array.from(subjects).sort(), learners: learnersOut };
  });

  // Report data for a single learner (getTeacherReportData) → the real content the web renders
  // into a downloadable PDF (overall mastery + per-goal IEP progress). Authorized to the
  // teacher's own roster. Replaces the previous title/date-only client synthesis.
  app.get("/api/family/teacher/reports/:learnerId/data", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    const students = await roster(claims.sub);
    const onRoster = students.find((s) => s.id === learnerId);
    if (!onRoster) return reply.code(403).send({ error: "Learner is not on your roster" });
    const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
    const goals = await db
      .select({
        domain: iepGoals.domain,
        goalText: iepGoals.goalText,
        currentProgress: iepGoals.currentProgress,
        status: iepGoals.status,
        targetCriteria: iepGoals.targetCriteria,
      })
      .from(iepGoals)
      .where(eq(iepGoals.learnerId, learnerId));
    return {
      learnerId,
      learnerName: onRoster.name,
      gradeLevel: learner?.gradeLevel ?? null,
      masteryPct: onRoster.masteryPct,
      hasIep: goals.length > 0,
      generatedAt: new Date().toISOString(),
      goals: goals.map((g) => ({
        domain: g.domain ?? "General",
        goal: g.goalText,
        progress: g.currentProgress ?? 0,
        status: g.status ?? "active",
        target: g.targetCriteria ?? null,
      })),
    };
  });

  // Teacher calendar (listTeacherCalendar) — real, derived events across the roster:
  //  • iep      — annual IEP review due (latest goal update + 1 year) for learners on an IEP
  //  • meetings — pending parent-invite expiries (actionable deadlines)
  //  • lessons  — recent lesson sessions
  // Returns ISO-dated events; the frontend buckets them by day for the month grid + an
  // upcoming list. Replaces the previously hardcoded calendar.
  app.get("/api/family/teacher/calendar", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const students = await roster(claims.sub);
    const nameById = new Map(students.map((s) => [s.id, s.name]));
    const events: { id: string; title: string; date: string; kind: "iep" | "lessons" | "meetings"; learnerId?: string }[] = [];

    // IEP reviews — annual cadence from the most recent goal update.
    for (const s of students) {
      if (!s.hasIep) continue;
      const [g] = await db
        .select({ updatedAt: iepGoals.updatedAt })
        .from(iepGoals)
        .where(eq(iepGoals.learnerId, s.id))
        .orderBy(desc(iepGoals.updatedAt))
        .limit(1);
      if (g?.updatedAt) {
        const due = new Date(g.updatedAt);
        due.setFullYear(due.getFullYear() + 1);
        events.push({ id: `iep-${s.id}`, title: `IEP review — ${s.name}`, date: due.toISOString(), kind: "iep", learnerId: s.id });
      }
    }

    // Meetings — pending parent invites expire (the teacher should follow up).
    const invites = await db
      .select({
        id: teacherParentInvites.id,
        parentEmail: teacherParentInvites.parentEmail,
        expiresAt: teacherParentInvites.expiresAt,
        learnerId: teacherParentInvites.learnerId,
      })
      .from(teacherParentInvites)
      .where(and(eq(teacherParentInvites.teacherUserId, claims.sub), eq(teacherParentInvites.status, "PENDING")));
    for (const inv of invites) {
      events.push({
        id: `invite-${inv.id}`,
        title: `Parent invite expires — ${inv.parentEmail}`,
        date: new Date(inv.expiresAt).toISOString(),
        kind: "meetings",
        learnerId: inv.learnerId ?? undefined,
      });
    }

    // Lessons — recent sessions across the roster.
    const learnerIds = students.map((s) => s.id);
    if (learnerIds.length) {
      const sessions = await db
        .select({ id: lessonSessions.id, learnerId: lessonSessions.learnerId, startedAt: lessonSessions.startedAt })
        .from(lessonSessions)
        .where(inArray(lessonSessions.learnerId, learnerIds))
        .orderBy(desc(lessonSessions.startedAt))
        .limit(20);
      for (const ses of sessions) {
        events.push({
          id: `lesson-${ses.id}`,
          title: `Lesson — ${nameById.get(ses.learnerId) ?? "Learner"}`,
          date: new Date(ses.startedAt).toISOString(),
          kind: "lessons",
          learnerId: ses.learnerId,
        });
      }
    }

    return { events };
  });

  // Syllabus upload (uploadSyllabus) → real S3 (Hetzner) when configured, local dir otherwise.
  // Each upload persists a syllabus_uploads row and runs the deterministic tutor-subject
  // alignment pass (lib/syllabus-alignment.ts) so the response — and the GET list below —
  // reports what actually happened: "aligned" (>=1 subject matched) or "stored" (no match).
  // bodyLimit: the UI advertises files up to 20 MB; base64 JSON inflates ~4/3, so allow 30 MB.
  app.post("/api/family/teacher/syllabus", { schema: postTeacherSyllabusSchema, bodyLimit: 30 * 1024 * 1024 }, async (request, reply) => {
    // Legacy-write deprecation (syllabus-sync WS7): syllabus_uploads is a
    // display-only store superseded by the canonical curriculum pipeline
    // (0181 backfilled it). Behavior is unchanged through the sunset window;
    // responses carry RFC 8594 Deprecation/Sunset headers.
    reply.header("Deprecation", "true");
    reply.header("Sunset", "Tue, 30 Jun 2026 00:00:00 GMT");
    reply.header("Link", '<docs/curriculum-sync-holiday-learning/target-architecture.md>; rel="deprecation"');
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const body = (request.body ?? {}) as { filename?: string; contentBase64?: string; contentType?: string };
    if (!body.contentBase64) return reply.code(400).send({ error: "contentBase64 required" });
    const buf = Buffer.from(body.contentBase64, "base64");
    const filename = body.filename ?? "syllabus.pdf";
    const contentType = body.contentType ?? "application/pdf";
    const stored = await storeSyllabus(claims.sub, filename, buf, contentType);

    // Deterministic subject alignment (keyword scan over extracted text + filename).
    // extractSyllabusText is async: DOCX unzip is in-process, but scanned
    // PDFs/images may shell out to feature-detected OCR CLIs (bounded timeouts).
    const { text } = await extractSyllabusText(buf, contentType, filename);
    const alignment = alignSyllabus(text);
    const status = alignment.length > 0 ? "aligned" : "stored";

    const [row] = await db
      .insert(syllabusUploads)
      .values({
        tenantId: isUuid(claims.tenantId) ? claims.tenantId : null,
        teacherUserId: claims.sub,
        filename,
        contentType,
        storageKey: stored.key,
        bytes: buf.length,
        alignment,
        status,
      })
      .returning();

    await emitFamilyAudit({
      db,
      request,
      eventType: "TEACHER_SYLLABUS_UPLOADED",
      tenantId: claims.tenantId || null,
      // Syllabus uploads are teacher-scoped (not tied to one learner); the
      // empty learner sentinel matches the helper's required field shape.
      learnerId: "",
      resourceId: stored.key,
      details: {
        filename,
        contentType,
        storage: stored.storage,
        bytes: buf.length,
        status,
        alignedSubjects: alignment.map((a) => a.subject),
      },
    });

    return {
      uploaded: true,
      key: stored.key,
      url: stored.url,
      storage: stored.storage,
      id: row.id,
      status,
      alignment,
    };
  });

  // Syllabus list (listSyllabusUploads) — the teacher's OWN uploads with their real
  // alignment + status, newest first. `alignedSubjects` is the deduped union of matched
  // subjects across uploads (recency order) for downstream consumers (teacher home).
  app.get("/api/family/teacher/syllabus", { schema: getTeacherSyllabusSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const rows = await db
      .select()
      .from(syllabusUploads)
      .where(eq(syllabusUploads.teacherUserId, claims.sub))
      .orderBy(desc(syllabusUploads.uploadedAt));
    const alignedSubjects: string[] = [];
    const uploads = rows.map((r) => {
      const alignment = (r.alignment ?? []) as SyllabusAlignmentEntry[];
      for (const a of alignment) if (!alignedSubjects.includes(a.subject)) alignedSubjects.push(a.subject);
      return {
        id: r.id,
        filename: r.filename,
        contentType: r.contentType,
        bytes: r.bytes,
        uploadedAt: new Date(r.uploadedAt).toISOString(),
        status: r.status,
        alignment,
      };
    });
    return { uploads, alignedSubjects };
  });
}
