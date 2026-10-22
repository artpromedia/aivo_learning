// @vitest-environment jsdom
/**
 * Conformance against the backend's server-produced handoff fixtures
 * (docs/adaptive-learning/fixtures/profile-visibility-recap). These are real
 * learning-svc payloads, so a contract drift fails here, not in production.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string) => `${ns}.${key}`,
}));
const api = vi.hoisted(() => ({
  getLearnerOversight: vi.fn(),
  getSubjectOversight: vi.fn(),
  getClassOversightExceptions: vi.fn(),
  runOversightAction: vi.fn(),
  requestExpandedExplanation: vi.fn(),
  getExpandedExplanation: vi.fn(),
  oversightActionHref: (r: string) => (r.startsWith("/api/learning/") || r.startsWith("/api/assessments/") ? `/bff${r}` : null),
  explainerMediaHref: (e?: string) => (e && e.startsWith("/api/learning/lesson-shell/") ? `/api/bff/learning${e}` : null),
}));
vi.mock("@/lib/api/profile-visibility", () => api);

import { OversightPanel, SubjectOversightDetail } from "./OversightPanel";
import { ClassOversightExceptions } from "./ClassOversightExceptions";
import { ExpandedExplanation } from "../learner/lesson-shell/explainer/ExpandedExplanation";
import { RequiredSupportsStrip } from "../learner/lesson-shell/RequiredSupportsStrip";

const REL = "docs/adaptive-learning/fixtures/profile-visibility-recap/";
function fixtureDir(): string {
  let dir = process.cwd();
  while (!existsSync(path.join(dir, REL)) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  return path.join(dir, REL);
}
const DIR = fixtureDir();
const fx = (name: string): any => JSON.parse(readFileSync(`${DIR}${name}.json`, "utf8"));
const ok = (data: unknown) => ({ status: "success", data });

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  vi.clearAllMocks();
});
async function mount(el: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(el));
  await act(async () => {});
  return host;
}
const L = "00000000-0000-4000-8000-000000000001";

describe("oversight fixtures", () => {
  it("oversight.list.no-data: every subject reads as no data, never progress", async () => {
    api.getLearnerOversight.mockResolvedValue(ok(fx("oversight.list.no-data")));
    const el = await mount(<OversightPanel learnerId={L} />);
    const rows = [...el.querySelectorAll('[data-testid="oversight-subject"]')];
    expect(rows.length).toBe(fx("oversight.list.no-data").subjects.data.length);
    for (const r of rows) expect(r.querySelector('[data-state="no_data"]')).not.toBeNull();
    expect(el.textContent).not.toMatch(/\d+%/);
  });

  it.each([
    ["oversight.subject.no-data", "no_data"],
    ["oversight.subject.stale", "stale"],
    ["oversight.subject.unavailable-support", "unavailable_support"],
  ])("%s keeps its own state (%s)", async (name, reason) => {
    const f = fx(name);
    api.getSubjectOversight.mockResolvedValue(ok(f));
    const el = await mount(<SubjectOversightDetail learnerId={L} tutorSlug={f.tutorSlug} />);
    const states = [...el.querySelectorAll('[data-testid="oversight-state-chip"]')].map((c) => c.getAttribute("data-state"));
    const sectionReasons = ["objective", "supports", "evidence", "adaptation", "gaps", "recap"].map((k) => f[k]?.reason).filter(Boolean);
    expect(sectionReasons).toContain(reason);
    for (const r of sectionReasons) expect(states).toContain(r);
  });

  it("oversight.subject.insufficient-evidence (evidence section) reads as too little evidence", async () => {
    const f = { ...fx("oversight.subject.no-data"), evidence: fx("oversight.subject.insufficient-evidence") };
    api.getSubjectOversight.mockResolvedValue(ok(f));
    const el = await mount(<SubjectOversightDetail learnerId={L} tutorSlug={f.tutorSlug} />);
    expect(el.querySelector('[data-state="insufficient_evidence"]')).not.toBeNull();
  });

  it("oversight.subject.service-unavailable: the failed section offers retry and no zero", async () => {
    api.getSubjectOversight.mockResolvedValue(ok(fx("oversight.subject.service-unavailable")));
    const el = await mount(<SubjectOversightDetail learnerId={L} tutorSlug="nova" />);
    expect(el.querySelector('[data-state="service_unavailable"]')).not.toBeNull();
    expect(el.textContent).toContain("oversight.retry");
    expect(el.textContent).not.toMatch(/\b0%/);
  });

  it("oversight.unauthorized: a refused read is 'not permitted', not empty", async () => {
    api.getLearnerOversight.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "x", ref: "r", details: fx("oversight.unauthorized") } });
    const el = await mount(<OversightPanel learnerId={L} />);
    expect(el.querySelector('[data-state="unauthorized"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="oversight-subject"]')).toBeNull();
  });

  it("family view: supports shown, server actions listed, non-permitted as who-can-do-this", async () => {
    const f = fx("oversight.subject.family-supports-delivered");
    api.getSubjectOversight.mockResolvedValue(ok(f));
    const el = await mount(<SubjectOversightDetail learnerId={L} tutorSlug="nova" />);
    for (const item of f.supports.data.items) expect(el.textContent).toContain(item.label);
    expect(el.querySelector('[data-testid="oversight-action-not-permitted"][data-action="review_profile_revision"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="oversight-action"][data-action="request_profile_change"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="oversight-action"][data-action="view_profile"]')).toBeNull();
    expect(el.textContent).toContain("oversight.recapNotEvidence");
  });

  it("teacher view: actions needing input are listed, never one-tap; trimmed authority is not invented", async () => {
    const f = fx("oversight.subject.teacher-view");
    api.getSubjectOversight.mockResolvedValue(ok(f));
    const el = await mount(<SubjectOversightDetail learnerId={L} tutorSlug="nova" />);
    expect(el.querySelector('[data-testid="oversight-action-elsewhere"][data-action="pin_objective"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="oversight-action"][data-action="assign_practice"]')).toBeNull();
  });

  it.each([
    ["oversight.review-request.opened", "opened"],
  ])("%s receipt shows %s", async (name, result) => {
    api.getSubjectOversight.mockResolvedValue(ok(fx("oversight.subject.family-supports-delivered")));
    api.runOversightAction.mockResolvedValue(ok(fx(name)));
    const el = await mount(<SubjectOversightDetail learnerId={L} tutorSlug="nova" />);
    const btn = el.querySelector('[data-testid="oversight-action"][data-action="request_support_review"]') as HTMLButtonElement;
    await act(async () => btn.click());
    expect(el.querySelector(`[data-testid="oversight-action-result"][data-result="${result}"]`)).not.toBeNull();
  });

  it("oversight.review-request.unavailable (503) reads as unavailable, nothing claimed", async () => {
    api.getSubjectOversight.mockResolvedValue(ok(fx("oversight.subject.family-supports-delivered")));
    api.runOversightAction.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "x", ref: "r", details: fx("oversight.review-request.unavailable") } });
    const el = await mount(<SubjectOversightDetail learnerId={L} tutorSlug="nova" />);
    const btn = el.querySelector('[data-testid="oversight-action"][data-action="request_support_review"]') as HTMLButtonElement;
    await act(async () => btn.click());
    expect(el.querySelector('[data-testid="oversight-action-result"][data-result="unavailable"]')).not.toBeNull();
  });

  it("409 gap_not_open refreshes the view", async () => {
    api.getSubjectOversight.mockResolvedValue(ok(fx("oversight.subject.family-supports-delivered")));
    api.runOversightAction.mockResolvedValue({ status: "error", error: { code: "SVC_409", message: "x", ref: "r", details: { error: { code: "gap_not_open" } } } });
    const el = await mount(<SubjectOversightDetail learnerId={L} tutorSlug="nova" />);
    const calls = api.getSubjectOversight.mock.calls.length;
    await act(async () => (el.querySelector('[data-action="request_support_review"]') as HTMLButtonElement).click());
    await act(async () => {});
    expect(api.getSubjectOversight.mock.calls.length).toBeGreaterThan(calls);
  });

  it("oversight.class-exceptions: roster order kept, unavailable learners listed separately", async () => {
    const f = fx("oversight.class-exceptions");
    api.getClassOversightExceptions.mockResolvedValue(ok(f));
    const el = await mount(<ClassOversightExceptions classroomId={f.classroomId} />);
    const rows = [...el.querySelectorAll('[data-testid="class-exception-learner"]')].map((r) => r.textContent ?? "");
    expect(rows.length).toBe(f.learners.length);
    f.learners.forEach((l: { displayName: string }, i: number) => expect(rows[i]).toContain(l.displayName));
    expect(el.querySelector('[data-testid="class-exceptions-unavailable"]')).toBeNull();
  });
});

describe("explainer fixtures", () => {
  async function open(desc: unknown) {
    api.requestExpandedExplanation.mockResolvedValue(ok(desc));
    api.getExpandedExplanation.mockResolvedValue(ok(desc));
    const el = await mount(<ExpandedExplanation sessionId="00000000-0000-4000-8000-000000000002" purpose="preview" />);
    expect(el.querySelector("video")).toBeNull();
    await act(async () => (el.querySelector("button") as HTMLButtonElement).click());
    return el;
  }

  it("preview-ready while queued: sections usable, no video, no fake progress", async () => {
    const el = await open(fx("explainer.expanded.preview-ready"));
    expect(el.querySelector("video")).toBeNull();
    expect(el.querySelector('[data-testid="expanded-render-state"]')?.getAttribute("data-status")).toBe("queued");
    expect(el.querySelectorAll('[aria-label="learner.lesson.expanded.sections"] button').length).toBe(fx("explainer.expanded.preview-ready").sections.length);
    expect(el.textContent).not.toMatch(/\d+%/);
    expect(el.textContent).not.toContain("draft_pending_review");
  });

  it("render-ready: plays the server endpoint verbatim with captions, labelled computer voice, no autoplay", async () => {
    const el = await open({ ...fx("explainer.expanded.preview-ready"), ...fx("explainer.expanded.render-ready") });
    const v = el.querySelector("video") as HTMLVideoElement;
    const mp4 = fx("explainer.expanded.render-ready").media.find((m: { kind: string }) => m.kind === "mp4");
    expect(v.getAttribute("src")).toBe(`/api/bff/learning${mp4.endpoint}`);
    expect(v.autoplay).toBe(false);
    expect(el.querySelector('track[kind="captions"]')).not.toBeNull();
    expect(el.textContent).toContain("learner.lesson.expanded.syntheticVoice");
    await act(async () => v.dispatchEvent(new Event("error")));
    expect(el.querySelector("video")).toBeNull();
    expect(el.querySelector('[data-testid="expanded-render-state"]')).not.toBeNull();
  });

  it.each([
    ["explainer.expanded.recap-not-applicable", "not_applicable"],
    ["explainer.expanded.detached-support-plan-changed", "unavailable"],
  ])("%s is not offered as content (%s)", async (name, status) => {
    const el = await open(fx(name));
    expect(el.querySelector('[data-testid="expanded-not-ready"]')?.getAttribute("data-status")).toBe(status);
    expect(el.querySelector("video")).toBeNull();
  });
});

describe("prepare fixtures", () => {
  it("prepare.ready.required-read-aloud: the required support shows with its server label and is reported presented", async () => {
    const onReport = vi.fn();
    const el = await mount(<RequiredSupportsStrip supports={fx("prepare.ready.required-read-aloud")} stepId="s1" onReport={onReport} onRetry={async () => {}} />);
    expect(el.textContent).toContain("Words read aloud");
    expect(onReport).toHaveBeenCalledWith("read_aloud", "presented");
  });

  it("prepare.support-unavailable: the unavailable required support is shown, never reported presented", async () => {
    const onReport = vi.fn();
    const el = await mount(<RequiredSupportsStrip supports={fx("prepare.support-unavailable").supports} stepId="s1" onReport={onReport} onRetry={async () => {}} />);
    expect(el.textContent).toContain("Words read aloud");
    expect(onReport).not.toHaveBeenCalledWith("read_aloud", "presented");
  });
});

describe("reconcile fixtures", () => {
  it("reconcile.authority-withdrawn → learner notice, plan in force kept", async () => {
    const { reconcileNotice } = await import("@/lib/lesson-shell/useLessonSession");
    const body = fx("reconcile.authority-withdrawn");
    expect(reconcileNotice({ status: "error", error: { code: "SVC_409", message: "x", ref: "r", details: body } } as never)).toBe("authority_withdrawn");
    expect(reconcileNotice({ status: "success", data: fx("reconcile.revised-profile") } as never)).toBeNull();
    expect(
      reconcileNotice({ status: "error", error: { code: "SVC_503", message: "x", ref: "r", details: { code: "profile_temporarily_unavailable", workPreserved: true } } } as never),
    ).toBe("temporarily_unavailable");
    expect(reconcileNotice({ status: "error", error: { code: "NETWORK", message: "x", ref: "r" } } as never)).toBe("failed");
  });

  it("the strip shows the withdrawn notice and offers no retry", async () => {
    const plan = fx("prepare.ready.required-read-aloud");
    const unavailable = { ...plan, supports: plan.supports.map((s: { state: string }) => ({ ...s, state: "unavailable" })) };
    const el = await mount(
      <RequiredSupportsStrip supports={unavailable} stepId="s1" onReport={vi.fn()} onRetry={async () => {}} notice="authority_withdrawn" />,
    );
    expect(el.querySelector('[data-testid="supports-reconcile-notice"]')?.getAttribute("data-notice")).toBe("authority_withdrawn");
    expect(el.querySelector('[data-testid="required-supports-retry"]')).toBeNull();
  });
});
