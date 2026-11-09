/**
 * Google Classroom instructional adapter — pure mappers + HTTP boundary
 * (injectable fetchImpl; no live network). Error-path tests use statuses the
 * adapter fails immediately on (401/403/404) so no retry backoff is slept.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  gcDueToIso,
  googleClassroomInstructional,
  mapGcCourse,
  mapGcCourseWork,
  mapGcMaterial,
  mapGcMaterialItem,
  mapGcSubmission,
} from "../instructional/google-classroom.js";
import { InstructionalError, type ConnectorContext } from "../instructional/contract.js";

const savedTopic = { value: undefined as string | undefined };
beforeEach(() => {
  savedTopic.value = process.env.GC_PUBSUB_TOPIC;
  delete process.env.GC_PUBSUB_TOPIC;
});
afterEach(() => {
  if (savedTopic.value === undefined) delete process.env.GC_PUBSUB_TOPIC;
  else process.env.GC_PUBSUB_TOPIC = savedTopic.value;
});

function fakeResponse(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
  } as unknown as Response;
}

type Handler = (url: string, init?: RequestInit) => Response;

function ctxWithFetch(handler: Handler, config: Record<string, unknown> = {}): ConnectorContext {
  return {
    tenantId: "t1",
    connectionId: "conn1",
    credentials: { accessToken: "tok" },
    config,
    fetchImpl: (async (url: any, init?: any) => handler(String(url), init)) as typeof fetch,
  };
}

// ── Pure mappers ───────────────────────────────────────────────────────────

describe("gcDueToIso", () => {
  it("combines dueDate + dueTime into a UTC ISO instant", () => {
    expect(gcDueToIso({ year: 2026, month: 8, day: 10 }, { hours: 14, minutes: 30 })).toBe(
      "2026-08-10T14:30:00.000Z",
    );
  });

  it("defaults a missing dueTime to end-of-day 23:59 UTC", () => {
    expect(gcDueToIso({ year: 2026, month: 8, day: 10 })).toBe("2026-08-10T23:59:00.000Z");
    expect(gcDueToIso({ year: 2026, month: 8, day: 10 }, {})).toBe("2026-08-10T23:59:00.000Z");
  });

  it("returns undefined without a complete due date", () => {
    expect(gcDueToIso(undefined, { hours: 10 })).toBeUndefined();
    expect(gcDueToIso({}, undefined)).toBeUndefined();
    expect(gcDueToIso({ year: 2026, month: 8 })).toBeUndefined();
  });
});

describe("mapGcCourse", () => {
  it("maps id/name/section/state/link and sanitizes text", () => {
    const course = mapGcCourse({
      id: 12345,
      name: "<b>Algebra</b> I",
      section: "Period 2",
      courseState: "ACTIVE",
      alternateLink: "https://classroom.google.com/c/abc",
      ownerId: 777,
      room: "B-12",
      creationTime: "2026-01-01T00:00:00Z",
      updateTime: "2026-02-01T00:00:00Z",
    });
    expect(course.externalId).toBe("12345");
    expect(course.name).toBe("Algebra I");
    expect(course.section).toBe("Period 2");
    expect(course.state).toBe("ACTIVE");
    expect(course.alternateUrl).toBe("https://classroom.google.com/c/abc");
    expect(course.ownerExternalId).toBe("777");
    expect(course.metadata).toMatchObject({ room: "B-12" });
  });

  it("maps unknown course states to UNKNOWN", () => {
    expect(mapGcCourse({ id: "c", name: "X", courseState: "SOMETHING_NEW" }).state).toBe("UNKNOWN");
  });
});

describe("mapGcMaterial — attachment variants", () => {
  it("driveFile WITH a readable title → READABLE, thumbnail preserved", () => {
    const att = mapGcMaterial(
      {
        driveFile: {
          driveFile: {
            id: "drive-abc",
            title: "Worksheet.pdf",
            alternateLink: "https://drive.google.com/file/d/drive-abc",
            thumbnailUrl: "https://lh3.googleusercontent.com/thumb1",
          },
          shareMode: "VIEW",
        },
      },
      0,
    );
    expect(att.kind).toBe("DRIVE_FILE");
    expect(att.externalRef).toBe("drive-abc");
    expect(att.title).toBe("Worksheet.pdf");
    expect(att.url).toBe("https://drive.google.com/file/d/drive-abc");
    expect(att.thumbnailUrl).toBe("https://lh3.googleusercontent.com/thumb1");
    expect(att.providerFileId).toBe("drive-abc");
    expect(att.accessState).toBe("READABLE");
  });

  it("driveFile WITHOUT a title → ACCESS_RESTRICTED, url preserved, thumbnail suppressed", () => {
    const att = mapGcMaterial(
      {
        driveFile: {
          driveFile: {
            id: "drive-restricted",
            alternateLink: "https://drive.google.com/file/d/drive-restricted",
            thumbnailUrl: "https://lh3.googleusercontent.com/should-not-leak",
          },
        },
      },
      0,
    );
    expect(att.accessState).toBe("ACCESS_RESTRICTED");
    expect(att.title).toBeUndefined();
    expect(att.url).toBe("https://drive.google.com/file/d/drive-restricted");
    expect(att.thumbnailUrl).toBeUndefined();
  });

  it("maps youtubeVideo, link, form, and unknown material shapes", () => {
    const yt = mapGcMaterial(
      { youtubeVideo: { id: "yt1", title: "Video", alternateLink: "https://youtube.com/watch?v=yt1", thumbnailUrl: "https://i.ytimg.com/yt1" } },
      0,
    );
    expect(yt).toMatchObject({ kind: "YOUTUBE", externalRef: "yt1", title: "Video", accessState: "READABLE" });

    const link = mapGcMaterial({ link: { url: "https://example.com/article", title: "Article" } }, 1);
    expect(link).toMatchObject({
      kind: "LINK",
      externalRef: "https://example.com/article",
      url: "https://example.com/article",
      accessState: "READABLE",
    });

    // A link whose URL fails safeUrl keeps the item but has no usable URL.
    const badLink = mapGcMaterial({ link: { url: "javascript:alert(1)", title: "Nope" } }, 2);
    expect(badLink.kind).toBe("LINK");
    expect(badLink.url).toBeUndefined();
    expect(badLink.externalRef).toBe("link-2");
    expect(badLink.accessState).toBe("UNKNOWN");

    const form = mapGcMaterial({ form: { formUrl: "https://docs.google.com/forms/d/f1", title: "Exit ticket" } }, 3);
    expect(form).toMatchObject({ kind: "FORM", externalRef: "https://docs.google.com/forms/d/f1", accessState: "READABLE" });

    const unknown = mapGcMaterial({ somethingNew: {} }, 4);
    expect(unknown).toMatchObject({ kind: "UNKNOWN", externalRef: "unknown-4", accessState: "UNKNOWN" });
  });
});

describe("mapGcCourseWork", () => {
  it("maps QUIZ and SHORT_ANSWER_QUESTION work types; unknown falls back to ASSIGNMENT", () => {
    expect(mapGcCourseWork({ id: "1", title: "Q", workType: "QUIZ" }).itemKind).toBe("QUIZ");
    expect(mapGcCourseWork({ id: "2", title: "Q", workType: "SHORT_ANSWER_QUESTION" }).itemKind).toBe("QUESTION");
    expect(mapGcCourseWork({ id: "3", title: "Q", workType: "MULTIPLE_CHOICE_QUESTION" }).itemKind).toBe("QUESTION");
    expect(mapGcCourseWork({ id: "4", title: "Q", workType: "SOMETHING" }).itemKind).toBe("ASSIGNMENT");
  });

  it("maps dueDate+dueTime into dueAt and omits it when absent", () => {
    const withDue = mapGcCourseWork({
      id: "1",
      title: "HW",
      workType: "ASSIGNMENT",
      dueDate: { year: 2026, month: 8, day: 12 },
      dueTime: { hours: 8, minutes: 0 },
    });
    expect(withDue.dueAt).toBe("2026-08-12T08:00:00.000Z");
    const withoutDue = mapGcCourseWork({ id: "2", title: "HW", workType: "ASSIGNMENT" });
    expect(withoutDue.dueAt).toBeUndefined();
  });

  it("maps INDIVIDUAL_STUDENTS assignee mode with stringified assignee ids", () => {
    const cw = mapGcCourseWork({
      id: "1",
      title: "HW",
      assigneeMode: "INDIVIDUAL_STUDENTS",
      individualStudentsOptions: { studentIds: [101, "s-202"] },
    });
    expect(cw.assigneeMode).toBe("INDIVIDUAL");
    expect(cw.assigneeExternalIds).toEqual(["101", "s-202"]);
    const all = mapGcCourseWork({ id: "2", title: "HW", assigneeMode: "ALL_STUDENTS" });
    expect(all.assigneeMode).toBe("ALL_LEARNERS");
    expect(all.assigneeExternalIds).toBeUndefined();
  });

  it("maps states, points, topic, materials, and publishedAt only for PUBLISHED", () => {
    const cw = mapGcCourseWork({
      id: "1",
      title: "<i>HW</i> 4",
      description: "<p>Show&nbsp;work</p>",
      state: "PUBLISHED",
      workType: "ASSIGNMENT",
      topicId: 9,
      maxPoints: 20,
      creatorUserId: 55,
      alternateLink: "https://classroom.google.com/c/x/a/1",
      creationTime: "2026-08-01T00:00:00Z",
      updateTime: "2026-08-02T00:00:00Z",
      materials: [{ link: { url: "https://example.com" } }],
    });
    expect(cw.title).toBe("HW 4");
    expect(cw.description).toBe("Show work");
    expect(cw.sourceState).toBe("PUBLISHED");
    expect(cw.publishedAt).toBe("2026-08-01T00:00:00Z");
    expect(cw.topicExternalId).toBe("9");
    expect(cw.maxPoints).toBe(20);
    expect(cw.creatorExternalId).toBe("55");
    expect(cw.attachments).toHaveLength(1);

    const draft = mapGcCourseWork({ id: "2", title: "Draft", state: "DRAFT", creationTime: "2026-08-01T00:00:00Z" });
    expect(draft.sourceState).toBe("DRAFT");
    expect(draft.publishedAt).toBeUndefined();
    expect(mapGcCourseWork({ id: "3", title: "Gone", state: "DELETED" }).sourceState).toBe("DELETED");
  });
});

describe("mapGcMaterialItem", () => {
  it("maps a courseWorkMaterial to a MATERIAL classwork item", () => {
    const item = mapGcMaterialItem({
      id: "m1",
      title: "Reading list",
      state: "PUBLISHED",
      topicId: "t1",
      creationTime: "2026-08-01T00:00:00Z",
      materials: [{ link: { url: "https://example.com/reading" } }],
    });
    expect(item.itemKind).toBe("MATERIAL");
    expect(item.externalId).toBe("m1");
    expect(item.title).toBe("Reading list");
    expect(item.sourceState).toBe("PUBLISHED");
    expect(item.topicExternalId).toBe("t1");
    expect(item.attachments).toHaveLength(1);
  });
});

describe("mapGcSubmission", () => {
  it("maps every submission state incl. RECLAIMED_BY_STUDENT → RECLAIMED", () => {
    const states: Array<[string, string]> = [
      ["NEW", "NEW"],
      ["CREATED", "CREATED"],
      ["TURNED_IN", "TURNED_IN"],
      ["RETURNED", "RETURNED"],
      ["RECLAIMED_BY_STUDENT", "RECLAIMED"],
      ["SOMETHING_ELSE", "NEW"],
    ];
    for (const [gc, canonical] of states) {
      expect(mapGcSubmission({ id: "s", courseWorkId: "cw", userId: "u", state: gc }).sourceState).toBe(canonical);
    }
  });

  it("maps late flag, grades, and submission attachments", () => {
    const sub = mapGcSubmission({
      id: "s1",
      courseWorkId: "cw1",
      userId: 42,
      state: "TURNED_IN",
      late: true,
      draftGrade: 7.5,
      assignedGrade: 8,
      updateTime: "2026-08-03T00:00:00Z",
      alternateLink: "https://classroom.google.com/sub/1",
      assignmentSubmission: { attachments: [{ link: { url: "https://example.com/answer" } }] },
    });
    expect(sub.learnerExternalId).toBe("42");
    expect(sub.late).toBe(true);
    expect(sub.draftGrade).toBe(7.5);
    expect(sub.assignedGrade).toBe(8);
    expect(sub.attachments).toHaveLength(1);
    // Absent flags stay absent — no fabricated false/0.
    const bare = mapGcSubmission({ id: "s2", courseWorkId: "cw", userId: "u", state: "NEW" });
    expect(bare.late).toBeUndefined();
    expect(bare.draftGrade).toBeUndefined();
    expect(bare.assignedGrade).toBeUndefined();
  });
});

// ── HTTP boundary (injected fetchImpl) ─────────────────────────────────────

describe("listCourses pagination", () => {
  it("returns page 1 with a nextCursor, then honours the cursor on page 2", async () => {
    const seen: string[] = [];
    const handler: Handler = (url) => {
      seen.push(url);
      if (url.includes("pageToken=p2")) {
        return fakeResponse(200, { courses: [{ id: "c2", name: "Geometry", courseState: "ACTIVE" }] });
      }
      return fakeResponse(200, {
        courses: [{ id: "c1", name: "Algebra", courseState: "ACTIVE" }],
        nextPageToken: "p2",
      });
    };
    const ctx = ctxWithFetch(handler);
    const page1 = await googleClassroomInstructional.listCourses(ctx);
    expect(page1.courses.map((c) => c.externalId)).toEqual(["c1"]);
    expect(page1.nextCursor).toBe("p2");
    const page2 = await googleClassroomInstructional.listCourses(ctx, "p2");
    expect(page2.courses.map((c) => c.externalId)).toEqual(["c2"]);
    expect(page2.nextCursor).toBeUndefined();
    expect(seen[1]).toContain("pageToken=p2");
  });
});

describe("pullCourseDelta", () => {
  it("merges courseWork (across pages) + courseWorkMaterials and maps topics", async () => {
    const handler: Handler = (url) => {
      if (url.includes("/topics")) {
        return fakeResponse(200, { topic: [{ topicId: "t1", name: "Unit 1", updateTime: "2026-08-01T00:00:00Z" }] });
      }
      if (url.includes("/courseWorkMaterials")) {
        return fakeResponse(200, {
          courseWorkMaterial: [{ id: "m1", title: "Notes", state: "PUBLISHED" }],
        });
      }
      if (url.includes("/courseWork")) {
        if (url.includes("pageToken=cw2")) {
          return fakeResponse(200, { courseWork: [{ id: "w2", title: "HW 2", state: "PUBLISHED" }] });
        }
        return fakeResponse(200, {
          courseWork: [{ id: "w1", title: "HW 1", state: "PUBLISHED" }],
          nextPageToken: "cw2",
        });
      }
      throw new Error(`unexpected url ${url}`);
    };
    const delta = await googleClassroomInstructional.pullCourseDelta(ctxWithFetch(handler), "c1");
    expect(delta.topics).toEqual([
      { externalId: "t1", title: "Unit 1", sourceUpdatedAt: "2026-08-01T00:00:00Z" },
    ]);
    expect(delta.classwork.map((w) => w.externalId).sort()).toEqual(["m1", "w1", "w2"]);
    expect(delta.classwork.find((w) => w.externalId === "m1")!.itemKind).toBe("MATERIAL");
    expect(delta.complete).toBe(true);
    expect(delta.nextCursor.updatedAfter).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("tolerates SCOPE_MISSING on topics and materials — classwork still returned, those lists empty", async () => {
    const handler: Handler = (url) => {
      if (url.includes("/topics")) {
        return fakeResponse(403, { error: { status: "PERMISSION_DENIED", message: "Request had insufficient authentication scopes." } });
      }
      if (url.includes("/courseWorkMaterials")) {
        return fakeResponse(403, "ACCESS_TOKEN_SCOPE_INSUFFICIENT");
      }
      if (url.includes("/courseWork")) {
        return fakeResponse(200, { courseWork: [{ id: "w1", title: "HW 1", state: "PUBLISHED" }] });
      }
      throw new Error(`unexpected url ${url}`);
    };
    const delta = await googleClassroomInstructional.pullCourseDelta(ctxWithFetch(handler), "c1");
    expect(delta.topics).toEqual([]);
    expect(delta.classwork.map((w) => w.externalId)).toEqual(["w1"]);
    expect(delta.complete).toBe(true);
  });

  it("does NOT swallow a scope error on courseWork itself (the primary read must fail loudly)", async () => {
    const handler: Handler = (url) => {
      if (url.includes("/courseWork")) return fakeResponse(403, "insufficient scopes");
      return fakeResponse(200, { topic: [] });
    };
    await expect(googleClassroomInstructional.pullCourseDelta(ctxWithFetch(handler), "c1")).rejects.toMatchObject({
      name: "InstructionalError",
      code: "SCOPE_MISSING",
    });
  });
});

describe("error mapping (immediate-fail statuses)", () => {
  it("401 → InstructionalError REAUTH_REQUIRED, never an empty success", async () => {
    const ctx = ctxWithFetch(() => fakeResponse(401, { error: "invalid token" }));
    await expect(googleClassroomInstructional.listCourses(ctx)).rejects.toMatchObject({
      name: "InstructionalError",
      code: "REAUTH_REQUIRED",
    });
  });

  it("missing access token → REAUTH_REQUIRED before any request is made", async () => {
    let called = false;
    const ctx: ConnectorContext = {
      tenantId: "t",
      connectionId: "c",
      credentials: {},
      config: {},
      fetchImpl: (async () => {
        called = true;
        return fakeResponse(200, {});
      }) as typeof fetch,
    };
    await expect(googleClassroomInstructional.listCourses(ctx)).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
    expect(called).toBe(false);
  });

  it("403 with a scope message → SCOPE_MISSING; plain 403 → NOT_FOUND (no existence leak)", async () => {
    const scoped = ctxWithFetch(() => fakeResponse(403, "PERMISSION_DENIED: insufficient scopes"));
    await expect(googleClassroomInstructional.listCourses(scoped)).rejects.toMatchObject({ code: "SCOPE_MISSING" });
    const plain = ctxWithFetch(() => fakeResponse(403, "PERMISSION_DENIED: caller not in course"));
    await expect(googleClassroomInstructional.listCourses(plain)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("404 → NOT_FOUND", async () => {
    const ctx = ctxWithFetch(() => fakeResponse(404, { error: "gone" }));
    await expect(googleClassroomInstructional.pullCourseDelta(ctx, "missing")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("probe reports ok:false with the mapped code instead of throwing", async () => {
    const ctx = ctxWithFetch(() => fakeResponse(401, {}));
    await expect(googleClassroomInstructional.probe(ctx)).resolves.toEqual({
      ok: false,
      reason: "REAUTH_REQUIRED",
    });
  });
});

describe("registerChangeFeed / deleteChangeFeed", () => {
  it("registers a COURSE_WORK_CHANGES feed against the configured Pub/Sub topic", async () => {
    let requestBody: any = null;
    const handler: Handler = (url, init) => {
      if (url.endsWith("/registrations") && init?.method === "POST") {
        requestBody = JSON.parse(String(init.body));
        return fakeResponse(200, { registrationId: "reg-1", expiryTime: "2026-08-12T00:00:00Z" });
      }
      throw new Error(`unexpected url ${url}`);
    };
    const ctx = ctxWithFetch(handler, { pubsubTopic: "projects/p/topics/classroom" });
    const reg = await googleClassroomInstructional.registerChangeFeed!(ctx, "course-9");
    expect(reg).toEqual({
      providerRegistrationId: "reg-1",
      feedType: "COURSE_WORK_CHANGES",
      externalCourseId: "course-9",
      expiresAt: "2026-08-12T00:00:00Z",
    });
    expect(requestBody.cloudPubsubTopic.topicName).toBe("projects/p/topics/classroom");
    expect(requestBody.feed.courseWorkChangesInfo.courseId).toBe("course-9");
  });

  it("throws NOT_SUPPORTED when no Pub/Sub topic is configured (config + env both unset)", async () => {
    const ctx = ctxWithFetch(() => fakeResponse(200, {}), {});
    await expect(googleClassroomInstructional.registerChangeFeed!(ctx, "course-9")).rejects.toMatchObject({
      code: "NOT_SUPPORTED",
    });
  });

  it("maps a 403 registration denial to SCOPE_MISSING", async () => {
    const ctx = ctxWithFetch(() => fakeResponse(403, "not eligible for this feed"), {
      pubsubTopic: "projects/p/topics/classroom",
    });
    await expect(googleClassroomInstructional.registerChangeFeed!(ctx, "course-9")).rejects.toMatchObject({
      code: "SCOPE_MISSING",
    });
  });

  it("deleteChangeFeed tolerates a 404 (already gone = idempotent success)", async () => {
    const ctx = ctxWithFetch(() => fakeResponse(404, {}));
    await expect(
      googleClassroomInstructional.deleteChangeFeed!(ctx, {
        providerRegistrationId: "reg-1",
        feedType: "COURSE_WORK_CHANGES",
        externalCourseId: "course-9",
      }),
    ).resolves.toBeUndefined();
  });

  it("deleteChangeFeed still surfaces a 401 as REAUTH_REQUIRED", async () => {
    const ctx = ctxWithFetch(() => fakeResponse(401, {}));
    await expect(
      googleClassroomInstructional.deleteChangeFeed!(ctx, {
        providerRegistrationId: "reg-1",
        feedType: "COURSE_WORK_CHANGES",
        externalCourseId: "course-9",
      }),
    ).rejects.toMatchObject({ code: "REAUTH_REQUIRED" });
  });
});
