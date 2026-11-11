/**
 * Provider contributions and the observation contract fixes requested by the
 * client lane (C1, C5, C6) — real Postgres; skips cleanly when
 * `AIVO_TEST_DATABASE_URL` is unset.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { roleTaskRequests, spedGoalObservations, spedGoals, spedProviderContributions } from "@aivo/db";
import { seedIdentity, setupTestStack, type SeededIdentity, type TestStack } from "./helpers.js";
import { auth, isoAt, seedActivePlan } from "./activation-fixture.js";

let stack: TestStack | null = null;
const skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres) — see db-rollback-runbook.md";

beforeAll(async () => {
  stack = await setupTestStack();
}, 120_000);

async function taskRequest(s: TestStack, identity: SeededIdentity, over: Partial<typeof roleTaskRequests.$inferInsert> = {}) {
  const [row] = await s.db
    .insert(roleTaskRequests)
    .values({ tenantId: identity.tenantId, kind: "iep_input_requested", requesterUserId: identity.caseManager.id, recipientUserId: identity.provider.id, learnerId: identity.learnerId, note: "Please share present levels for speech.", ...over })
    .returning();
  return row!;
}
const create = (s: TestStack, identity: SeededIdentity, token: string, payload: Record<string, unknown>) =>
  s.app.inject({ method: "POST", url: `/api/iep/learners/${identity.learnerId}/provider-contributions`, headers: auth(token), payload });

describe("provider contributions (C1)", () => {
  it("a provider answers a task request with a real contribution: idempotent create, versioned edits, and submit completes the request in the same transaction", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const { identity } = f;
    const task = await taskRequest(s, identity);
    const payload = { clientRequestId: "pc-1", taskRequestId: task.id, versionId: f.versionId, kind: "present_levels", body: "  Produces /s/ and /z/ in isolation; inconsistent in connected speech.  ", evidenceRefs: ["session-note-12"] };

    // No content is not a contribution (the legacy route minted a goal from `{}`).
    expect((await create(s, identity, identity.provider.token, { ...payload, clientRequestId: "pc-empty", body: "   " })).statusCode).toBe(400);
    // Only someone with a current relationship to the learner writes one.
    const stranger = await seedIdentity(s.db, { app: s.app });
    expect((await create(s, identity, stranger.provider.token, payload)).statusCode).toBe(403);
    expect((await create(s, identity, identity.guardian.token, payload)).statusCode).toBe(403);

    const created = await create(s, identity, identity.provider.token, payload);
    expect(created.statusCode, created.body).toBe(201);
    const c = created.json().contribution;
    expect(c).toMatchObject({ state: "draft", version: 1, kind: "present_levels", taskRequestId: task.id, versionId: f.versionId, planId: f.planId, contributorPersonId: identity.provider.id, body: "Produces /s/ and /z/ in isolation; inconsistent in connected speech.", evidenceRefs: ["session-note-12"] });
    expect(c.createdAt).toBeTruthy();

    // Lost response → the retry returns the same row; the same key with different content is refused.
    const retry = await create(s, identity, identity.provider.token, payload);
    expect(retry.statusCode).toBe(200);
    expect(retry.json()).toMatchObject({ idempotent: true, contribution: { id: c.id } });
    expect((await create(s, identity, identity.provider.token, { ...payload, body: "Different words." })).json().code).toBe("client_request_conflict");
    expect(await s.db.select().from(spedProviderContributions).where(eq(spedProviderContributions.learnerId, identity.learnerId))).toHaveLength(1);

    // A draft is its author's alone.
    const cmList = await s.app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/provider-contributions`, headers: auth(identity.caseManager.token) });
    expect(cmList.json().contributions).toEqual([]);
    const mine = await s.app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/provider-contributions?taskRequestId=${task.id}`, headers: auth(identity.provider.token) });
    expect(mine.json().contributions.map((x: { id: string }) => x.id)).toEqual([c.id]);

    // Versioned edit; a stale one is refused with the current row.
    const edited = await s.app.inject({ method: "PATCH", url: `/api/iep/provider-contributions/${c.id}`, headers: auth(identity.provider.token), payload: { expectedVersion: 1, body: "Produces /s/ and /z/ in isolation and in words." } });
    expect(edited.statusCode, edited.body).toBe(200);
    expect(edited.json().contribution).toMatchObject({ version: 2, body: "Produces /s/ and /z/ in isolation and in words." });
    const staleEdit = await s.app.inject({ method: "PATCH", url: `/api/iep/provider-contributions/${c.id}`, headers: auth(identity.provider.token), payload: { expectedVersion: 1, body: "stale" } });
    expect(staleEdit.statusCode).toBe(409);
    expect(staleEdit.json()).toMatchObject({ code: "stale_version", contribution: { version: 2 } });
    // Not the author: not found.
    expect((await s.app.inject({ method: "PATCH", url: `/api/iep/provider-contributions/${c.id}`, headers: auth(identity.caseManager.token), payload: { expectedVersion: 2, body: "x" } })).statusCode).toBe(404);

    const submit = (expectedVersion: number, clientRequestId = "pc-1-submit") => s.app.inject({ method: "POST", url: `/api/iep/provider-contributions/${c.id}/submit`, headers: auth(identity.provider.token), payload: { expectedVersion, clientRequestId } });
    expect((await submit(1)).json().code).toBe("stale_version");
    const [stillOpen] = await s.db.select().from(roleTaskRequests).where(eq(roleTaskRequests.id, task.id));
    expect(stillOpen!.status).toBe("REQUESTED");

    const submitted = await submit(2);
    expect(submitted.statusCode, submitted.body).toBe(200);
    expect(submitted.json()).toMatchObject({ idempotent: false, contribution: { state: "submitted", version: 3 }, taskRequest: { id: task.id, completed: true } });
    const [done] = await s.db.select().from(roleTaskRequests).where(eq(roleTaskRequests.id, task.id));
    expect(done).toMatchObject({ status: "COMPLETED", completionEvidenceKind: "iep_contribution", completionEvidenceId: c.id });
    expect(done!.completedAt).toBeTruthy();
    // Retry of the landed submit; a submitted contribution is no longer editable.
    expect((await submit(2)).json()).toMatchObject({ idempotent: true, contribution: { state: "submitted", version: 3 } });
    expect((await s.app.inject({ method: "PATCH", url: `/api/iep/provider-contributions/${c.id}`, headers: auth(identity.provider.token), payload: { expectedVersion: 3, body: "after submit" } })).json().code).toBe("illegal_transition");

    // It is the provider's input, not plan content: no goal or present level was created.
    expect(await s.db.select().from(spedGoals).where(eq(spedGoals.versionId, f.versionId))).toHaveLength(1);

    // The team now sees it; the case manager decides, and declining needs a note.
    const visible = await s.app.inject({ method: "GET", url: `/api/iep/learners/${identity.learnerId}/provider-contributions`, headers: auth(identity.caseManager.token) });
    expect(visible.json().contributions.map((x: { id: string; state: string }) => [x.id, x.state])).toEqual([[c.id, "submitted"]]);
    const decide = (token: string, payload: Record<string, unknown>) => s.app.inject({ method: "POST", url: `/api/iep/provider-contributions/${c.id}/decision`, headers: auth(token), payload });
    expect((await decide(identity.provider.token, { expectedVersion: 3, decision: "incorporated" })).statusCode).toBe(403);
    expect((await decide(identity.caseManager.token, { expectedVersion: 3, decision: "declined" })).json().code).toBe("note_required");
    const decided = await decide(identity.caseManager.token, { expectedVersion: 3, decision: "incorporated", note: "Used in the speech present level." });
    expect(decided.statusCode, decided.body).toBe(200);
    expect(decided.json().contribution).toMatchObject({ state: "incorporated", version: 4, decidedBy: identity.caseManager.id });
    expect((await decide(identity.caseManager.token, { expectedVersion: 4, decision: "incorporated" })).json().idempotent).toBe(true);
    expect((await decide(identity.caseManager.token, { expectedVersion: 4, decision: "declined", note: "changed my mind" })).json().code).toBe("illegal_transition");
  }, 120_000);

  it("a contribution can only be bound to the provider's OWN open IEP-input request for this learner", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const { identity } = f;
    const base = { kind: "goal_input", body: "Suggest a goal for /r/ blends." };
    const forSomeoneElse = await taskRequest(s, identity, { recipientUserId: identity.teacher.id });
    const wrongKind = await taskRequest(s, identity, { kind: "observation_requested" });
    const withdrawn = await taskRequest(s, identity, { status: "WITHDRAWN" });
    const other = await seedActivePlan(s);
    const otherLearners = await taskRequest(s, other.identity);

    for (const [label, taskRequestId, status, code] of [
      ["addressed to someone else", forSomeoneElse.id, 422, "task_request_not_found"],
      ["not an IEP input request", wrongKind.id, 422, "task_request_not_found"],
      ["another tenant's request", otherLearners.id, 422, "task_request_not_found"],
      ["withdrawn", withdrawn.id, 409, "task_request_closed"],
    ] as const) {
      const res = await create(s, identity, identity.provider.token, { ...base, clientRequestId: `bind-${label}`, taskRequestId });
      expect(res.statusCode, `${label}: ${res.body}`).toBe(status);
      expect(res.json().code, label).toBe(code);
    }
    expect((await create(s, identity, identity.provider.token, { ...base, clientRequestId: "bind-version", versionId: other.versionId })).json().code).toBe("version_not_found");
    expect(await s.db.select().from(spedProviderContributions).where(eq(spedProviderContributions.learnerId, identity.learnerId))).toHaveLength(0);

    // Unbound contributions are allowed (a provider volunteering input); an expired request is still answerable.
    const expired = await taskRequest(s, identity, { status: "EXPIRED" });
    const late = await create(s, identity, identity.provider.token, { ...base, clientRequestId: "late", taskRequestId: expired.id });
    expect(late.statusCode, late.body).toBe(201);
    const submitted = await s.app.inject({ method: "POST", url: `/api/iep/provider-contributions/${late.json().contribution.id}/submit`, headers: auth(identity.provider.token), payload: { expectedVersion: 1, clientRequestId: "late-submit" } });
    expect(submitted.json().taskRequest).toEqual({ id: expired.id, completed: true });

    // A request withdrawn between draft and submit stays withdrawn; the contribution is still handed in.
    const racing = await taskRequest(s, identity);
    const draft = await create(s, identity, identity.provider.token, { ...base, clientRequestId: "racing", taskRequestId: racing.id });
    await s.db.update(roleTaskRequests).set({ status: "WITHDRAWN" }).where(eq(roleTaskRequests.id, racing.id));
    const handed = await s.app.inject({ method: "POST", url: `/api/iep/provider-contributions/${draft.json().contribution.id}/submit`, headers: auth(identity.provider.token), payload: { expectedVersion: 1, clientRequestId: "racing-submit" } });
    expect(handed.json()).toMatchObject({ contribution: { state: "submitted" }, taskRequest: { id: racing.id, completed: false } });
    expect((await s.db.select().from(roleTaskRequests).where(eq(roleTaskRequests.id, racing.id)))[0]!.status).toBe("WITHDRAWN");
  }, 120_000);
});

describe("observation contract (C5, C6)", () => {
  it("an observation is recorded under the signed-in observer — never under an id the body names — and is found by the teacher's own readback", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const s = stack;
    const f = await seedActivePlan(s);
    const { identity } = f;
    const observedAt = isoAt(-1);
    // Keys are per-run: the scratch database is shared across runs.
    const KEY = `obs-by-teacher-${crypto.randomUUID()}`;
    const IMPERSONATED = `obs-impersonated-${crypto.randomUUID()}`;
    const body = (sourceEventId: string, extra: Record<string, unknown> = {}) => ({
      learnerId: identity.learnerId,
      goalId: f.goalId,
      sourceKind: "teacher_entry",
      instrument: "Curriculum-based oral reading fluency probe",
      observerRole: "general_education_teacher",
      setting: "classroom",
      channel: "independent",
      value: { raw: 71 },
      quality: "high",
      observedAt,
      sourceEventId,
      ...extra,
    });
    const record = (token: string, payload: Record<string, unknown>) => s.app.inject({ method: "POST", url: "/api/iep/observations", headers: auth(token), payload });

    // Naming a colleague as the observer is refused and writes nothing.
    const impersonated = await record(identity.teacher.token, body(IMPERSONATED, { observerId: identity.caseManager.id }));
    expect(impersonated.statusCode, impersonated.body).toBe(403);
    expect(impersonated.json().code).toBe("observer_identity_mismatch");
    expect(await s.db.select().from(spedGoalObservations).where(eq(spedGoalObservations.sourceEventRoot, IMPERSONATED))).toHaveLength(0);

    // No observerId sent: the server binds the signed-in teacher.
    const recorded = await record(identity.teacher.token, body(KEY));
    expect(recorded.statusCode, recorded.body).toBe(200);
    const rows = await s.db.select().from(spedGoalObservations).where(eq(spedGoalObservations.sourceEventRoot, KEY));
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.observerId === identity.teacher.id)).toBe(true);
    // Sending one's own id is the same request (a retry stays idempotent).
    expect((await record(identity.teacher.token, body(KEY, { observerId: identity.teacher.id }))).statusCode).toBe(200);
    expect(await s.db.select().from(spedGoalObservations).where(eq(spedGoalObservations.sourceEventRoot, KEY))).toHaveLength(rows.length);

    // C5: readback by the client's own sourceEventId.
    const readback = await s.app.inject({ method: "GET", url: `/api/iep/observations/${KEY}`, headers: auth(identity.teacher.token) });
    expect(readback.statusCode, readback.body).toBe(200);
    expect(readback.json()).toMatchObject({ sourceEventId: KEY, learnerId: identity.learnerId, linked: true });
    expect(readback.json().observations.map((o: { id: string; observerId: string; current: boolean }) => [o.id, o.observerId, o.current])).toEqual(rows.map((r) => [r.id, identity.teacher.id, true]));
    // Unknown key, and another tenant's staff: not found.
    expect((await s.app.inject({ method: "GET", url: "/api/iep/observations/never-recorded", headers: auth(identity.teacher.token) })).statusCode).toBe(404);
    const stranger = await seedIdentity(s.db, { app: s.app });
    expect((await s.app.inject({ method: "GET", url: `/api/iep/observations/${KEY}`, headers: auth(stranger.teacher.token) })).statusCode).toBe(404);

    // The teacher projection's "recorded by me" now finds it.
    const mine = await s.app.inject({ method: "GET", url: `/api/iep/teachers/me/implementation/${identity.learnerId}`, headers: auth(identity.teacher.token) });
    expect(mine.statusCode, mine.body).toBe(200);
    expect(JSON.stringify(mine.json())).toContain(rows[0]!.id);
  }, 120_000);
});
