import { describe, it, expect } from "vitest";
import {
  ROLES, ROLE_ACCESS, CAP_AREAS, NAV_PERMISSION, IMPERSONATION_ROLES,
  accessLevel, canSee, canManage, navKeysWithout, type PlatformRole,
} from "@/lib/rbac/roles";
import { platformRoleFromWire } from "@/lib/rbac/roles";
import { PLATFORM_NAV } from "@/components/nav/platform-admin-nav";
import { PLATFORM_ADMIN_ROLES } from "@aivo/security/platform";

const ROLE_IDS = Object.keys(ROLES) as PlatformRole[];
const NAV_KEYS = PLATFORM_NAV.flatMap((group) => group.items.map((item) => item.navKey));

/**
 * The access matrix in doc 03, asserted rather than described. Blank in the doc
 * means "no access"; `R` and `M` are the two access levels.
 */
const MATRIX: Record<string, Partial<Record<PlatformRole, "R" | "M">>> = {
  overview: { super: "R", devops: "R", finance: "R", sales: "R", marketing: "R", security: "R", support: "R", engineering: "R", care: "R" },
  // Notification feed (D-04): READ for every family. The console renders each
  // operator's OWN feed; mark-read/dismiss writes are operator-personal state
  // (admin-svc keys them to the caller's sub), not console-manage mutations,
  // so R is the correct level and the engineering manages-nothing invariant
  // holds.
  notifications: { super: "R", devops: "R", finance: "R", sales: "R", marketing: "R", security: "R", support: "R", engineering: "R", care: "R" },
  "system-health": { super: "M", devops: "M", engineering: "R" },
  jobs: { super: "M", devops: "M", engineering: "R" },
  tenants: { super: "M", finance: "R", sales: "M", marketing: "R", support: "R", care: "R" },
  provision: { super: "M", sales: "M" },
  pilots: { super: "M" },
  learners: { super: "M", security: "R", support: "R", care: "R" },
  billing: { super: "M", finance: "M", sales: "R" },
  subscriptions: { super: "M", finance: "M", sales: "R" },
  coupons: { super: "M", finance: "M", sales: "R" },
  seats: { super: "M", finance: "M", sales: "R" },
  padwaitlist: { super: "M", finance: "M", sales: "R" },
  "collaboration-limits": { super: "M", finance: "M", sales: "R" },
  security: { super: "M", security: "M" },
  "ai-governance": { super: "M", devops: "R", marketing: "R", security: "M", engineering: "R" },
  // Tutor Agent Operations (design program Phase 5): the 14-tutor agent
  // readiness/control matrix over tutor-svc's real ops API. Same seats as
  // ai-governance by design — pause/kill are trust-and-governance controls,
  // and tutor-svc re-authorizes every mutation (PLATFORM_ADMIN/service only).
  "tutor-ops": { super: "M", devops: "R", marketing: "R", security: "M", engineering: "R" },
  // C2C-003: the AIVO model-family readiness matrix (deployment stages,
  // serve posture, rollback targets). Read-only by contract — the registry
  // is mutated through model-serving's own gated APIs, so MANAGE exists
  // only for super. Visibility mirrors ai-governance: operators who debug
  // (devops/engineering), govern (security) and communicate model posture
  // (marketing) read it.
  "model-readiness": { super: "M", devops: "R", marketing: "R", security: "R", engineering: "R" },
  // ADR 0014 (board 1i): read-only operational health over generation/
  // readiness/sync. Manage exists only for super (there is nothing to manage
  // yet beyond seeing it early); operators who debug (devops/engineering) and
  // audit (security) read it.
  "generation-health": { super: "M", devops: "R", security: "R", engineering: "R" },
  compliance: { super: "M", finance: "R", security: "M" },
  audit: { super: "M", devops: "R", security: "M", engineering: "R" },
  // AIVO Focus Ops (Phase 19): cross-tenant Focus session/release health.
  // Manage (remote release / quarantine) is super-only — the backend ALSO
  // requires device:manage + a fresh `focus:release` step-up, so this row is
  // UX truth backed by a server wall. Debug (devops/engineering), audit
  // (security) and support families read the queues.
  "focus-ops": { super: "M", devops: "R", security: "R", support: "R", engineering: "R" },
  "feature-flags": { super: "M", devops: "M", engineering: "R" },
  "platform-config": { super: "M", devops: "R", security: "R", engineering: "R" },
  impersonation: { super: "M", security: "M", support: "M" },
  support: { super: "M", support: "M", care: "M" },
  content: { super: "M", marketing: "M" },
  "curriculum-mappings": { super: "M", marketing: "M" },
  "curriculum-ops": { super: "M" },
  emails: { super: "M", marketing: "R" },
  access: { super: "M" },
  exports: { super: "M", finance: "R", security: "M", support: "R" },
  // Classroom Sync fleet health — its own navKey per the command-center spec.
  // READ for every family (including super: the console is read-only
  // aggregates by contract), exactly the visibility it had while riding the
  // `settings` key — no role gained or lost access in the split.
  integrations: { super: "R", devops: "R", finance: "R", sales: "R", marketing: "R", security: "R", support: "R", engineering: "R", care: "R" },
  // Intelligence Operations (design handoff). Coarse console access: super
  // is the design's Platform Admin (manage everywhere); security carries the
  // Legal/Compliance seat (manage on licences + alerts/audit, read
  // elsewhere); devops/engineering are the read-only Auditor seat. The
  // finer per-capability table (who may publish vs approve datasets vs throw
  // the kill switch) lives in lib/rbac/intel.ts with its own test.
  "intel-overview": { super: "M", devops: "R", security: "R", engineering: "R" },
  "intel-sources": { super: "M", devops: "R", security: "R", engineering: "R" },
  "intel-sync": { super: "M", devops: "R", security: "R", engineering: "R" },
  "intel-review": { super: "M", devops: "R", security: "R", engineering: "R" },
  "intel-coverage": { super: "M", devops: "R", security: "R", engineering: "R" },
  "intel-licenses": { super: "M", devops: "R", security: "M", engineering: "R" },
  "intel-policy": { super: "M", devops: "R", security: "R", engineering: "R" },
  "intel-alerts": { super: "M", devops: "R", security: "M", engineering: "R" },
  // Model Operations (EduCore Production spec 02). Coarse console access:
  // super is the Platform Administrator (manage all 13); devops is the ML
  // Platform Engineer seat (manage campaigns + capacity, read the rest);
  // security carries the Legal & Compliance / Responsible AI / Security
  // Reviewer seats (manage candidates + evaluations + incidents, read the
  // rest); finance is FinOps (manage cost guardrails on capacity, read the
  // overview); engineering is the Read-Only Auditor (read everything);
  // support/care are the Support Operator (read overview + tutors +
  // incidents); sales/marketing have NO access. The finer capability table
  // lives in lib/rbac/model-ops.ts with its own test.
  "model-ops-overview": { super: "M", devops: "R", finance: "R", security: "R", support: "R", engineering: "R", care: "R" },
  "model-ops-candidates": { super: "M", devops: "R", security: "M", engineering: "R" },
  "model-ops-bakeoffs": { super: "M", devops: "R", security: "R", engineering: "R" },
  "model-ops-datasets": { super: "M", devops: "R", security: "R", engineering: "R" },
  "model-ops-campaigns": { super: "M", devops: "M", security: "R", engineering: "R" },
  "model-ops-evals": { super: "M", devops: "R", security: "M", engineering: "R" },
  "model-ops-artifacts": { super: "M", devops: "R", security: "R", engineering: "R" },
  "model-ops-deployments": { super: "M", devops: "R", security: "R", engineering: "R" },
  "model-ops-tutors": { super: "M", devops: "R", security: "R", support: "R", engineering: "R", care: "R" },
  "model-ops-routing": { super: "M", devops: "R", security: "R", engineering: "R" },
  "model-ops-capacity": { super: "M", devops: "M", finance: "M", security: "R", engineering: "R" },
  "model-ops-incidents": { super: "M", devops: "R", security: "M", support: "R", engineering: "R", care: "R" },
  "model-ops-audit": { super: "M", devops: "R", security: "R", engineering: "R" },
};

describe("nine platform role families (doc 03)", () => {
  it("declares exactly the nine families with a badge colour each", () => {
    expect(ROLE_IDS.sort()).toEqual(
      ["care", "devops", "engineering", "finance", "marketing", "sales", "security", "super", "support"],
    );
    for (const id of ROLE_IDS) {
      expect(ROLES[id].color, `${id} has no badge colour`).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(ROLES[id].label.length).toBeGreaterThan(0);
    }
  });

  it("matches the published access matrix, console by console and role by role", () => {
    const mismatches: string[] = [];
    for (const [navKey, row] of Object.entries(MATRIX)) {
      for (const role of ROLE_IDS) {
        const expected = row[role] === "M" ? "manage" : row[role] === "R" ? "read" : null;
        const actual = accessLevel(role, navKey);
        if (actual !== expected) mismatches.push(`${navKey} × ${role}: expected ${expected}, got ${actual}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it("covers every navigable console — no console outside the matrix", () => {
    // A console the matrix does not mention would be reachable or hidden by
    // accident rather than by decision.
    expect(NAV_KEYS.filter((key) => key !== "settings" && !(key in MATRIX))).toEqual([]);
    expect(Object.keys(MATRIX).filter((key) => !NAV_KEYS.includes(key))).toEqual([]);
  });

  it("gives every console a server permission to gate on", () => {
    expect(NAV_KEYS.filter((key) => !NAV_PERMISSION[key])).toEqual([]);
  });

  it("lets every role reach Settings and nothing it wasn't granted", () => {
    for (const role of ROLE_IDS) {
      expect(canManage(role, "settings")).toBe(true);
      expect(canSee(role, "a-console-that-does-not-exist")).toBe(false);
    }
  });
});

describe("Customer Care is Support without impersonation", () => {
  it("never grants care access to the impersonation console", () => {
    expect(canSee("care", "impersonation")).toBe(false);
    expect(IMPERSONATION_ROLES).not.toContain("care");
  });

  it("keeps the impersonation roster to the three families that may act as a user", () => {
    expect([...IMPERSONATION_ROLES].sort()).toEqual(["security", "super", "support"]);
    for (const role of ROLE_IDS) {
      expect(canSee(role, "impersonation")).toBe(IMPERSONATION_ROLES.includes(role));
    }
  });

  it("still lets care do its job — support cases plus the metadata to work them", () => {
    expect(canManage("care", "support")).toBe(true);
    expect(canSee("care", "tenants")).toBe(true);
    expect(canSee("care", "learners")).toBe(true);
  });
});

describe("Engineering manages nothing by default", () => {
  it("holds read on the operational consoles and manage on none", () => {
    const manages = Object.entries(ROLE_ACCESS.engineering)
      .filter(([, level]) => level === "manage")
      .map(([key]) => key);
    expect(manages).toEqual([]);
    for (const key of ["system-health", "jobs", "feature-flags", "ai-governance", "audit", "platform-config"]) {
      expect(accessLevel("engineering", key)).toBe("read");
    }
  });

  it("does not inherit Security & Trust authority", () => {
    // The bug this split exists to fix: ENGINEERING used to map onto the
    // `security` family, which manages security ops, compliance, the audit
    // trail and impersonation.
    for (const key of ["security", "compliance", "impersonation"]) {
      expect(canSee("engineering", key)).toBe(false);
    }
  });
});

describe("wire role → UX family", () => {
  it("maps every role the control plane admits, and only those", () => {
    for (const wire of PLATFORM_ADMIN_ROLES) {
      expect(platformRoleFromWire(String(wire)), `${wire} has no UX family`).not.toBeNull();
    }
    expect(platformRoleFromWire("ENGINEERING")).toBe("engineering");
    expect(platformRoleFromWire("CUSTOMER_CARE")).toBe("care");
    expect(platformRoleFromWire("SUPPORT")).toBe("support");
    expect(platformRoleFromWire("PLATFORM_ADMIN")).toBe("super");
  });

  it("returns nothing for a role it does not know", () => {
    // The old fallback returned "support" — support manage plus impersonation
    // for any role this map had not been taught about.
    expect(platformRoleFromWire("DISTRICT_ADMIN")).toBeNull();
    expect(platformRoleFromWire("SOMETHING_NEW")).toBeNull();
    expect(platformRoleFromWire("")).toBeNull();
  });
});

describe("narrowed-access chrome has something to say", () => {
  it("can name the consoles a role does not hold", () => {
    const missing = navKeysWithout("finance", NAV_KEYS);
    expect(missing).toContain("impersonation");
    expect(missing).toContain("security");
    expect(missing).not.toContain("billing");
    expect(navKeysWithout("super", NAV_KEYS)).toEqual([]);
  });
});

describe("capability areas cover the whole console set", () => {
  it("assigns every console to exactly one area", () => {
    const assigned = CAP_AREAS.flatMap((area) => area.keys);
    expect(assigned.filter((key) => !NAV_KEYS.includes(key))).toEqual([]);
    expect(NAV_KEYS.filter((key) => key !== "settings" && !assigned.includes(key))).toEqual([]);
    expect(assigned.length).toBe(new Set(assigned).size);
  });
});
