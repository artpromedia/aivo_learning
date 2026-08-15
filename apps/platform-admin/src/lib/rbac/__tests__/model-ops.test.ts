import { describe, expect, it } from "vitest";
import {
  MODEL_OPS_NAV_KEYS,
  canModelOps,
  modelOpsRoleFor,
  requiresCaption,
  type ModelOpsCapability,
  type ModelOpsRole,
} from "../model-ops";
import { ROLE_ACCESS, NAV_PERMISSION, type PlatformRole } from "../roles";

/**
 * Model Operations RBAC (EduCore Production spec 02). Pins the capability
 * table row for row, the privilege-conservative family→model-ops-role
 * mapping (specialist seats stay unminted — no wire roles invented), and
 * the coarse console wiring for all 13 navKeys.
 */

const ALL_ROLES: ModelOpsRole[] = [
  "platform-admin", "ml-platform-engineer", "data-steward", "legal-compliance",
  "rai-reviewer", "release-approver", "security-reviewer", "finops-reviewer", "auditor",
];

const CAPS: ModelOpsCapability[] = [
  "candidate.decide", "dataset.approve", "campaign.launch", "eval.signoff",
  "release.approve", "routing.apply", "killswitch.throw", "audit.read",
];

describe("model-ops capability table (spec 02)", () => {
  it("platform-admin holds every capability", () => {
    for (const cap of CAPS) expect(canModelOps("platform-admin", cap), cap).toBe(true);
  });

  it("auditor holds only audit.read — sees everything, mutates nothing", () => {
    for (const cap of CAPS) {
      expect(canModelOps("auditor", cap), cap).toBe(cap === "audit.read");
    }
  });

  it("transcribes the design rows exactly", () => {
    const expectRoles = (cap: ModelOpsCapability, roles: ModelOpsRole[]) => {
      for (const role of ALL_ROLES) {
        expect(canModelOps(role, cap), `${cap} / ${role}`).toBe(roles.includes(role));
      }
    };
    expectRoles("candidate.decide", ["platform-admin", "legal-compliance", "security-reviewer"]);
    expectRoles("dataset.approve", ["platform-admin", "data-steward"]);
    expectRoles("campaign.launch", ["platform-admin", "ml-platform-engineer"]);
    expectRoles("eval.signoff", ["platform-admin", "rai-reviewer"]);
    expectRoles("release.approve", ["platform-admin", "release-approver"]);
    expectRoles("routing.apply", ["platform-admin", "ml-platform-engineer"]);
    expectRoles("killswitch.throw", ["platform-admin", "ml-platform-engineer", "release-approver"]);
    expectRoles("audit.read", ALL_ROLES);
  });

  it("names the required roles in the disabled-control caption", () => {
    expect(requiresCaption("release.approve")).toBe(
      "Requires: Platform Administrator, Release Approver",
    );
    expect(requiresCaption("killswitch.throw")).toBe(
      "Requires: Platform Administrator, ML Platform Engineer, Release Approver",
    );
  });
});

describe("family → model-ops role mapping (privilege-conservative)", () => {
  it("maps the families the design names", () => {
    expect(modelOpsRoleFor("super")).toBe("platform-admin");
    expect(modelOpsRoleFor("devops")).toBe("ml-platform-engineer");
    expect(modelOpsRoleFor("security")).toBe("legal-compliance");
    expect(modelOpsRoleFor("finance")).toBe("finops-reviewer");
  });

  it("every other family lands on the read-only Auditor seat", () => {
    const others: PlatformRole[] = ["engineering", "support", "care", "sales", "marketing"];
    for (const family of others) expect(modelOpsRoleFor(family), family).toBe("auditor");
  });

  it("no family inherits the unminted specialist seats", () => {
    // Data Steward, Responsible AI Reviewer, Release Approver and Security
    // Reviewer have NO wire role yet — dataset approval, eval sign-off and
    // release approval resolve to super only until identity mints them.
    const specialist: ModelOpsRole[] = [
      "data-steward", "rai-reviewer", "release-approver", "security-reviewer",
    ];
    const families: PlatformRole[] = [
      "super", "devops", "finance", "sales", "marketing", "security", "support", "engineering", "care",
    ];
    for (const family of families) {
      expect(specialist.includes(modelOpsRoleFor(family)), family).toBe(false);
    }
  });
});

describe("model-ops console wiring (spec 02 matrix)", () => {
  it("every model-ops navKey has a server permission and a super manage grant", () => {
    expect(MODEL_OPS_NAV_KEYS).toHaveLength(13);
    for (const key of MODEL_OPS_NAV_KEYS) {
      expect(NAV_PERMISSION[key], key).toBeTruthy();
      expect(ROLE_ACCESS.super[key], key).toBe("manage");
    }
  });

  it("devops manages exactly campaigns + capacity, reads the rest", () => {
    for (const key of MODEL_OPS_NAV_KEYS) {
      const expected = key === "model-ops-campaigns" || key === "model-ops-capacity" ? "manage" : "read";
      expect(ROLE_ACCESS.devops[key], key).toBe(expected);
    }
  });

  it("security manages exactly candidates + evaluations + incidents, reads the rest", () => {
    for (const key of MODEL_OPS_NAV_KEYS) {
      const manage = ["model-ops-candidates", "model-ops-evals", "model-ops-incidents"].includes(key);
      expect(ROLE_ACCESS.security[key], key).toBe(manage ? "manage" : "read");
    }
  });

  it("engineering reads everything and manages nothing", () => {
    for (const key of MODEL_OPS_NAV_KEYS) {
      expect(ROLE_ACCESS.engineering[key], key).toBe("read");
    }
  });

  it("finance manages the cost guardrails and reads the overview only", () => {
    expect(ROLE_ACCESS.finance["model-ops-capacity"]).toBe("manage");
    expect(ROLE_ACCESS.finance["model-ops-overview"]).toBe("read");
    for (const key of MODEL_OPS_NAV_KEYS) {
      if (key === "model-ops-capacity" || key === "model-ops-overview") continue;
      expect(ROLE_ACCESS.finance[key], key).toBeUndefined();
    }
  });

  it("support and care read exactly overview + tutors + incidents", () => {
    const visible = ["model-ops-overview", "model-ops-tutors", "model-ops-incidents"];
    for (const family of ["support", "care"] as const) {
      for (const key of MODEL_OPS_NAV_KEYS) {
        expect(ROLE_ACCESS[family][key], `${family}/${key}`).toBe(
          visible.includes(key) ? "read" : undefined,
        );
      }
    }
  });

  it("sales and marketing have no model-ops access at all", () => {
    for (const family of ["sales", "marketing"] as const) {
      for (const key of MODEL_OPS_NAV_KEYS) {
        expect(ROLE_ACCESS[family][key], `${family}/${key}`).toBeUndefined();
      }
    }
  });
});
