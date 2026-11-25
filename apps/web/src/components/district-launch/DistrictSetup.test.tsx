// @vitest-environment jsdom
import { test } from "vitest";
import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { DistrictSetup } from "./DistrictSetup";
import {
  districtSetupGateway,
  DistrictSetupError,
  readSettings,
  readSchoolCount,
  type DistrictSetupGateway,
  type EffectivePolicies,
} from "./DistrictSetupContract";

const realSettings = () =>
  readSettings({
    profile: { name: "Fictional district" },
    sso: { status: "configured", provider: "OIDC" },
    license: { status: "active", periodEnd: null },
  });
const base: DistrictSetupGateway = {
  readiness: async () => readSchoolCount({ schools: [{ id: "north" }] }),
  settings: async () => realSettings(),
  continuity: async () => ({
    administrators: 2,
    revision: null,
    settings: realSettings(),
    handoff: null,
    exitCase: null,
    canOpenExit: false,
    canPropose: false,
  }),
};
async function mounted(
  ui: React.ReactElement,
  check: (el: HTMLElement) => Promise<void> | void,
) {
  const fixture = document.createElement("div");
  document.body.appendChild(fixture);
  const root = createRoot(fixture);
  try {
    await act(async () => {
      root.render(ui);
    });
    await check(fixture);
  } finally {
    await act(async () => root.unmount());
    fixture.remove();
  }
}
const token = "h".repeat(43);
const invite = {
  state: "pending" as const,
  token,
  email: "adult@example.org",
  sessionEmail: null,
  districtName: "West School District",
  expiresAt: "2027-01-01T10:00:00Z",
};
test("DA1 existing-user mismatch cannot render or submit new-account activation", async () => {
  await mounted(
    <DistrictSetup
      screen="DA1"
      invite={{ ...invite, sessionEmail: "another@example.org" }}
      passwordAction={async () => ({})}
      signOutAction={async () => {}}
    />,
    (el) => {
      assert.match(el.textContent ?? "", /Switch accounts/);
      assert.equal(el.querySelector("input[name=password]"), null);
      assert.equal(
        el.querySelector<HTMLInputElement>("[name=districtInviteReturn]")
          ?.value,
        "/district-access?token=" + token,
      );
    },
  );
});
test("DA1 signed-in identity without an email can only switch accounts and keeps the invitation", async () => {
  for (const sessionEmail of ["", "  "]) {
    await mounted(
      <DistrictSetup
        screen="DA1"
        invite={{ ...invite, sessionEmail }}
        passwordAction={async () => ({})}
        signOutAction={async () => {}}
        gateway={base}
      />,
      (el) => {
        assert.match(
          el.textContent ?? "",
          /email address for this signed-in account is unavailable/,
        );
        assert.equal(el.querySelector("a, input[name=password]"), null);
        assert.equal(el.querySelectorAll("button").length, 1);
        assert.match(el.querySelector("button")!.textContent ?? "", /Sign out/);
        assert.equal(
          el.querySelector<HTMLInputElement>("[name=districtInviteReturn]")
            ?.value,
          "/district-access?token=" + token,
        );
      },
    );
  }
});
test("DA1 uses the district access return URL and existing password field names", async () => {
  await mounted(
    <DistrictSetup
      screen="DA1"
      invite={invite}
      passwordAction={async () => ({})}
    />,
    async (el) => {
      assert.equal(
        new URL(el.querySelector("a")!.href).searchParams.get("returnTo"),
        "/district-access?token=" + token,
      );
      await act(async () => el.querySelector("button")!.click());
      assert.ok(el.querySelector("input[name=password]"));
      assert.ok(el.querySelector("input[name=confirm]"));
    },
  );
});
test("DA1 shows expired, used and revoked terminal outcomes without a password form", async () => {
  for (const state of ["expired", "used", "revoked"] as const) {
    await mounted(<DistrictSetup screen="DA1" invite={{ state }} />, (el) => {
      assert.match(el.textContent ?? "", new RegExp(state));
      assert.equal(el.querySelector("form"), null);
    });
  }
});
test("DA2 a registered school never verifies a teacher, an accepted invitation or a learner start", async () => {
  await mounted(<DistrictSetup screen="DA2" gateway={base} />, (el) => {
    assert.equal(el.querySelectorAll("ol li").length, 12);
    assert.equal(el.querySelectorAll(".dot.done").length, 0);
    assert.match(el.textContent ?? "", /1 school is listed/);
    assert.equal(el.querySelector("progress"), null);
  });
});
test("DA2 receipt-based progression and authorization errors remain distinct", async () => {
  const gateway: DistrictSetupGateway = {
    ...base,
    readiness: async () => ({
      schoolCount: 0,
      evidence: {
        contract: { status: "confirmed", detail: "Signed order" },
        started: { status: "blocked", detail: "No receipt" },
      },
    }),
  };
  await mounted(<DistrictSetup screen="DA2" gateway={gateway} />, (el) => {
    assert.equal(el.querySelector("progress")?.value, 1);
    assert.equal(el.querySelectorAll(".dot.done").length, 1);
    assert.match(el.querySelector("ol")!.textContent ?? "", /No receipt/);
  });
  await mounted(
    <DistrictSetup
      screen="DA2"
      gateway={{
        ...base,
        readiness: async () => {
          throw new DistrictSetupError(403, "Scope denied");
        },
      }}
    />,
    (el) => {
      assert.match(el.textContent ?? "", /No district access/);
      assert.equal(el.querySelector("ol"), null);
    },
  );
});
test("DA3 distinguishes configured SSO from verified sign-in and effective policy", async () => {
  await mounted(<DistrictSetup screen="DA3" gateway={base} />, (el) => {
    assert.match(el.textContent ?? "", /OIDC/);
    assert.equal(el.querySelectorAll("select:disabled").length, 5);
    assert.match(el.textContent ?? "", /Awaiting verification/);
  });
  assert.throws(() => readSettings({ error: "unavailable" }));
  assert.throws(() => readSchoolCount({ schools: null }));
});
test("DA3 a governed change sends current revision and disabled parent policy, then displays a server receipt", async () => {
  const effective: EffectivePolicies = {
    revision: "r1",
    canEdit: true,
    agreementVerified: true,
    signInVerified: true,
    source: "district",
    values: {
      signIn: "sso",
      roster: "csv",
      personalized: "enabled",
      homework: "socratic",
      parentRequests: "review",
    },
  };
  let recorded = "";
  const gateway: DistrictSetupGateway = {
    ...base,
    settings: async () => ({ ...realSettings(), policies: effective }),
    savePolicies: async (input) => {
      assert.equal(input.expectedRevision, "r1");
      assert.ok(input.operationId);
      recorded = input.values.parentRequests;
      return { id: "r2", state: "pending review" };
    },
  };
  await mounted(
    <DistrictSetup screen="DA3" gateway={gateway} />,
    async (el) => {
      const field = el.querySelectorAll("select")[4];
      await act(async () => {
        field.value = "disabled";
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
      await act(async () =>
        el.querySelector<HTMLButtonElement>("button[type=submit]")!.click(),
      );
      assert.equal(recorded, "disabled");
      assert.match(el.textContent ?? "", /pending review · receipt r2/);
    },
  );
});
test("DA7 retains active administrator count and separate export path when continuity jobs are unavailable, while default gateway wires live B03/B06/B17/B19 routes", async () => {
  await mounted(<DistrictSetup screen="DA7" gateway={base} />, (el) => {
    assert.match(el.textContent ?? "", /2 active district administrators/);
    assert.equal(el.querySelector("button:enabled"), null);
    assert.ok(el.querySelector('a[href="/admin/district/exports"]'));
  });
  assert.equal(typeof districtSetupGateway.decideInvite, "function");
  assert.equal(typeof districtSetupGateway.savePolicies, "function");
  assert.equal(typeof districtSetupGateway.proposeHandoff, "function");
  assert.equal(typeof districtSetupGateway.decideHandoff, "function");
  assert.equal(typeof districtSetupGateway.openExit, "function");
  assert.equal(typeof districtSetupGateway.decideExit, "function");
});
