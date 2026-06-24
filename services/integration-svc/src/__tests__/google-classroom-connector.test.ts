import { describe, it, expect } from "vitest";
import {
  buildSnapshot,
  mapGoogleMember,
  extractGoogleClassroom,
  GC_SCHOOL_SOURCED_ID,
} from "../connectors/google_classroom/index.js";

describe("google_classroom: pure mapping", () => {
  it("maps a course + members into the canonical snapshot", () => {
    const snap = buildSnapshot(
      [{ id: "c1", name: "Algebra", section: "P1" }],
      {
        c1: {
          teachers: [{ userId: "t1", profile: { name: { givenName: "Ada", familyName: "Lovelace" }, emailAddress: "ada@school.edu" } }],
          students: [{ userId: "s1", profile: { name: { fullName: "Sam Student" }, emailAddress: "sam@school.edu" } }],
        },
      },
    );
    expect(snap.provider).toBe("google_classroom");
    expect(snap.orgs).toHaveLength(1);
    expect(snap.orgs[0].sourcedId).toBe(GC_SCHOOL_SOURCED_ID);
    expect(snap.classes).toHaveLength(1);
    expect(snap.classes[0].sourcedId).toBe("c1");
    expect(snap.classes[0].title).toBe("Algebra · P1");
    expect(snap.users).toHaveLength(2);
    expect(snap.enrollments).toHaveLength(2);
    const teacher = snap.users.find((u) => u.sourcedId === "t1")!;
    expect(teacher.primaryRole).toBe("teacher");
    expect(teacher.email).toBe("ada@school.edu");
  });

  it("splits a fullName when given/family are absent", () => {
    const { user } = mapGoogleMember({ userId: "x", profile: { name: { fullName: "Grace Hopper" } } }, "c1", "student");
    expect(user.givenName).toBe("Grace");
    expect(user.familyName).toBe("Hopper");
  });

  it("dedups a teacher who appears in multiple courses (one user, many enrollments)", () => {
    const t = { userId: "t1", profile: { name: { fullName: "Ada L" }, emailAddress: "ada@s.edu" } };
    const snap = buildSnapshot(
      [{ id: "c1", name: "Algebra" }, { id: "c2", name: "Geometry" }],
      { c1: { teachers: [t], students: [] }, c2: { teachers: [t], students: [] } },
    );
    expect(snap.users.filter((u) => u.sourcedId === "t1")).toHaveLength(1);
    expect(snap.enrollments.filter((e) => e.userSourcedId === "t1")).toHaveLength(2);
  });
});

describe("google_classroom: paginated extract (injectable fetch)", () => {
  it("follows nextPageToken across courses and fetches per-course members", async () => {
    const json = (data: any) => Promise.resolve({ ok: true, status: 200, json: async () => data } as Response);
    const fakeFetch = ((url: string) => {
      if (url.includes("/courses?") || url.includes("/courses&") || (url.includes("/courses") && !url.includes("/courses/"))) {
        if (url.includes("pageToken=p2")) return json({ courses: [{ id: "c2", name: "Geometry" }] });
        return json({ courses: [{ id: "c1", name: "Algebra" }], nextPageToken: "p2" });
      }
      if (url.includes("/courses/c1/teachers")) return json({ teachers: [{ userId: "t1", profile: { name: { fullName: "Ada L" } } }] });
      if (url.includes("/courses/c1/students")) return json({ students: [{ userId: "s1", profile: { name: { fullName: "Sam S" } } }, { userId: "s2", profile: { name: { fullName: "Sky S" } } }] });
      if (url.includes("/courses/c2/teachers")) return json({ teachers: [{ userId: "t1", profile: { name: { fullName: "Ada L" } } }] });
      if (url.includes("/courses/c2/students")) return json({ students: [{ userId: "s3", profile: { name: { fullName: "Sol S" } } }] });
      throw new Error(`unexpected url ${url}`);
    }) as unknown as typeof fetch;

    const snap = await extractGoogleClassroom({ accessToken: "fake" }, fakeFetch);
    expect(snap.classes.map((c) => c.sourcedId).sort()).toEqual(["c1", "c2"]);
    // unique users: t1, s1, s2, s3
    expect(snap.users).toHaveLength(4);
    // enrollments: t1@c1, s1@c1, s2@c1, t1@c2, s3@c2 = 5
    expect(snap.enrollments).toHaveLength(5);
  });

  it("throws a re-auth error on 401", async () => {
    const fakeFetch = (() => Promise.resolve({ ok: false, status: 401, json: async () => ({}) } as Response)) as unknown as typeof fetch;
    await expect(extractGoogleClassroom({ accessToken: "expired" }, fakeFetch)).rejects.toThrow(/Re-authorize/);
  });
});
