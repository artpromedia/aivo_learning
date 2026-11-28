import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { POST as finalizeRoute } from "../../app/api/iep/ingestion/[ingestionId]/finalize/route";
import * as http from "../core/http";
import * as dbClient from "../db/client";
import * as sessions from "../../lib/auth/session";
import * as registry from "../../lib/services/registry";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { __setIepCutoverLoaderForTests } from "../services/iep/cutover";
import { persistDraftFromAccepted, domainOf } from "../services/iep/ingestion";

/**
 * WS7: extraction + the accept/edit/reject review moved to assessment-svc
 * (services/assessment-svc — covered by its own suite: multipart validation,
 * mandatory malware scan, storage round-trip, deterministic extraction, review
 * decisions). What REMAINS web-side — and is pinned here — is the draft
 * persistence the finalize route performs from the reviewed, accepted items:
 *   · accepted/amended items land as a DRAFT iep_profile + child rows in the
 *     exact legacy shape (goals/services/accommodations/PLAAFP);
 *   · never auto-finalizes (status stays "draft"), audited;
 *   · tenant + guardian scope still applies; zero accepted items refuse.
 */

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const stranger: Actor = { id: "other-parent", role: "parent", tenantId: T };
const otherTenant: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };

const INGESTION_ID = "11111111-2222-4333-8444-555555555555";

const ACCEPTED = [
  { kind: "goal", text: "By May 2026, given a grade-2 passage, the student will decode multisyllabic words with 80% accuracy across 3 consecutive probes." },
  { kind: "goal", text: "By June 2026, the student will solve single-digit math subtraction problems with 85% accuracy in 4/5 trials." },
  { kind: "service", text: "Speech-language therapy 60 min/week" },
  { kind: "accommodation", text: "extended time (1.5x), text-to-speech, visual schedule" },
  { kind: "present_level", text: "Reads CVC words and matches 9 of 10 letter sounds with calm focus." },
];

let db: Db;
beforeEach(async () => {
  __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
  db = await createTestDb(); await seed(db);
});
afterEach(() => __setIepCutoverLoaderForTests(null));

const persist = (actor: Actor = teacher, items = ACCEPTED) =>
  persistDraftFromAccepted(db, actor, {
    ingestionId: INGESTION_ID,
    learnerId: "liam",
    schedule: { reviewDate: "2027-06-02", weeklyMinutes: {} },
    sourceFileName: "Liam-Hill-IEP-2025.pdf",
    acceptedItems: items,
  });

describe("finalize → DRAFT (never auto-finalizes)", () => {
  it("persists accepted items as a draft profile + child rows in the legacy shape", async () => {
    const res = await persist();
    expect(res).toBeTruthy();
    expect(res!.importedCount).toBe(ACCEPTED.length);

    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, res!.profileId));
    expect(profile.reviewDate.toISOString().slice(0, 10)).toBe("2027-06-02");
    expect(profile.status).toBe("draft"); // NOT active
    expect(profile.eligibilityPrimary).toBe("Imported (pending review)");

    const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, res!.profileId));
    expect(goals.length).toBe(2);
    expect(goals.every((g) => g.statusKind === "monitor")).toBe(true);
    // Domain categorization is preserved for imported goals.
    expect(goals.map((g) => g.domain).sort()).toEqual(["Math", "Reading"]);

    const services = await db.select().from(s.iepServices).where(eq(s.iepServices.profileId, res!.profileId));
    expect(services.length).toBe(1);
    expect(services[0].minutesPerWeek).toBe(60);

    const acc = await db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.profileId, res!.profileId));
    expect(acc.length).toBe(1);

    const plaafp = await db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, res!.profileId));
    expect(plaafp.length).toBe(1);
  });

  it("amended text is what lands in the draft (the caller passes the final value)", async () => {
    const res = await persist(teacher, [
      { kind: "goal", text: "By June 2026, the student will solve subtraction with 85% accuracy in 4/5 trials." },
    ]);
    const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, res!.profileId));
    expect(goals[0].text).toMatch(/85% accuracy/);
  });

  it("keeps a daily prescription and its documented weekly total", async () => {
    const imported = await persistDraftFromAccepted(db, teacher, {
      ingestionId: INGESTION_ID, learnerId: "liam",
      acceptedItems: [{ id: "speech", kind: "service", text: "Speech 30 min daily" }],
      schedule: { reviewDate: "2027-05-07", weeklyMinutes: { speech: 120 } },
    });
    const [row] = await db.select().from(s.iepServices).where(eq(s.iepServices.profileId, imported!.profileId));
    expect(row.freq).toBe("Speech 30 min daily");
    expect(row.minutesPerWeek).toBe(120);
    expect((await persist())!.importedCount).toBe(0);
  });

  it("validates schedule, permission, and cutover before any official review is finalized", async () => {
    const confirm = vi.fn(async () => {});
    const input = {
      ingestionId: INGESTION_ID, learnerId: "liam",
      acceptedItems: [{ id: "s", kind: "service", text: "OT 20–30 minutes weekly" }],
      schedule: { reviewDate: "2027-05-07", weeklyMinutes: {} },
    };
    await expect(persistDraftFromAccepted(db, teacher, input, confirm)).rejects.toThrow("iep_service_schedule_required");
    expect(await persistDraftFromAccepted(db, stranger, input, confirm)).toBeNull();
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
    await expect(persistDraftFromAccepted(db, teacher, input, confirm)).rejects.toThrow();
    expect(confirm).not.toHaveBeenCalled();
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
    const updated = { ...input, schedule: { ...input.schedule, weeklyMinutes: { s: 25 } } };
    confirm.mockRejectedValueOnce(new Error("review_changed"));
    await expect(persistDraftFromAccepted(db, teacher, updated, confirm)).rejects.toThrow("review_changed");
    expect(await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, INGESTION_ID))).toHaveLength(0);
    expect((await persistDraftFromAccepted(db, teacher, updated, confirm))?.importedCount).toBe(1);
  });

  it("refuses to create a draft with no accepted items", async () => {
    await expect(persist(teacher, [])).rejects.toThrow(/no_accepted_items/);
  });
});

describe("web finalize across the assessment boundary", () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  it("does not finalize on 422/410 or write a draft on a stale review, and retries a valid snapshot", async () => {
    const reviewToken = "a".repeat(64);
    vi.spyOn(http, "authorize").mockResolvedValue({ actor: teacher });
    vi.spyOn(dbClient, "getDb").mockResolvedValue(db);
    vi.spyOn(sessions, "getSession").mockResolvedValue({ accessToken: "test-token" } as Awaited<ReturnType<typeof sessions.getSession>>);
    const originalBase = registry.serviceBaseUrl;
    vi.spyOn(registry, "serviceBaseUrl").mockImplementation((service) =>
      service === "assessment" ? "https://assessment.example.test" : originalBase(service));
    let changed = false;
    const posts: Array<{ expectedReview: string; draftProfileId?: string }> = [];
    const upstream = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method !== "POST") return Response.json({ learnerId: "liam", reviewToken, items: [
        { id: "s", decision: "amended", kind: "service", text: "OT 20–30 minutes per week" },
      ] });
      posts.push(JSON.parse(String(init.body)));
      return Response.json({}, { status: changed ? 409 : 200 });
    });
    vi.stubGlobal("fetch", upstream);
    const send = (weeklyMinutes: Record<string, number>) => finalizeRoute(new Request("https://web.example.test", {
      method: "POST", body: JSON.stringify({ reviewDate: "2027-04-09", weeklyMinutes }),
    }), { params: Promise.resolve({ ingestionId: INGESTION_ID }) });
    expect((await send({})).status).toBe(422);
    expect(posts).toHaveLength(0);
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: true }));
    expect((await send({ s: 25 })).status).toBe(410);
    expect(upstream).toHaveBeenCalledTimes(1);
    __setIepCutoverLoaderForTests(async () => ({ iepCanonicalCutover: false }));
    changed = true;
    expect((await send({ s: 25 })).status).toBe(409);
    expect(await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, INGESTION_ID))).toHaveLength(0);
    changed = false;
    expect((await send({ s: 25 })).status).toBe(200);
    expect(posts).toEqual([{ expectedReview: reviewToken }, { expectedReview: reviewToken },
      { expectedReview: reviewToken, draftProfileId: INGESTION_ID }]);
  });
});

describe("audit", () => {
  it("writes an audit entry on finalize", async () => {
    await persist();
    const rows = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "finalize_iep_ingestion")));
    expect(rows.length).toBeGreaterThan(0);
  });
});

describe("tenant + guardian scope", () => {
  it("denies a non-guardian parent and a cross-tenant actor", async () => {
    expect(await persist(stranger)).toBeNull();
    expect(await persist(otherTenant)).toBeNull();
  });
});

describe("domain categorization (kept for imported draft goals)", () => {
  it("classifies goal text into the ported domain keywords", () => {
    expect(domainOf("will decode passages with fluency")).toBe("Reading");
    expect(domainOf("solve math problems and number facts")).toBe("Math");
    expect(domainOf("self-regulation strategies")).toBe("Social/Emotional");
    expect(domainOf("something else entirely")).toBe("General");
  });
});
