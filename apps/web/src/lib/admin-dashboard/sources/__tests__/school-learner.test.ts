import { describe, expect, it, vi, beforeEach } from "vitest";
import { getSchoolLearner } from "../school-learner";
import type { SessionData } from "@/lib/auth/session";

vi.mock("@/lib/admin-dashboard/sources/server", () => ({ readService: vi.fn() }));
import { readService } from "@/lib/admin-dashboard/sources/server";

const mocked = vi.mocked(readService);

/** DISTINCT ids for tenant and campus (school-scope canonicalization). */
const TENANT = "aaaa0000-1111-4222-8333-00000000a1b2";
const CAMPUS = "bbbb0000-1111-4222-8333-00000000c3d4";

const SESSION = {
  role: "school_admin",
  tenantId: TENANT,
  schoolId: CAMPUS,
  availableSchoolIds: [CAMPUS],
  accessToken: "header.payload.signature",
} as unknown as SessionData;

const DETAIL = {
  kind: "ok" as const,
  body: {
    school: { id: CAMPUS, name: "Cedar Park Elementary" },
    learner: {
      id: "MG-03996",
      name: "Imani B.",
      gradeLevel: "4",
      schoolId: CAMPUS,
    },
  },
  status: 200,
  requestId: "req-1",
  traceId: "trace-1",
  durationMs: 12,
};

/** Out of campus scope / no such learner: identity-svc answers 404. */
const NOT_IN_SCOPE = {
  kind: "failed" as const,
  state: "not_configured" as const,
  reasonCode: "capability_missing" as const,
  retryable: false,
  requestId: "req-2",
  traceId: "trace-2",
  supportReference: "AIVO-7F2A",
  status: 404,
};

beforeEach(() => mocked.mockReset());

describe("getSchoolLearner (server source)", () => {
  it("reads ONE campus-pinned detail through readService, never a roster download", async () => {
    mocked.mockResolvedValueOnce(DETAIL as never);
    await getSchoolLearner(SESSION, CAMPUS, "MG-03996", "school_admin");
    // Service key, path, and the session must all be passed explicitly: a
    // server fetch has no cookie jar and no origin to resolve a relative URL.
    expect(mocked).toHaveBeenCalledTimes(1);
    expect(mocked).toHaveBeenCalledWith(
      "identity",
      `/api/school/learners/MG-03996?schoolId=${CAMPUS}`,
      SESSION,
    );
  });

  it("propagates a failed read with its transport facts", async () => {
    mocked.mockResolvedValueOnce({
      kind: "failed",
      state: "unavailable",
      reasonCode: "upstream_5xx",
      retryable: true,
      supportReference: "AIVO-1234",
      status: 502,
    } as never);
    const read = await getSchoolLearner(SESSION, CAMPUS, "MG-03996", "school_admin");
    expect(read.status).toBe("failed");
    if (read.status !== "failed") return;
    expect(read.reasonCode).toBe("upstream_5xx");
    expect(read.retryable).toBe(true);
    expect(read.supportReference).toBe("AIVO-1234");
  });

  it("treats a learner outside the campus as not found, never forbidden", async () => {
    // identity-svc pins tenant + campus server-side and answers 404 for a
    // learner outside the caller's scope — indistinguishable, by design,
    // from a learner that does not exist.
    mocked.mockResolvedValueOnce(NOT_IN_SCOPE as never);
    const read = await getSchoolLearner(SESSION, CAMPUS, "MG-99999", "sped_lead");
    expect(read.status).toBe("notFound");
  });

  it("gates special-education sections by role before attempting a read", async () => {
    mocked.mockResolvedValueOnce(DETAIL as never);
    const read = await getSchoolLearner(SESSION, CAMPUS, "MG-03996", "school_admin");
    if (read.status !== "ok") throw new Error("expected ok");
    const iep = read.data.sections.find((s) => s.key === "iep");
    expect(iep?.availability.kind).toBe("restricted");
    // A principal must not learn whether IEP data exists for this learner.
    expect(JSON.stringify(iep?.availability)).not.toContain("iep-svc");
  });

  it("names the contract gap for a role that may read the section", async () => {
    mocked.mockResolvedValueOnce(DETAIL as never);
    const read = await getSchoolLearner(SESSION, CAMPUS, "MG-03996", "sped_lead");
    if (read.status !== "ok") throw new Error("expected ok");
    const iep = read.data.sections.find((s) => s.key === "iep");
    expect(iep?.availability.kind).toBe("notContracted");
  });

  it("distinguishes an unserved projection from a failed read", async () => {
    mocked.mockResolvedValueOnce(DETAIL as never);
    const read = await getSchoolLearner(SESSION, CAMPUS, "MG-03996", "sped_lead");
    if (read.status !== "ok") throw new Error("expected ok");
    const enrollment = read.data.sections.find((s) => s.key === "enrollment");
    const profile = read.data.sections.find((s) => s.key === "profile");
    // The record answered but carries no enrollment projection (C-2 shape
    // gap); the profile has no endpoint at all (C-3). Both are contract
    // gaps — never incidents, never retry theatre.
    expect(enrollment?.availability.kind).toBe("notContracted");
    expect(profile?.availability.kind).toBe("notContracted");
  });

  it("fills enrollment for real once the C-2 projection answers", async () => {
    mocked.mockResolvedValueOnce({
      ...DETAIL,
      body: {
        school: { id: CAMPUS, name: "Cedar Park Elementary" },
        learner: {
          id: "MG-03996",
          name: "Imani B.",
          gradeLevel: "4",
          schoolId: CAMPUS,
          enrollment: { state: "enrolled", since: "2025-08-12" },
          homeroom: { name: "4B" },
        },
      },
    } as never);
    const read = await getSchoolLearner(SESSION, CAMPUS, "MG-03996", "school_admin");
    if (read.status !== "ok") throw new Error("expected ok");
    const enrollment = read.data.sections.find((s) => s.key === "enrollment");
    expect(enrollment?.availability.kind).toBe("ready");
    expect(enrollment?.rows.find((r) => r.key === "state")?.value).toBe("enrolled");
    expect(enrollment?.rows.find((r) => r.key === "homeroom")?.value).toBe("4B");
  });

  it("always returns the summary section with the external id and the campus NAME", async () => {
    mocked.mockResolvedValueOnce(DETAIL as never);
    const read = await getSchoolLearner(SESSION, CAMPUS, "MG-03996", "school_admin");
    if (read.status !== "ok") throw new Error("expected ok");
    const summary = read.data.sections.find((s) => s.key === "summary");
    expect(summary?.availability.kind).toBe("ready");
    expect(summary?.rows.find((r) => r.key === "learnerId")?.value).toBe("MG-03996");
    // A campus is displayed by NAME, never as an internal id.
    expect(summary?.rows.find((r) => r.key === "campus")?.value).toBe("Cedar Park Elementary");
    expect(read.data.schoolName).toBe("Cedar Park Elementary");
  });
});
