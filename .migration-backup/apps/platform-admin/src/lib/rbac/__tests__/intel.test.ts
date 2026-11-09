import { describe, expect, it } from "vitest";
import {
  canIntel,
  intelRoleFor,
  requiresCaption,
  INTEL_NAV_KEYS,
  type IntelCapability,
  type IntelRole,
} from "../intel";
import { ROLE_ACCESS, NAV_PERMISSION, type PlatformRole } from "../roles";

/**
 * Intelligence Operations RBAC (design handoff). Pins the design's
 * capability table row for row, the privilege-conservative family→intel-role
 * mapping, and the coarse console wiring (every intel navKey present in
 * ROLE_ACCESS for the seats that may see it + a server permission to gate on).
 */

const CAPS: IntelCapability[] = [
  "source.manage", "sync.operate", "review.decide", "version.publish",
  "license.decide", "mlops.operate", "governance.approve", "killswitch.throw",
];

describe("intel capability table (design RBAC matrix)", () => {
  it("platform-admin holds every capability", () => {
    for (const cap of CAPS) expect(canIntel("platform-admin", cap), cap).toBe(true);
  });

  it("auditor holds none — sees everything, mutates nothing", () => {
    for (const cap of CAPS) expect(canIntel("auditor", cap), cap).toBe(false);
  });

  it("transcribes the design rows exactly", () => {
    const expectRoles = (cap: IntelCapability, roles: IntelRole[]) => {
      const all: IntelRole[] = [
        "platform-admin", "curriculum-ops-manager", "curriculum-reviewer",
        "legal-compliance", "ml-platform-engineer", "rai-reviewer", "auditor",
      ];
      for (const role of all) {
        expect(canIntel(role, cap), `${cap} / ${role}`).toBe(roles.includes(role));
      }
    };
    expectRoles("source.manage", ["platform-admin", "curriculum-ops-manager"]);
    expectRoles("sync.operate", ["platform-admin", "curriculum-ops-manager"]);
    expectRoles("review.decide", ["platform-admin", "curriculum-ops-manager", "curriculum-reviewer"]);
    expectRoles("version.publish", ["platform-admin", "curriculum-ops-manager"]);
    expectRoles("license.decide", ["platform-admin", "legal-compliance"]);
    expectRoles("mlops.operate", ["platform-admin", "ml-platform-engineer"]);
    expectRoles("governance.approve", ["platform-admin", "rai-reviewer"]);
    expectRoles("killswitch.throw", ["platform-admin", "ml-platform-engineer", "rai-reviewer"]);
  });

  it("names the required roles in the disabled-control caption", () => {
    expect(requiresCaption("killswitch.throw")).toBe(
      "Requires: Platform Admin, ML Platform Engineer, Responsible AI Reviewer",
    );
  });
});

describe("family → intel role mapping (privilege-conservative)", () => {
  it("maps super to Platform Admin and security to Legal/Compliance", () => {
    expect(intelRoleFor("super")).toBe("platform-admin");
    expect(intelRoleFor("security")).toBe("legal-compliance");
  });

  it("every other family lands on the read-only Auditor seat", () => {
    const others: PlatformRole[] = ["devops", "engineering", "finance", "sales", "marketing", "support", "care"];
    for (const family of others) expect(intelRoleFor(family), family).toBe("auditor");
  });

  it("no family inherits the unminted specialist seats", () => {
    const specialist: IntelRole[] = [
      "curriculum-ops-manager", "curriculum-reviewer", "ml-platform-engineer", "rai-reviewer",
    ];
    const families: PlatformRole[] = [
      "super", "devops", "finance", "sales", "marketing", "security", "support", "engineering", "care",
    ];
    for (const family of families) {
      expect(specialist.includes(intelRoleFor(family)), family).toBe(false);
    }
  });
});

describe("intel console wiring", () => {
  it("every intel navKey has a server permission and a super grant", () => {
    for (const key of INTEL_NAV_KEYS) {
      expect(NAV_PERMISSION[key], key).toBeTruthy();
      expect(ROLE_ACCESS.super[key], key).toBe("manage");
    }
  });

  it("families mapped to Auditor get at most read on intel consoles", () => {
    const readers: PlatformRole[] = ["devops", "engineering"];
    for (const family of readers) {
      for (const key of INTEL_NAV_KEYS) {
        expect(ROLE_ACCESS[family][key], `${family}/${key}`).toBe("read");
      }
    }
  });

  it("families with no intel mapping see no intel console", () => {
    const excluded: PlatformRole[] = ["finance", "sales", "marketing", "support", "care"];
    for (const family of excluded) {
      for (const key of INTEL_NAV_KEYS) {
        expect(ROLE_ACCESS[family][key], `${family}/${key}`).toBeUndefined();
      }
    }
  });
});
