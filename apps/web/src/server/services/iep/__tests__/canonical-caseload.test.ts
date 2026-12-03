import { describe, it, expect, vi } from "vitest";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { narrowToCanonicalCaseload, type CanonicalCaseloadDeps } from "../canonical-caseload";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const learners = [{ id: "liam" }, { id: "maya" }, { id: "noah" }];

const deps = (enabled: boolean, caseload: string[] | Error): CanonicalCaseloadDeps => ({
  canonicalEnabled: vi.fn(async () => enabled),
  caseloadLearnerIds: vi.fn(async () => {
    if (caseload instanceof Error) throw caseload;
    return new Set(caseload);
  }),
});

describe("narrowToCanonicalCaseload (authorable learners on a canonical-IEP tenant)", () => {
  it("a teacher on a cut-over tenant sees only learners they are the active case manager for", async () => {
    const d = deps(true, ["maya"]);
    expect(await narrowToCanonicalCaseload(teacher, learners, d)).toEqual([{ id: "maya" }]);
    expect(d.caseloadLearnerIds).toHaveBeenCalledWith(teacher);
  });

  it("a teacher with no canonical caseload sees nobody", async () => {
    expect(await narrowToCanonicalCaseload(teacher, learners, deps(true, []))).toEqual([]);
  });

  it("a tenant that has not cut over keeps the existing roster and never asks iep-svc", async () => {
    const d = deps(false, []);
    expect(await narrowToCanonicalCaseload(teacher, learners, d)).toEqual(learners);
    expect(d.caseloadLearnerIds).not.toHaveBeenCalled();
  });

  it("admins keep the tenant-wide list", async () => {
    const d = deps(true, []);
    expect(await narrowToCanonicalCaseload(admin, learners, d)).toEqual(learners);
    expect(d.canonicalEnabled).not.toHaveBeenCalled();
  });

  it("fails closed when the caseload cannot be read", async () => {
    await expect(narrowToCanonicalCaseload(teacher, learners, deps(true, new Error("iep-svc down")))).rejects.toThrow("iep-svc down");
  });
});
