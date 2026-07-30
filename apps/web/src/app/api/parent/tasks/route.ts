import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";
import { computeApprovalState } from "@/server/services/iep/approvals";
import { verifyFamilyGuardianship } from "@/server/services/family/family-guardianship";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";
import { orderHomeTasks, type HomeTaskCategory } from "@/components/home/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/parent/tasks?learnerId= — the G1 parent task aggregate
 * (design_handoff_home_experience doc 12 row 58).
 *
 * One server-side read composing every task source the parent inbox knows:
 * IEP signature (local approval state), Main Brain tasks (comms-svc),
 * pending recommendations + today's sessions (family-svc), unread messages
 * (comms-svc), and assessment/data-requirement findings
 * (recommendation-svc). Rows are TYPED (`type` + `params`) so clients keep
 * localizing titles; source strings that ARE data (a recommendation's
 * title, a message preview, a server-projected finding explanation) travel
 * verbatim. Ordering is the shared home contract's category order — the
 * exact rule the home inbox uses, imported, not re-derived.
 *
 * Honesty rule: every upstream is fail-soft and REPORTED. `sources` lists
 * each feed with `ok`; a consumer must never render "nothing needs your
 * attention" while any source is not ok (doc 13 — no false all-clear).
 */

interface AggregateTask {
  id: string;
  category: HomeTaskCategory;
  type: "brain" | "iep_signature" | "assessment" | "recommendation" | "session" | "message";
  learnerId: string;
  /** Verbatim source text where the text IS data (task/rec/session titles). */
  title?: string;
  context?: string;
  /** ISO deadline — present ONLY when the server that owns the task set one. */
  dueAt?: string;
  params?: Record<string, string | number>;
  href?: string;
}

interface SourceStatus {
  name: "iep" | "brainTasks" | "recommendations" | "sessions" | "messages" | "findings";
  ok: boolean;
}

async function upstreamJson<T>(
  svc: string,
  segments: string[],
  search: string,
  token: string,
  actor: { id: string; role: string },
): Promise<{ ok: true; data: T } | { ok: false }> {
  const base = serviceBaseUrl(svc);
  if (!base) return { ok: false };
  try {
    const res = await fetch(buildUpstreamUrl(base, segments, search), {
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        "x-aivo-user": actor.id,
        "x-aivo-active-role": actor.role,
      },
    });
    if (!res.ok) return { ok: false };
    return { ok: true, data: (await res.json()) as T };
  } catch {
    return { ok: false };
  }
}

const OPEN_TASK_STATUSES = new Set(["pending", "delivered", "failed", "read"]);

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const learnerId = new URL(req.url).searchParams.get("learnerId") ?? "";
    if (!learnerId) return fail("BAD_REQUEST", "learnerId is required", 400);

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      // Same canonical fallback the readiness read uses: production learners
      // can exist only in family-svc.
      const guardianRole = auth.actor.role === "parent" || auth.actor.role === "caregiver";
      if (!guardianRole || !(await verifyFamilyGuardianship(auth.actor, learnerId))) {
        return fail("FORBIDDEN", "No access to this learner", 403);
      }
    }

    const session = await getSession();
    const token = session ? (session.accessToken ?? (await mintServiceToken(session))) : null;
    const actor = { id: auth.actor.id, role: auth.actor.role };

    const tasks: AggregateTask[] = [];
    const sources: SourceStatus[] = [];

    // 1. IEP signature — local approval state, parent-role unsigned rows
    //    only (the team's other signatures are not this parent's task).
    //    "No IEP on file" is a real answer, not a failed source.
    try {
      const [profile] = await db
        .select()
        .from(s.iepProfiles)
        .where(
          and(eq(s.iepProfiles.tenantId, auth.actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)),
        )
        .orderBy(desc(s.iepProfiles.updatedAt));
      if (profile?.currentVersionId) {
        const approval = await computeApprovalState(
          db,
          auth.actor.tenantId,
          profile.id,
          profile.currentVersionId,
        );
        const waiting = approval?.signaturesComplete
          ? 0
          : (approval?.members ?? []).filter(
              (m) => m.active && m.role === "parent" && m.signatureRequired && !m.signed,
            ).length;
        if (waiting > 0) {
          tasks.push({
            id: `iep-signature:${learnerId}`,
            category: "required",
            type: "iep_signature",
            learnerId,
            params: { count: waiting },
            href: `/parent/learners/${learnerId}/iep`,
          });
        }
      }
      sources.push({ name: "iep", ok: true });
    } catch {
      sources.push({ name: "iep", ok: false });
    }

    if (!token) {
      // No upstream identity: every remote source is honestly not-ok.
      for (const name of ["brainTasks", "recommendations", "sessions", "messages", "findings"] as const) {
        sources.push({ name, ok: false });
      }
      return ok({ tasks: orderHomeTasks(tasks), sources });
    }

    const [brainTasks, recs, sessionsRes, threads, findings] = await Promise.all([
      upstreamJson<{ tasks?: Array<Record<string, unknown>> }>(
        "comms", ["api", "comms", "tasks"], "?status=active", token, actor),
      upstreamJson<Array<Record<string, unknown>>>(
        "family", ["api", "family", "learners", learnerId, "recommendations"], "", token, actor),
      upstreamJson<Array<Record<string, unknown>>>(
        "family", ["api", "family", "learners", learnerId, "sessions"], "", token, actor),
      upstreamJson<{ threads?: Array<Record<string, unknown>> }>(
        "comms", ["api", "comms", "threads"], "", token, actor),
      upstreamJson<{ findings?: Array<Record<string, unknown>> }>(
        "recommendations", ["api", "findings", "learner", learnerId], "?status=open", token, actor),
    ]);

    // 2. Main Brain tasks (brain_review / profile_change / recommendation_*)
    //    — account-wide feed filtered to this learner (learner-less rows are
    //    account-level and stay), the same rule the home applies.
    if (brainTasks.ok) {
      for (const t of brainTasks.data.tasks ?? []) {
        if (!OPEN_TASK_STATUSES.has(String(t.status))) continue;
        const owner =
          (t.learnerId as string | null) ??
          ((t.deepLink as { learnerId?: string } | null)?.learnerId ?? null);
        if (owner !== null && owner !== learnerId) continue;
        tasks.push({
          id: `brain:${String(t.id)}`,
          category: t.kind === "recommendation_ready_for_review" ? "intervention" : "required",
          type: "brain",
          learnerId,
          title: String(t.title ?? ""),
          context: (t.body as string) || undefined,
          dueAt: (t.expiresAt as string) || undefined,
          href:
            ((t.deepLink as { path?: string } | null)?.path as string) ||
            `/parent/learners/${learnerId}/brain-profile`,
        });
      }
      sources.push({ name: "brainTasks", ok: true });
    } else {
      sources.push({ name: "brainTasks", ok: false });
    }

    // 3. Pending recommendations.
    if (recs.ok) {
      for (const r of (recs.data ?? []).filter((r) => r.status === "pending")) {
        tasks.push({
          id: `rec:${String(r.id)}`,
          category: "intervention",
          type: "recommendation",
          learnerId,
          title: String(r.title ?? ""),
          context: (r.summary as string) || undefined,
          href: `/parent/learners/${learnerId}/brain`,
        });
      }
      sources.push({ name: "recommendations", ok: true });
    } else {
      sources.push({ name: "recommendations", ok: false });
    }

    // 4. Today's sessions (the next upcoming one, today only — the same
    //    windows the home uses; nothing synthesized).
    if (sessionsRes.ok) {
      const now = Date.now();
      const today = new Date();
      const upcoming = (sessionsRes.data ?? [])
        .filter((sess) => {
          const at = Date.parse(String(sess.startsAt ?? ""));
          if (Number.isNaN(at) || at < now - 15 * 60000) return false;
          const d = new Date(at);
          return (
            d.getFullYear() === today.getFullYear() &&
            d.getMonth() === today.getMonth() &&
            d.getDate() === today.getDate()
          );
        })
        .sort((a, b) => Date.parse(String(a.startsAt)) - Date.parse(String(b.startsAt)))[0];
      if (upcoming) {
        tasks.push({
          id: `session:${String(upcoming.id)}`,
          category: "due",
          type: "session",
          learnerId,
          title: String(upcoming.title ?? ""),
          dueAt: String(upcoming.startsAt),
          href: "/parent/sessions",
        });
      }
      sources.push({ name: "sessions", ok: true });
    } else {
      sources.push({ name: "sessions", ok: false });
    }

    // 5. Unread messages.
    if (threads.ok) {
      for (const thread of (threads.data.threads ?? []).filter((t) => Number(t.unread ?? 0) > 0)) {
        tasks.push({
          id: `msg:${String(thread.id)}`,
          category: "communication",
          type: "message",
          learnerId,
          params: { name: String(thread.subject ?? "") },
          context: ((thread.lastMessage as { body?: string } | null)?.body as string) || undefined,
          href: "/parent/messages",
        });
      }
      sources.push({ name: "messages", ok: true });
    } else {
      sources.push({ name: "messages", ok: false });
    }

    // 6. Assessment / data requirement: open rebaseline_due / stale_evidence
    //    findings — context is the server-projected parent explanation.
    if (findings.ok) {
      const finding = (findings.data.findings ?? []).find(
        (f) =>
          f.status === "open" &&
          (f.findingType === "rebaseline_due" || f.findingType === "stale_evidence"),
      );
      if (finding) {
        tasks.push({
          id: `finding:${String(finding.id)}`,
          category: "required",
          type: "assessment",
          learnerId,
          context: (finding.explanation as string) || undefined,
          href: `/onboarding/baseline-adaptive?learnerId=${encodeURIComponent(learnerId)}`,
        });
      }
      sources.push({ name: "findings", ok: true });
    } else {
      sources.push({ name: "findings", ok: false });
    }

    return ok({ tasks: orderHomeTasks(tasks), sources });
  });
}
