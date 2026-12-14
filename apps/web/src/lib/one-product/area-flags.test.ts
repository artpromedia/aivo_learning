import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import {
  oneProductAccessEnabled,
  oneProductEducatorEnabled,
  oneProductFamilyEnabled,
  oneProductIepEnabled,
  oneProductPublicSiteEnabled,
} from "./area-flags";

const f = vi.hoisted(() => ({ session: vi.fn(), flags: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ getSession: f.session }));
vi.mock("@/server/services/tenant-flags", () => ({ resolveWebTenantFlags: f.flags }));
vi.mock("react", async (load) => ({ ...await load<object>(), cache: (fn: unknown) => fn }));

const session = { role: "parent", userId: "adult", tenantId: "tenant" } as const;

// Every variable a reader could be influenced by. Each test starts with all of
// them unset, so nothing leaks in from the machine that runs the suite.
const ENV = [
  "AIVO_FEATURE_ONE_PRODUCT_ACCESS",
  "AIVO_FEATURE_ONE_PRODUCT_FAMILY",
  "AIVO_FEATURE_ONE_PRODUCT_EDUCATOR",
  "AIVO_FEATURE_ONE_PRODUCT_IEP",
  "AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE",
  "AIVO_KILL_ONE_PRODUCT_ACCESS",
  "AIVO_KILL_ONE_PRODUCT_FAMILY",
  "AIVO_KILL_ONE_PRODUCT_EDUCATOR",
  "AIVO_KILL_ONE_PRODUCT_IEP",
  "AIVO_KILL_ONE_PRODUCT_PUBLIC_SITE",
  "AIVO_AUTH_ENTRY_V2",
  "AUTH_PROVIDER",
  "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
  "AIVO_FEATURE_ADULT_EXPERIENCE_V2",
  "AIVO_FEATURE_IEP_CANONICAL_CUTOVER",
] as const;
const saved = new Map<string, string | undefined>();

/** The V2 access entry as production has it: the variable on and the web identity provider enabled. */
function accessEntryOn(): void {
  process.env.AIVO_AUTH_ENTRY_V2 = "true";
  process.env.AUTH_PROVIDER = "clerk";
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_fixture";
}

beforeEach(() => {
  vi.resetAllMocks();
  for (const name of ENV) {
    saved.set(name, process.env[name]);
    delete process.env[name];
  }
  f.session.mockResolvedValue(session);
  f.flags.mockResolvedValue({});
});

afterEach(() => {
  for (const name of ENV) {
    const value = saved.get(name);
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

// What is not a "yes": unset, the explicit off words, and values that are not
// a boolean word at all.
const NOT_ON = [undefined, "false", "0", "off", "no", "", " ", "maybe", "2", "enabled", "tru"] as const;

describe("D15 signed-in area gates (family, educator, IEP and assessments)", () => {
  const AREAS = [
    ["oneProductFamily", oneProductFamilyEnabled, "AIVO_FEATURE_ONE_PRODUCT_FAMILY", "AIVO_KILL_ONE_PRODUCT_FAMILY"],
    ["oneProductEducator", oneProductEducatorEnabled, "AIVO_FEATURE_ONE_PRODUCT_EDUCATOR", "AIVO_KILL_ONE_PRODUCT_EDUCATOR"],
    ["oneProductIep", oneProductIepEnabled, "AIVO_FEATURE_ONE_PRODUCT_IEP", "AIVO_KILL_ONE_PRODUCT_IEP"],
  ] as const;
  const KEYS = AREAS.map(([key]) => key);

  describe.each(AREAS)("%s", (key, enabled, envVar, kill) => {
    it("is on when the signed-in person's tenant has the flag, and asks for that tenant only", async () => {
      f.flags.mockResolvedValue({ [key]: true });
      expect(await enabled()).toBe(true);
      expect(f.flags).toHaveBeenCalledTimes(1);
      expect(f.flags).toHaveBeenCalledWith("tenant");
    });

    it.each([{}, { [key]: false }, { [key]: "true" }, { [key]: 1 }, { [key]: null }, { [key]: undefined }])(
      "is off unless the resolved value is exactly true: %j",
      async (flags) => {
        f.flags.mockResolvedValue(flags);
        expect(await enabled()).toBe(false);
      },
    );

    it.each([null, undefined, { ...session, tenantId: null }, { ...session, tenantId: "" }, { ...session, tenantId: "  " }, { ...session, tenantId: 7 }])(
      "is off without a session or a tenant, and reads no flag: %j",
      async (input) => {
        f.session.mockResolvedValue(input);
        process.env[envVar] = "true";
        expect(await enabled()).toBe(false);
        expect(f.flags).not.toHaveBeenCalled();
      },
    );

    it("is off when the flag read fails, so the current pages render", async () => {
      f.flags.mockRejectedValue(new Error("identity-svc tenant flags read failed: 503"));
      expect(await enabled()).toBe(false);
    });

    it("does not follow another area, adultExperienceV2, iepCanonicalCutover or the admin dashboards flag", async () => {
      const others = Object.fromEntries(KEYS.filter((other) => other !== key).map((other) => [other, true]));
      f.flags.mockResolvedValue({
        ...others,
        oneProductAccess: true,
        oneProductPublicSite: true,
        adultExperienceV2: true,
        iepCanonicalCutover: true,
        adminDashboardsV3: true,
      });
      expect(await enabled()).toBe(false);
    });

    // The resolver below is the real one, fed the variables a web pod would
    // have, so these cases cover the path from the ConfigMap line to the page.
    describe("through the real resolver, from the pod's variables", () => {
      beforeEach(() => {
        f.flags.mockImplementation(async () => resolveEnterpriseFlags(process.env as Record<string, string | undefined>));
      });

      it("is on for the exact value the ConfigMap would carry", async () => {
        process.env[envVar] = "true";
        expect(await enabled()).toBe(true);
      });

      it.each(NOT_ON)("is off when the variable is %j", async (value) => {
        if (value !== undefined) process.env[envVar] = value;
        expect(await enabled()).toBe(false);
      });

      it("its kill switch beats an enabled flag", async () => {
        process.env[envVar] = "true";
        process.env[kill] = "true";
        expect(await enabled()).toBe(false);
      });

      it("another area's kill switch leaves it on", async () => {
        process.env[envVar] = "true";
        for (const [, , , otherKill] of AREAS) {
          if (otherKill !== kill) process.env[otherKill] = "true";
        }
        process.env.AIVO_KILL_ONE_PRODUCT_ACCESS = "true";
        process.env.AIVO_KILL_ONE_PRODUCT_PUBLIC_SITE = "true";
        expect(await enabled()).toBe(true);
      });
    });
  });
});

describe("D15 public site gate (no session exists)", () => {
  it("is on for the exact value the ConfigMap would carry, with no session and no tenant read", () => {
    process.env.AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE = "true";
    expect(oneProductPublicSiteEnabled()).toBe(true);
    expect(f.session).not.toHaveBeenCalled();
    expect(f.flags).not.toHaveBeenCalled();
  });

  it.each(NOT_ON)("is off when the variable is %j", (value) => {
    if (value !== undefined) process.env.AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE = value;
    expect(oneProductPublicSiteEnabled()).toBe(false);
  });

  it("its kill switch beats an enabled flag", () => {
    process.env.AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE = "true";
    process.env.AIVO_KILL_ONE_PRODUCT_PUBLIC_SITE = "1";
    expect(oneProductPublicSiteEnabled()).toBe(false);
  });

  it("does not follow the access gate or any signed-in area", () => {
    process.env.AIVO_FEATURE_ONE_PRODUCT_ACCESS = "true";
    process.env.AIVO_FEATURE_ONE_PRODUCT_FAMILY = "true";
    process.env.AIVO_FEATURE_ONE_PRODUCT_EDUCATOR = "true";
    process.env.AIVO_FEATURE_ONE_PRODUCT_IEP = "true";
    accessEntryOn();
    expect(oneProductPublicSiteEnabled()).toBe(false);
  });
});

describe("D15 access frame gate (no session exists)", () => {
  it("is on when its flag is on and the V2 access entry is on, with no session and no tenant read", () => {
    process.env.AIVO_FEATURE_ONE_PRODUCT_ACCESS = "true";
    accessEntryOn();
    expect(oneProductAccessEnabled()).toBe(true);
    expect(f.session).not.toHaveBeenCalled();
    expect(f.flags).not.toHaveBeenCalled();
  });

  it.each(NOT_ON)("is off when the variable is %j, even with the V2 access entry on", (value) => {
    accessEntryOn();
    if (value !== undefined) process.env.AIVO_FEATURE_ONE_PRODUCT_ACCESS = value;
    expect(oneProductAccessEnabled()).toBe(false);
  });

  it("its kill switch beats an enabled flag", () => {
    process.env.AIVO_FEATURE_ONE_PRODUCT_ACCESS = "true";
    process.env.AIVO_KILL_ONE_PRODUCT_ACCESS = "true";
    accessEntryOn();
    expect(oneProductAccessEnabled()).toBe(false);
  });

  it("stays off while AIVO_AUTH_ENTRY_V2 is off, so that variable is still the way back to the legacy sign-in", () => {
    process.env.AIVO_FEATURE_ONE_PRODUCT_ACCESS = "true";
    accessEntryOn();
    process.env.AIVO_AUTH_ENTRY_V2 = "false";
    expect(oneProductAccessEnabled()).toBe(false);
    delete process.env.AIVO_AUTH_ENTRY_V2;
    expect(oneProductAccessEnabled()).toBe(false);
  });

  it("stays off when the web identity provider is not enabled, as the V2 entry itself does", () => {
    process.env.AIVO_FEATURE_ONE_PRODUCT_ACCESS = "true";
    accessEntryOn();
    process.env.AUTH_PROVIDER = "legacy";
    expect(oneProductAccessEnabled()).toBe(false);
    process.env.AUTH_PROVIDER = "clerk";
    delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    expect(oneProductAccessEnabled()).toBe(false);
  });

  it("the V2 access entry does not switch it on", () => {
    accessEntryOn();
    expect(oneProductAccessEnabled()).toBe(false);
  });

  it("does not follow the public site gate or any signed-in area", () => {
    process.env.AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE = "true";
    process.env.AIVO_FEATURE_ONE_PRODUCT_FAMILY = "true";
    process.env.AIVO_FEATURE_ONE_PRODUCT_EDUCATOR = "true";
    process.env.AIVO_FEATURE_ONE_PRODUCT_IEP = "true";
    accessEntryOn();
    expect(oneProductAccessEnabled()).toBe(false);
  });
});
