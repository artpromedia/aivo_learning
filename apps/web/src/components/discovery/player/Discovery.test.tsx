// @vitest-environment jsdom
import { afterEach, describe, it, vi } from "vitest";
import assert from "node:assert/strict";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type {
  DiscoveryActivity,
  DiscoveryAnswer,
} from "@aivo/aivo-intelligence-contracts";
import { DiscoveryLearner } from "./DiscoveryLearner";
import { DiscoveryReview } from "./DiscoveryReview";
import { ActivityEditor } from "./ActivityEditor";
import { isAllowed } from "../../../lib/services/bff-allowlist";
import { childDataGateLearnerId } from "../../../lib/services/childDataGates";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href}>{children}</a>,
}));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const grantConsentMock = vi.hoisted(() =>
  vi.fn(async (..._args: unknown[]) => ({ status: "success" as const })),
);
vi.mock("@/lib/api", () => ({
  grantConsent: grantConsentMock,
}));
vi.mock("@/components/brand/AivoLogo", () => ({
  AivoLogo: () => <img alt="Aivo Learning" />,
}));

const activity: DiscoveryActivity = {
  schemaVersion: "aivo.discovery.activity/1",
  id: "activity-one",
  domain: "Mathematics",
  strand: "Grouping",
  skillId: "group-model",
  prompt: "Which train carries two groups of three?",
  supports: ["readDirections"],
  interaction: {
    kind: "choice",
    minSelections: 1,
    maxSelections: 1,
    options: [
      { id: "a", label: "Two groups of three" },
      { id: "b", label: "Two groups of two" },
    ],
  },
};
const report = {
  schemaVersion: "aivo.discovery.results/1",
  id: "report-one",
  learnerId: "child",
  sessionId: "run",
  profileVersion: 1,
  learnerName: "Mira",
  enrolledGrade: "Grade 4",
  completedAt: "2026-02-01T10:05:00Z",
  supports: ["Larger text"],
  rows: [
    {
      key: "reading",
      domain: "ELA",
      strand: "Reading comprehension",
      status: "observed",
      result: "Identifies explicit details",
      evidence: "Located a stated detail in two samples.",
      confidence: "Limited",
      nextStep: "Check inference in the first lesson.",
      sourceRefs: ["item-one", "item-two"],
    },
  ],
};
const originalFetch = globalThis.fetch;
let root: Root | undefined;
let host: HTMLDivElement;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = undefined;
  document.body.replaceChildren();
  globalThis.fetch = originalFetch;
});
async function mount(node: React.ReactNode) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(node);
  });
}
function mockService(
  fn: (route: string, body: Record<string, unknown>) => unknown,
) {
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    assert.ok(url.startsWith("/api/bff/assessment/api/discovery/child/"));
    return new Response(
      JSON.stringify(
        fn(
          url.split("/").pop()!.split("?")[0],
          init?.body ? JSON.parse(String(init.body)) : {},
        ),
      ),
      { headers: { "content-type": "application/json" } },
    );
  };
}
function button(label: string) {
  const el = [...host.querySelectorAll("button")].find(
    (b) => b.textContent === label,
  );
  assert.ok(el, "missing " + label);
  return el;
}
async function click(el: HTMLElement) {
  await act(async () => el.click());
}
const learner = (
  <DiscoveryLearner
    learnerId="child"
    name="Mira"
    context="learner"
    home="/learner"
    preparation={{}}
    legacy={<p>Historical session</p>}
    alternate={<p>Governed pathway</p>}
  />
);
const adult = (
  <DiscoveryReview
    learnerId="child"
    sessionId="run"
    assessmentHref="/test-assessment"
    legacy={<p>Historical review</p>}
  />
);
describe("generated discovery web journeys", () => {
  it("accepts an unseen item, waits for readiness and retries a lost acknowledgement using the identical attempt", async () => {
    const attempts: unknown[] = [];
    mockService((route, body) => {
      if (route === "state") return { status: "not_started" };
      if (route === "start")
        return { status: "activity", sessionId: "run", completed: 0, activity };
      if (route === "answer") {
        attempts.push(body);
        if (attempts.length === 1) throw new Error("lost acknowledgement");
        return { status: "awaiting_review", sessionId: "run" };
      }
      assert.fail(route);
    });
    await mount(learner);
    await click(button("Get started"));
    await click(button("Continue"));
    await click(button("I’m ready to begin"));
    assert.equal(button("Send my work").disabled, true);
    await click(host.querySelector<HTMLInputElement>('input[type="radio"]')!);
    await click(button("Send my work"));
    await click(button("Try again"));
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.match(host.textContent!, /ready for review/);
    assert.equal(host.querySelector('a[href^="/profile-review"]'), null);
  });
  it("uses the server’s presentation band and authorized theme without guessing from an activity", async () => {
    mockService(() => ({
      status: "not_started",
      introduction: { band: "young", theme: "Space" },
    }));
    await mount(learner);
    assert.match(host.textContent!, /Let’s explore, Mira!/);
    await click(button("Get started"));
    assert.equal(
      host.querySelector<HTMLInputElement>('input[type="text"]')?.value,
      "Space",
    );
  });
  it("opens the old collecting or alternate renderer only from its specific service state", async () => {
    mockService(() => ({ status: "legacy", sessionId: "old-session" }));
    await mount(learner);
    assert.match(host.textContent!, /Historical session/);
    await act(async () => root?.unmount());
    root = undefined;
    mockService(() => ({ status: "alternate", pathway: "observational" }));
    await mount(learner);
    assert.match(host.textContent!, /Governed pathway/);
    await act(async () => root?.unmount());
    root = undefined;
    mockService(() => ({
      status: "unavailable",
      reason: "permission",
      message: "Permission required",
      retryable: false,
    }));
    await mount(learner);
    assert.doesNotMatch(host.textContent!, /Historical|Governed/);
  });
  it("the guardian consent gate states the AI use and records exactly the enrollment scope, third-party AI included", async () => {
    grantConsentMock.mockClear();
    mockService(() => ({
      status: "unavailable",
      reason: "consent",
      message: "Consent required",
      retryable: false,
    }));
    await mount(
      <DiscoveryLearner
        learnerId="child"
        name="Mira"
        context="parent"
        home="/parent"
        preparation={{}}
        legacy={<p>Historical session</p>}
        alternate={<p>Governed pathway</p>}
      />,
    );
    // The AI-use disclosure sits above the agreement, every line of it.
    const disclosure = host.querySelector('[data-testid="ai-use-disclosure"]');
    assert.ok(disclosure, "missing AI-use disclosure");
    assert.deepEqual(
      [...disclosure.querySelectorAll("li")].map((li) => li.textContent),
      ["lessons", "sources", "provider", "permission"],
    );
    const checkbox = host.querySelector<HTMLInputElement>('input[type="checkbox"]');
    assert.ok(checkbox);
    assert.equal(checkbox.checked, false, "the agreement starts unchecked");
    assert.equal(
      Boolean(disclosure.compareDocumentPosition(checkbox) & Node.DOCUMENT_POSITION_FOLLOWING),
      true,
      "the disclosure comes before the agreement",
    );
    const cta = button("consentGate.cta");
    assert.equal(cta.disabled, true);
    await click(cta);
    assert.equal(grantConsentMock.mock.calls.length, 0);

    await click(checkbox);
    await click(button("consentGate.cta"));
    assert.deepEqual(grantConsentMock.mock.calls, [
      [
        "child",
        undefined,
        "in_app_attestation",
        {
          scope: "ai_tutoring,data_processing,third_party_ai",
          evidenceRef:
            "web/discovery#guardian-consent;policy-text=enrollment-ai-disclosure/2026-12-03",
        },
      ],
    ]);
  });
  it("pins approval to the displayed report, prints the report alone and requires an explicit adult review", async () => {
    const posts: unknown[] = [];
    mockService((route, body) => {
      if (route === "approve") posts.push(body);
      return { status: posts.length ? "ready" : "awaiting_review", report };
    });
    await mount(adult);
    assert.equal(button("Approve this version for learning").disabled, true);
    const printable = document.querySelector("[data-discovery-print]")!;
    assert.match(printable.textContent!, /Grade 4/);
    assert.match(printable.textContent!, /Reading comprehension/);
    assert.equal(printable.querySelector("button,a,input"), null);
    await click(
      host.querySelector<HTMLInputElement>('input[type="checkbox"]')!,
    );
    await click(button("Approve this version for learning"));
    assert.deepEqual(posts, [
      { sessionId: "run", profileVersion: 1, reportId: "report-one" },
    ]);
    assert.match(host.textContent!, /approved for learning/);
  });
  it("records a scoped reported correction, preserves observed evidence and requires approval of the new version", async () => {
    const posts: Record<string, unknown>[] = [];
    const context = {
      fields: [
        { field: "Interest", value: "Trains", source: "Reported by parent" },
      ],
      conflicts: [
        {
          field: "Interest",
          values: [
            { value: "Trains", source: "Reported by parent" },
            { value: "Blocks", source: "Learner choice" },
          ],
        },
      ],
      canCorrect: true,
      editable: { theme: "Trains", supports: [] },
    };
    mockService((route, body) => {
      if (route === "revision") posts.push(body);
      return {
        status: posts.length ? "awaiting_review" : "ready",
        report: {
          ...report,
          id: posts.length ? "revised" : "report-one",
          profileVersion: posts.length ? 2 : 1,
        },
        context,
      };
    });
    await mount(adult);
    assert.match(host.textContent!, /Sources that differ/);
    await click(button("Correct my reported information"));
    await click(
      host.querySelector<HTMLInputElement>('fieldset input[type="checkbox"]')!,
    );
    await click(button("Save correction for review"));
    assert.deepEqual(posts, [
      {
        reportId: "report-one",
        sessionId: "run",
        profileVersion: 1,
        operation: "correction",
        changes: { supports: ["largeText"] },
      },
    ]);
    assert.match(host.textContent!, /Profile version 2/);
    assert.match(host.textContent!, /Identifies explicit details/);
    assert.equal(button("Approve this version for learning").disabled, true);
  });
  it("shows an exact report deep link as read-only", async () => {
    mockService(() => ({ status: "awaiting_review", report }));
    await mount(
      <DiscoveryReview
        learnerId="child"
        sessionId="run"
        reportId="report-one"
        assessmentHref="/test"
      />,
    );
    assert.match(host.textContent!, /Discovery report snapshot/);
    assert.ok(document.querySelector("[data-discovery-print]"));
    assert.doesNotMatch(host.textContent!, /Approve this version/);
  });
  it("prints the enrolled grade beside a distinct measured working level only with scale provenance", async () => {
    const measured = {
      ...report.rows[0],
      status: "measured_point",
      result: "Reading comprehension at grade 3",
      measurement: {
        subjectKey: "reading",
        unit: "grade_equivalent",
        gradeLow: 3,
        gradeHigh: 3,
        intervalLow: 2.5,
        intervalHigh: 3.5,
        scaleKey: "reading-test-fixture",
        scaleVersion: "v1",
        scaleDigest: "sha256:" + "a".repeat(64),
        releaseId: "fixture-release",
      },
    };
    mockService(() => ({
      status: "awaiting_review",
      report: { ...report, rows: [measured] },
    }));
    await mount(adult);
    const text =
      document.querySelector("[data-discovery-print]")?.textContent ?? "";
    assert.match(text, /Enrolled grade: Grade 4/);
    assert.match(text, /Measured working levelGrade 3/);
    assert.match(text, /reading-test-fixture/);
  });
  it("saves an editable learner draft without scoring and restores it on a freshly mounted signed-in device", async () => {
    let paused = false,
      stored: unknown;
    const sent: string[] = [];
    const current = () => ({
      status: "activity",
      sessionId: "run",
      completed: 0,
      activity,
      ...(stored ? { draft: stored } : {}),
    });
    mockService((route, body) => {
      sent.push(route);
      if (route === "pause") {
        assert.equal(body.sessionId, "run");
        const snapshot = body.draft as { activityId: string; answer: unknown };
        assert.equal(snapshot.activityId, activity.id);
        stored = snapshot.answer;
        paused = true;
        return { status: "paused", sessionId: "run" };
      }
      if (route === "state" && paused)
        return { status: "paused", sessionId: "run" };
      if (route === "start") paused = false;
      return current();
    });
    await mount(learner);
    await click(host.querySelector<HTMLInputElement>('input[type="radio"]')!);
    await click(button("Take a break"));
    assert.match(host.textContent!, /keeps this unfinished response/);
    await click(button("Save my place"));
    assert.deepEqual(stored, { kind: "choice", selected: ["a"] });
    await act(async () => root?.unmount());
    root = undefined;
    await mount(learner);
    await click(button("Continue discovery"));
    assert.equal(
      host.querySelector<HTMLInputElement>('input[type="radio"]')?.checked,
      true,
    );
    assert.equal(button("Send my work").disabled, false);
    assert.equal(sent.includes("answer"), false);
    assert.match(host.textContent!, /0 activities completed/);
  });
  it("retains an unfinished multi-select draft separately from submission eligibility", async () => {
    const selection = {
      ...activity,
      interaction: {
        ...activity.interaction,
        minSelections: 2,
        maxSelections: 2,
      },
    };
    let draft: unknown;
    let pause = false;
    mockService((route, body) => {
      if (route === "pause") {
        pause = true;
        draft = (body.draft as { answer: unknown }).answer;
        return { status: "paused", sessionId: "run" };
      }
      if (route === "start") pause = false;
      return pause
        ? { status: "paused", sessionId: "run" }
        : {
            status: "activity",
            sessionId: "run",
            activity: selection,
            completed: 0,
            ...(draft ? { draft } : {}),
          };
    });
    await mount(learner);
    await click(
      host.querySelector<HTMLInputElement>('fieldset input[type="checkbox"]')!,
    );
    assert.equal(button("Send my work").disabled, true);
    await click(button("Take a break"));
    await click(button("Save my place"));
    await click(button("Continue discovery"));
    const choices = host.querySelectorAll<HTMLInputElement>(
      'fieldset input[type="checkbox"]',
    );
    assert.equal(choices[0].checked, true);
    assert.equal(button("Send my work").disabled, true);
    await click(choices[1]);
    assert.equal(button("Send my work").disabled, false);
  });
  it("explains an empty response before pause and sends no draft", async () => {
    let payload: unknown;
    mockService((route, body) => {
      if (route === "pause") {
        payload = body;
        return { status: "paused", sessionId: "run" };
      }
      return { status: "activity", sessionId: "run", activity, completed: 1 };
    });
    await mount(learner);
    await click(button("Take a break"));
    assert.match(
      host.textContent!,
      /Only the work you already sent will be saved/,
    );
    await click(button("Save my place"));
    assert.deepEqual(payload, { sessionId: "run" });
  });
  it("opens adult team observations for an older pre-symbolic learner without starting a legacy or academic run", async () => {
    const routes: string[] = [];
    mockService((route) => {
      routes.push(route);
      return { status: "alternate", pathway: "team_observations" };
    });
    await mount(learner);
    assert.match(host.textContent!, /adult can share observations/);
    assert.doesNotMatch(
      host.textContent!,
      /Governed pathway|Pre-K|Send my work/,
    );
    assert.equal(host.querySelector('a[href^="/discovery-preparation"]'), null);
    await act(async () => root?.unmount());
    root = undefined;
    await mount(
      <DiscoveryLearner
        learnerId="child"
        name="Mira"
        context="school_proctor"
        home="/teacher"
        canOpenTeamPreparation
        preparation={{ schoolProctor: true }}
        legacy={<b>Old runner</b>}
        alternate={<b>Pre-K runner</b>}
      />,
    );
    assert.equal(
      host
        .querySelector('a[href^="/discovery-preparation"]')
        ?.getAttribute("href"),
      "/discovery-preparation/child?source=district",
    );
    assert.deepEqual(routes, ["state", "state"]);
  });
  it("prints partial evidence without enabling approval", async () => {
    mockService(() => ({
      status: "needs_evidence",
      sessionId: "run",
      report: { ...report, profileVersion: null },
    }));
    await mount(adult);
    assert.ok(document.querySelector("[data-discovery-print]"));
    assert.doesNotMatch(host.textContent!, /Approve this version/);
  });
  it("cancels stale or mismatched report data and never renders a previous report on denial", async () => {
    mockService(() => ({
      status: "ready",
      report: { ...report, learnerId: "another-child" },
    }));
    await mount(adult);
    assert.equal(document.querySelector("[data-discovery-print]"), null);
    assert.doesNotMatch(host.textContent!, /Mira|Historical/);
  });
  it("supports keyboard-only grouping and explicit confirmation before a supplied order becomes learner work", async () => {
    let captured: DiscoveryAnswer | null = null;
    const items = [
      { id: "first", label: "First step" },
      { id: "second", label: "Second step" },
    ];
    await mount(
      <ActivityEditor
        activity={{ ...activity, interaction: { kind: "order", items } }}
        value={null}
        onChange={(v) => {
          captured = v;
        }}
      />,
    );
    assert.equal(captured, null);
    await click(button("Use this order"));
    assert.deepEqual(captured, { kind: "order", ordered: ["first", "second"] });
    const groupActivity: DiscoveryActivity = {
      ...activity,
      interaction: { kind: "group", items: [items[0]], groups: items },
    };
    await act(async () =>
      root?.render(
        <ActivityEditor
          activity={groupActivity}
          value={null}
          onChange={(v) => {
            captured = v;
          }}
        />,
      ),
    );
    const select = host.querySelector("select")!;
    select.value = "second";
    await act(async () => {
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.deepEqual(captured, {
      kind: "group",
      assignments: [{ itemId: "first", groupId: "second" }],
    });
  });
  it("allows only the declared method for each discovery BFF action", () => {
    for (const route of [
      "start",
      "answer",
      "pause",
      "approve",
      "revision",
      "state",
      "report",
    ]) {
      const parts = ["api", "discovery", "child", route],
        read = ["state", "report"].includes(route);
      assert.equal(
        isAllowed("assessment", read ? "GET" : "POST", parts),
        true,
        route,
      );
      assert.equal(
        isAllowed("assessment", read ? "POST" : "GET", parts),
        false,
        route,
      );
    }
    assert.equal(
      isAllowed("assessment", "GET", [
        "api",
        "discovery",
        "child",
        "raw-profile",
      ]),
      false,
    );
  });
  it("preserves web pre-collection consent on every generated learner write", () => {
    for (const op of ["start", "answer", "pause"])
      assert.equal(
        childDataGateLearnerId("assessment", ["api", "discovery", "child", op]),
        "child",
      );
    assert.equal(
      childDataGateLearnerId("assessment", [
        "api",
        "discovery",
        "child",
        "report",
      ]),
      null,
    );
  });
});
