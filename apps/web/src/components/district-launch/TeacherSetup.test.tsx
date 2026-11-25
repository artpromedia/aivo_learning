// @vitest-environment jsdom
import { test } from "vitest";
import assert from "node:assert/strict";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { TeacherSetup, type TeacherSetupProps } from "./TeacherSetup";
import {
  createTeacherGateway,
  parseSections,
  TeachingServiceError,
  type Readback,
  type TeacherSetupGateway,
} from "./TeacherSetupGateway";
const sample = {
  classroomId: "section-1",
  classroomName: "Section A",
  learnerId: "l1",
  learnerName: "Fictional Learner",
  source: "classroom",
};
const snapshot: Readback = {
  classId: "section-1",
  termId: "term-1",
  revision: "r1",
  preferenceRevision: "p1",
  label: "Section A",
  window: "School schedule",
  scheduledWindows: {},
  status: "verified",
  openIssue: false,
  reviewerName: "Assigned campus reviewer",
  learners: [
    {
      learnerId: "l1",
      consent: "verified",
      preparation: "verified",
      discovery: "eligible",
      parentPolicy: "disabled",
      canRequestGuardian: true,
      canManageSupport: true,
      canReviewProfile: false,
    },
  ],
};
const api: TeacherSetupGateway = {
  ...createTeacherGateway(async () => {
    throw Error("unexpected network call");
  }),
  sections: async () => parseSections([sample]),
  readiness: async () => snapshot,
  stage: async () => ({ current: "discovery", run: "not_started" }),
};
async function ui(
  props: TeacherSetupProps,
  check: (host: HTMLDivElement) => void | Promise<void>,
) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await React.act(async () => {
      root.render(<TeacherSetup {...props} />);
    });
    await check(host);
  } finally {
    await React.act(async () => root.unmount());
    host.remove();
  }
}
const wire = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), {
    status,
    headers: { "Content-Type": "application/json" },
  });
test("class directory strips household-only grants and private contact fields; duplicates count once", () => {
  assert.deepEqual(
    parseSections([
      { ...sample, parentEmail: "private@example.test" },
      { ...sample },
      { ...sample, learnerId: "l2", source: "parent_invite" },
    ]),
    [
      {
        id: "section-1",
        name: "Section A",
        learners: [{ id: "l1", name: "Fictional Learner" }],
      },
    ],
  );
  assert.throws(
    () => parseSections([{ ...sample, source: "unknown" }]),
    TeachingServiceError,
  );
});
test("verified readback paginates and rejects changes between roster revisions", async () => {
  const paths: string[] = [];
  const gateway = createTeacherGateway(async (url) => {
    paths.push(String(url));
    return paths.length === 1
      ? wire({ ...snapshot, nextCursor: "more" })
      : wire({ ...snapshot, revision: "r2", learners: [] });
  });
  await assert.rejects(
    () => gateway.readiness("section-1", new AbortController().signal),
    (e: unknown) => e instanceof TeachingServiceError && e.type === "changed",
  );
  assert.match(paths[1], /termId=term-1&cursor=more/);
});
test("new preference command is revision-bound with a stable replay key; no learner membership fields", async () => {
  let calls = 0;
  const g = createTeacherGateway(async (url, options) => {
    calls++;
    assert.match(String(url), /\/setup-preferences$/);
    assert.equal(options?.method, "PATCH");
    assert.equal(
      new Headers(options?.headers).get("Idempotency-Key"),
      "stable",
    );
    assert.deepEqual(JSON.parse(String(options?.body)), {
      termId: "term-1",
      expectedRevision: "p1",
      idempotencyKey: "stable",
      displayLabel: "Morning reading",
      proposedDiscoveryWindow: null,
    });
    return wire({ preferenceId: "pref-1", revision: "p2" });
  });
  await g.savePreferences(
    snapshot,
    "  Morning reading ",
    "School schedule",
    "stable",
  );
  await assert.rejects(() =>
    g.savePreferences(
      snapshot,
      "Morning reading",
      "Afternoon instruction",
      "stable",
    ),
  );
  assert.equal(calls, 1);
});
test("discrepancy cannot silently succeed on a mismatched class receipt, unavailable BFF, or pending review", async () => {
  const g = createTeacherGateway(async () =>
    wire({ receiptId: "receipt", classId: "another", status: "open" }),
  );
  await assert.rejects(() =>
    g.reportDiscrepancy(snapshot, "missing_enrollment", "key"),
  );
  const closed = createTeacherGateway(async () =>
    wire({ error: "unavailable" }, 404),
  );
  await assert.rejects(
    () => closed.reportDiscrepancy(snapshot, "missing_enrollment", "key"),
    (e: unknown) =>
      e instanceof TeachingServiceError && e.type === "unavailable",
  );
  await assert.rejects(() =>
    g.reportDiscrepancy(
      { ...snapshot, openIssue: true },
      "missing_enrollment",
      "key",
    ),
  );
});
test("token invitations use the verified staff gateway and preserve the opaque token as data", async () => {
  await ui(
    { screen: "T1", invitationToken: "opaque&value", gateway: api },
    (host) => {
      const link = host.querySelector("a")!;
      const url = new URL(link.href);
      assert.equal(url.pathname, "/accept-invite");
      assert.equal(url.searchParams.get("token"), "opaque&value");
      assert.equal(host.querySelector("input[type=password]"), null);
    },
  );
});
test("campus query cannot open another school or use another school’s term receipt", async () => {
  let reads = 0;
  const gateway = {
    ...api,
    campuses: async () => [{ id: "school-a", name: "Fictional Campus A" }],
    schoolSetup: async () => {
      reads++;
      throw Error("unreachable");
    },
  };
  await ui({ screen: "SA1", schoolId: "school-b", gateway }, (host) => {
    assert.match(host.textContent ?? "", /outside your current assignments/);
    assert.equal(reads, 0);
    assert.equal(host.querySelector('a[href*="school-b"]'), null);
  });
});
test("no signed learner assignment prevents all individual lookups and actions", async () => {
  let reads = 0;
  await ui(
    {
      screen: "T3",
      classId: "elsewhere",
      learnerId: "l1",
      gateway: {
        ...api,
        stage: async () => {
          reads++;
          return null;
        },
      },
    },
    (host) => {
      assert.match(
        host.textContent ?? "",
        /outside your current teaching assignments/,
      );
      assert.equal(reads, 0);
      assert.equal(host.querySelector('[href*="discovery-preparation"]'), null);
    },
  );
});
test("district-disabled guardian invitations coexist with limited school-team access", async () => {
  await ui(
    { screen: "T3", classId: "section-1", learnerId: "l1", gateway: api },
    (host) => {
      assert.match(host.textContent ?? "", /disabled by district policy/);
      assert.equal(host.querySelector('[href*="guardian-request"]'), null);
      assert.ok(host.querySelector('[href*="ST1"]'));
      assert.ok(host.querySelector('a[href^="/discovery/l1?"]'));
      assert.equal(host.querySelector('a[href^="/profile-review"]'), null);
    },
  );
});
test("an unverified roster, missing authority or unavailable per-learner stage prevents launching discovery", async () => {
  for (const g of [
    {
      ...api,
      readiness: async () => ({ ...snapshot, status: "mismatch" as const }),
    },
    {
      ...api,
      readiness: async () => ({
        ...snapshot,
        learners: [{ ...snapshot.learners[0], consent: "pending" as const }],
      }),
    },
    { ...api, stage: async () => null },
  ]) {
    await ui(
      { screen: "T3", classId: "section-1", learnerId: "l1", gateway: g },
      (host) => {
        assert.equal(host.querySelector('a[href^="/discovery/l1?"]'), null);
      },
    );
  }
});
test("teacher class check uses live mismatch receipts; a blocked server leaves a recoverable state", async () => {
  await ui(
    {
      screen: "T2",
      classId: "section-1",
      gateway: {
        ...api,
        readiness: async () => {
          throw new TeachingServiceError(
            "unavailable",
            "Readback unavailable.",
          );
        },
      },
    },
    (host) => {
      assert.match(host.textContent ?? "", /Class verification unavailable/);
      assert.match(host.textContent ?? "", /Fictional Learner/);
      assert.equal(host.querySelector('[href*="/launch/t3"]'), null);
    },
  );
});
test("new browser gateway entries allow only the seven customer method/path combinations", async () => {
  const { isAllowed } = await import("../../lib/services/bff-allowlist");
  const visible = [
    ["family", "GET", "/api/family/teacher/classes/class-a/readiness"],
    [
      "family",
      "PATCH",
      "/api/family/teacher/classes/class-a/setup-preferences",
    ],
    [
      "family",
      "POST",
      "/api/family/teacher/classes/class-a/roster-discrepancies",
    ],
    ["admin", "GET", "/admin/schools/school-a/roster-discrepancies"],
    [
      "admin",
      "PATCH",
      "/admin/schools/school-a/roster-discrepancies/receipt-a",
    ],
    ["identity", "POST", "/api/district/admins/import/validate"],
    ["identity", "POST", "/api/district/admins/import/commit"],
  ];
  for (const [svc, verb, path] of visible) {
    const parts = path.split("/").filter(Boolean);
    assert.equal(isAllowed(svc, verb, parts), true, path);
    assert.equal(isAllowed(svc, "DELETE", parts), false, path);
    assert.equal(isAllowed(svc, verb, [...parts, "extra"]), false, path);
    assert.equal(isAllowed(svc, verb, ["internal", ...parts]), false, path);
  }
});

test("a district-level allow preference alone cannot authorize a teacher guardian request", async () => {
  const gate = {
    ...api,
    readiness: async () => ({
      ...snapshot,
      learners: [
        {
          ...snapshot.learners[0],
          parentPolicy: "allowed" as const,
          canRequestGuardian: false,
        },
      ],
    }),
  };
  await ui(
    { screen: "T3", classId: "section-1", learnerId: "l1", gateway: gate },
    (host) => {
      assert.equal(host.querySelector('[href*="guardian-request"]'), null);
      assert.match(host.textContent ?? "", /verify this learner’s contact/);
    },
  );
});
