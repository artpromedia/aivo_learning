// @vitest-environment jsdom
/**
 * Tutor preview (board 4e, handoff slice D11).
 *
 * The locks:
 *  1. Exactly three concrete sample activities, from the closed archetype-keyed
 *     set. They are named in words, not glyphs.
 *  2. The honesty line is present: a preview costs nothing. The screen never
 *     prepares a session, so nothing is reserved and nothing may claim to be.
 *  3. The why line is assembled from real reads. No ready run and no interest
 *     means no why line at all.
 *  4. Interest personalization waits for a known profile read, exactly as on
 *     discovery.
 *  5. The ask-a-grown-up machine is untouched: "sent" renders ONLY after the
 *     server confirms, and a failure is visible and retryable.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { TUTOR_IDS } from "@aivo/ui-state-contracts";
import type { Learner, LessonRun, Result, Tutor } from "@/lib/contracts/types";
import type { LearnerInterestsPayload } from "@/lib/api/learner-interests";

const FRAGMENT: Record<string, string> = {
  "learner.preview.samplesTitle": "Three things we might do",
  "learner.preview.honesty": "Previews are free to explore, nothing counts against limits.",
  "learner.preview.samples.music_studio.a": "Clap-along rhythms",
  "learner.preview.samples.music_studio.b": "Tap pads, no reading needed",
  "learner.preview.samples.music_studio.c": "Listen & match games",
  "learner.discovery.why.label": "Why:",
  "learner.discovery.why.readyRun": "This one is ready for you to start.",
  "learner.discovery.why.interest.self_pick": "Examples use {interest}, you chose it.",
  "learner.discovery.themeChip": "Examples use your interest: {interest}",
};

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const full = `${ns ? `${ns}.` : ""}${key}`;
        const found = FRAGMENT[full] ?? resolve(full.split("."));
        let s = typeof found === "string" ? found : full;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
    useLocale: () => "en",
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, onClick, ...rest }: { href: string; children: React.ReactNode; onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void }) => (
    <a href={href} onClick={(event) => {
      onClick?.(event);
      if (!event.defaultPrevented) linkNavigation(href);
    }} {...rest}>{children}</a>
  ),
}));

const trackLearnerEvent = vi.fn();
vi.mock("@/lib/learner-analytics", () => ({
  trackLearnerEvent: (name: string, props?: Record<string, unknown>) =>
    trackLearnerEvent(name, props),
}));

const getLearner = vi.fn<(id: string) => Promise<Result<Learner | undefined>>>();
const listLessonRuns = vi.fn<(id: string) => Promise<Result<LessonRun[]>>>();
const listTutorsForLearner = vi.fn<(id: string) => Promise<Result<Tutor[]>>>();
const requestParentUpgrade = vi.fn<() => Promise<Result<unknown>>>();
const prepareLessonShell = vi.fn();
const listAdaptiveDomains = vi.fn();
const offerEntryCheck = vi.fn();
vi.mock("@/lib/api", () => ({
  getLearner: (id: string) => getLearner(id),
  listLessonRuns: (id: string) => listLessonRuns(id),
  listTutorsForLearner: (id: string) => listTutorsForLearner(id),
  requestParentUpgrade: () => requestParentUpgrade(),
}));
vi.mock("@/lib/api/adaptive-learning", () => ({
  listAdaptiveDomains: (...args: unknown[]) => listAdaptiveDomains(...args),
}));
vi.mock("@/lib/api/entry-check", () => ({
  offerEntryCheck: (...args: unknown[]) => offerEntryCheck(...args),
}));
const push = vi.fn();
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), useSearchParams: () => search }));
const availabilityRead = vi.fn();
const revalidate = vi.fn();
vi.mock("@/lib/api/useEffectiveAvailability", () => ({ useEffectiveAvailability: (scope: unknown) => ({ result: availabilityRead(scope), retry: vi.fn() }) }));
vi.mock("@/lib/api/effective-availability", async (original) => ({ ...await original<typeof import("@/lib/api/effective-availability")>(), revalidateForStart: (...args: unknown[]) => revalidate(...args) }));

const readinessApi = vi.hoisted(() => ({ get: vi.fn() }));
const linkNavigation = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: (id: string) => readinessApi.get(id),
  PREPARATION_STATUS_KEYS: {
    requested: "preparationRequested",
    running: "preparationRunning",
    ready: "preparationReady",
    failed: "preparationFailed",
    outdated: "preparationOutdated",
  },
  effectiveReadiness: (row: { readiness?: string; readinessV2?: { state: string } }) =>
    row.readinessV2?.state ?? (row.readiness === "ready" || row.readiness === "practice_only" ? row.readiness : "unavailable"),
}));

vi.mock("@/lib/api/lesson-shell", () => ({
  // Named so an accidental prepare on the preview path is a visible failure.
  prepareLessonShell: () => prepareLessonShell(),
  jsonCall: () => Promise.resolve({ status: "error", error: { code: "NETWORK", message: "" } }),
  dual: () => Promise.resolve({ status: "error", error: { code: "NETWORK", message: "" } }),
}));

const getLearnerInterests = vi.fn<() => Promise<Result<LearnerInterestsPayload>>>();
vi.mock("@/lib/api/learner-interests", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/learner-interests")>();
  return { ...actual, getLearnerInterests: () => getLearnerInterests() };
});

const { TutorPreviewClient, assignedStageHref } = await import("./TutorPreviewClient");

function learner(): Learner {
  return {
    id: "learner-1",
    firstName: "Sam",
    lastName: "R",
    age: 9,
    gradeBand: "3-5",
    functioningLevel: 1,
    status: "active",
    streakDays: 0,
    hasIep: false,
    guardianIds: [],
  } as unknown as Learner;
}

function cadence(unlocked: boolean): Tutor {
  return {
    id: "cadence",
    name: "Cadence",
    subject: "music",
    emoji: "🎵",
    color: "var(--tutor-cadence)",
    tier: "expansion",
    surface: "choice",
    unlocked,
  } as unknown as Tutor;
}

const INTERESTS: LearnerInterestsPayload = {
  learnerId: "learner-1",
  interests: [
    { slug: "trains", state: "active", pausedUntil: null, active: true, reasonCode: "self_pick" },
  ],
  scored: [{ slug: "trains", score: 0.9, blocked: false, signalCount: 1, reasonCode: "self_pick" }],
  topTheme: { slug: "trains", label: "Trains", reasonCode: "self_pick" },
};

let root: Root | null = null;
let host: HTMLElement;

async function mount(tutorId = "cadence", sessionUserId: string | null = "actor-1"): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<React.StrictMode><TutorPreviewClient learnerId="learner-1" tutorId={tutorId} sessionUserId={sessionUserId} /></React.StrictMode>);
  });
  return host;
}

function q(testId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}
const ready = (state = "available") => ({ status: "ready", expiresAt: Date.now() + 60000, perTutor: { cadence: { gradeBand: "3", content: { state }, agenticSession: { reason: "private-operator-reason" }, tools: [{ reason: "private-operator-reason" }], session: { state: "allowed" } } } });

beforeEach(() => {
  search = new URLSearchParams();
  push.mockReset();
  revalidate.mockReset();
  availabilityRead.mockReset();
  availabilityRead.mockReturnValue({ status: "unavailable" });
  window.localStorage.clear();
  getLearner.mockReset();
  listLessonRuns.mockReset();
  listTutorsForLearner.mockReset();
  requestParentUpgrade.mockReset();
  prepareLessonShell.mockReset();
  listAdaptiveDomains.mockReset();
  offerEntryCheck.mockReset();
  getLearnerInterests.mockReset();
  trackLearnerEvent.mockReset();
  readinessApi.get.mockReset().mockResolvedValue({ status: "ok", rows: [] });
  linkNavigation.mockReset();

  getLearner.mockResolvedValue({ status: "success", data: learner() });
  listTutorsForLearner.mockResolvedValue({ status: "success", data: [cadence(true)] });
  listLessonRuns.mockResolvedValue({ status: "success", data: [] });
  listAdaptiveDomains.mockResolvedValue({ status: "success", data: { domains: [] } });
  getLearnerInterests.mockResolvedValue({ status: "success", data: INTERESTS });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
});

describe("effective availability start gate", () => {
  it("passes the authenticated actor separately to reads and fresh Start", async () => {
    availabilityRead.mockReturnValue(ready());
    revalidate.mockResolvedValue({ allowed: true });
    const el = await mount("cadence", "caregiver-1");
    expect(availabilityRead).toHaveBeenLastCalledWith(expect.objectContaining({ sessionUserId: "caregiver-1", learnerId: "learner-1" }));
    await act(async () => el.querySelector<HTMLButtonElement>('[data-cta-kind]')!.click());
    expect(revalidate).toHaveBeenCalledWith(expect.objectContaining({ sessionUserId: "caregiver-1", learnerId: "learner-1" }));
  });
  it("leaves a missing actor absent instead of substituting the learner", async () => {
    await mount("cadence", null);
    expect(availabilityRead).toHaveBeenLastCalledWith(expect.objectContaining({ sessionUserId: null }));
  });

  it("keeps an unavailable start focusable but refuses navigation", async () => {
    const el = await mount();
    const button = el.querySelector<HTMLButtonElement>('[data-cta-kind]')!;
    expect(button.tagName).toBe("BUTTON");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    await act(async () => button.click());
    expect(revalidate).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(el.textContent).toContain("We couldn't check this right now");
  });
  it("uses only the server learner band, never a route band", async () => {
    search = new URLSearchParams({ gradeBand: "untrusted" });
    await mount();
    expect(availabilityRead).toHaveBeenLastCalledWith(expect.objectContaining({ gradeBand: "3-5" }));
  });
  it("labels starter content practice-only, not available, without exposing operator reasons", async () => {
    availabilityRead.mockReturnValue(ready("starter_floor_only"));
    const el = await mount();
    expect(el.querySelector('[data-availability="available"]')).toBeNull();
    expect(el.textContent).toContain("Practice only — not reviewed coverage");
    expect(el.textContent).not.toContain("private-operator-reason");
    expect(el.querySelector('[data-cta-kind]')?.getAttribute("aria-disabled")).toBe("false");
  });
  it("freshly revalidates before navigating", async () => {
    availabilityRead.mockReturnValue(ready());
    revalidate.mockResolvedValue({ allowed: true });
    const el = await mount();
    await act(async () => el.querySelector<HTMLButtonElement>('[data-cta-kind]')!.click());
    expect(revalidate).toHaveBeenCalledWith(expect.objectContaining({ learnerId: "learner-1", tutorKey: "cadence" }));
    expect(push).toHaveBeenCalledWith("/learner/stage/cadence");
  });
  it("carries the assigned goal into the stage it starts", async () => {
    search = new URLSearchParams({ assignmentId: "asg-42", assignmentVersion: "3" });
    availabilityRead.mockReturnValue(ready());
    revalidate.mockResolvedValue({ allowed: true });
    const el = await mount();
    expect(el.textContent).toContain("Your assigned goal stays the same");
    await act(async () => el.querySelector<HTMLButtonElement>('[data-cta-kind]')!.click());
    expect(push).toHaveBeenCalledWith("/learner/stage/cadence?assignmentId=asg-42&assignmentVersion=3");
  });
  it("never forwards malformed assignment identity from the URL", () => {
    const p = (o: Record<string, string>) => new URLSearchParams(o);
    expect(assignedStageHref("nova", p({ assignmentId: "../x?y=1" }))).toEqual({ href: "/learner/stage/nova", assigned: false });
    expect(assignedStageHref("nova", p({ objectiveId: "o-1" }))).toEqual({ href: "/learner/stage/nova", assigned: false });
    expect(assignedStageHref("nova", p({ assignmentId: "a1", assignmentVersion: "0;drop", intakeId: "x" }))).toEqual({ href: "/learner/stage/nova?assignmentId=a1", assigned: true });
  });
  it("announces a fresh denial and keeps the assigned goal without invented alternatives", async () => {
    search = new URLSearchParams({ objectiveId: "assigned", objectiveVersion: "v1", assignmentId: "task-1" });
    availabilityRead.mockReturnValue(ready());
    revalidate.mockResolvedValue({ allowed: false, state: "quota_exhausted" });
    const el = await mount();
    expect(el.querySelector('a[href^="/learner/stages/nova?"]')).toBeNull();
    expect(el.textContent).toContain("Your assigned goal stays the same");
    await act(async () => el.querySelector<HTMLButtonElement>('[data-cta-kind]')!.click());
    expect(push).not.toHaveBeenCalled();
    expect(el.textContent).toContain("You've used this week's lesson time");
  });
});

describe("a refused availability check (2026-11-15 tutor page defect)", () => {
  const count = (text: string, needle: string) => text.split(needle).length - 1;

  it("says the unauthorized message once, without 'sign in again' advice, and offers what the learner can do", async () => {
    availabilityRead.mockReturnValue({ status: "unauthorized" });
    const el = await mount();
    const explanation = q("tutor-availability-explanation")!;
    const message = "We couldn't check these lessons for you. Check again, pick another tutor, or ask a grown-up for help";
    expect(count(el.textContent ?? "", message)).toBe(1);
    expect(el.textContent).not.toMatch(/sign(ing)? in again|permission/i);
    // The copy's actions exist next to it.
    expect(q("tutor-availability-retry")?.textContent).toBe("Check again");
    expect((q("tutor-availability-pick-another") as HTMLAnchorElement).getAttribute("href")).toBe("/learner/stages");
    expect(explanation.contains(q("tutor-availability-retry"))).toBe(true);
  });

  it.each([["unavailable"], ["stale"], ["invalid"], ["loading"]])("says a %s status once", async (status) => {
    availabilityRead.mockReturnValue({ status });
    const el = await mount();
    const explanation = q("tutor-availability-explanation")!;
    const lines = Array.from(explanation.querySelectorAll("span.block.text-sm, p")).map((n) => n.textContent);
    const unique = new Set(lines);
    expect(lines.length).toBe(unique.size);
    if (status === "loading") {
      expect(explanation.textContent).toContain("Checking lessons…");
      expect(explanation.textContent).not.toContain("We couldn't check this right now");
    }
    expect(el.textContent?.length).toBeGreaterThan(0);
  });

  it("a Start that cannot start looks and reads disabled, names why, and a press moves focus to the reason", async () => {
    availabilityRead.mockReturnValue({ status: "unauthorized" });
    await mount();
    const start = q(TUTOR_IDS.startCta) as HTMLButtonElement;
    expect(start.getAttribute("aria-disabled")).toBe("true");
    expect(start.getAttribute("data-start-blocked")).toBe("true");
    expect(start.className).toContain("cursor-not-allowed");
    expect(start.style.background).not.toContain("linear-gradient");
    expect(start.getAttribute("aria-describedby")).toBe("tutor-availability-explanation");
    const explanation = q("tutor-availability-explanation")!;
    expect(explanation.id).toBe("tutor-availability-explanation");
    await act(async () => start.click());
    expect(document.activeElement).toBe(explanation);
    expect(revalidate).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it("a Start that can start keeps its enabled look", async () => {
    availabilityRead.mockReturnValue(ready());
    await mount();
    const start = q(TUTOR_IDS.startCta) as HTMLButtonElement;
    expect(start.getAttribute("aria-disabled")).toBe("false");
    expect(start.getAttribute("data-start-blocked")).toBe("false");
    expect(start.className).not.toContain("cursor-not-allowed");
    expect(start.style.background).toContain("linear-gradient");
  });

  it("a fresh denial on Start is said once and the press after it is not silent either", async () => {
    availabilityRead.mockReturnValue(ready());
    revalidate.mockResolvedValue({ allowed: false, state: "quota_exhausted" });
    const el = await mount();
    await act(async () => (q(TUTOR_IDS.startCta) as HTMLButtonElement).click());
    expect(count(el.textContent ?? "", "You've used this week's lesson time")).toBe(1);
    const start = q(TUTOR_IDS.startCta) as HTMLButtonElement;
    expect(start.getAttribute("data-start-blocked")).toBe("true");
    await act(async () => start.click());
    expect(document.activeElement).toBe(q("tutor-availability-explanation"));
    expect(revalidate).toHaveBeenCalledOnce();
  });
});

describe("sample activities (board 4e)", () => {
  it("shows exactly three, named in words", async () => {
    const el = await mount();
    expect(el.textContent).toContain("Three things we might do");
    for (const sample of [
      "Clap-along rhythms",
      "Tap pads, no reading needed",
      "Listen & match games",
    ]) {
      expect(el.textContent).toContain(sample);
    }
  });

  it("carries the honesty line and never prepares a session", async () => {
    await mount();
    expect(q("preview-honesty")?.textContent).toBe(
      "Previews are free to explore, nothing counts against limits.",
    );
    // A preview reserves nothing because it never enters the shell.
    expect(prepareLessonShell).not.toHaveBeenCalled();
  });

  it("reports the preview once, by tutor", async () => {
    await mount();
    const previews = trackLearnerEvent.mock.calls.filter((c) => c[0] === "tutor_preview_started");
    expect(previews).toHaveLength(1);
    expect(previews[0][1]).toEqual({ tutor: "cadence" });
  });

  it("does not report a preview for a tutor the learner cannot open", async () => {
    listTutorsForLearner.mockResolvedValue({ status: "success", data: [cadence(false)] });
    await mount();
    expect(trackLearnerEvent.mock.calls.filter((c) => c[0] === "tutor_preview_started")).toHaveLength(
      0,
    );
  });
});

describe("readiness controls preview entry honestly", () => {
  it.each(["support_not_ready", "consent_required", "baseline_required", "not_entitled"])("does not diagnose missing inventory for the service gate %s", async (reason) => {
    readinessApi.get.mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "cadence", readinessV2: { state: "unavailable", reasons: [reason], objective: null } }] });
    const el = await mount();
    expect(el.querySelector('[data-testid="learner-next-step"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="preview-readiness-unavailable"]')).not.toBeNull();
    expect(el.textContent).not.toContain("No lesson for your level yet");
    expect(el.textContent).not.toContain("doesn't have a lesson for your level right now");
    expect(q(TUTOR_IDS.startCta)).toBeNull();
  });
  it.each(["no_inventory", "objective_unaligned"])("keeps the inventory explanation for %s", async (reason) => {
    readinessApi.get.mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "cadence", readinessV2: { state: "unavailable", reasons: [reason], objective: null } }] });
    const el = await mount();
    expect(el.textContent).toContain("No lesson for your level yet");
  });
  it("shows Start for a service-ready placement probe without an objective", async () => {
    revalidate.mockResolvedValue({ allowed: true });
    readinessApi.get.mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "cadence", readinessV2: { state: "ready", reasons: [], objective: null } }] });
    availabilityRead.mockReturnValue(ready());
    const el = await mount();
    expect(el.querySelector('[data-testid="learner-next-step"]')).toBeNull();
    expect(q(TUTOR_IDS.startCta)).not.toBeNull();
    await act(async () => q(TUTOR_IDS.startCta)!.click());
    expect(revalidate).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith(expect.stringContaining("/learner/stage/"));
  });
  it("routes the service baseline action to the existing learner baseline runner", async () => {
    readinessApi.get.mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "cadence", readinessV2: { state: "locked", reasons: ["baseline_required"], objective: null } }] });
    const el = await mount();
    const outcome = el.querySelector('[data-testid="learner-next-step"]')!;
    expect(outcome.textContent).toContain("Start a check before this lesson");
    expect(q(TUTOR_IDS.startCta)).toBeNull();
    await act(async () => outcome.querySelector("button")!.click());
    expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/learner\/baseline\?learnerId=/));
    expect(prepareLessonShell).not.toHaveBeenCalled();
  });
  it("practice-only uses the same revalidated start flow as the existing start control", async () => {
    revalidate.mockResolvedValue({ allowed: true });
    readinessApi.get.mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "cadence", readinessV2: { state: "practice_only", reasons: [], objective: null } }] });
    availabilityRead.mockReturnValue(ready());
    const el = await mount();
    await act(async () => el.querySelector<HTMLButtonElement>('[data-testid="learner-next-step"] button')!.click());
    expect(revalidate).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith(expect.stringContaining("/learner/stage/"));
  });
  it("shows an unavailable panel and keeps the pick-another-tutor route", async () => {
    readinessApi.get.mockResolvedValue({
      status: "ok",
      rows: [{ tutorSlug: "cadence", readiness: "none" }],
    });
    const el = await mount();
    expect(q("preview-readiness-unavailable")?.textContent).toContain("No lesson for your level yet");
    expect(q(TUTOR_IDS.startCta)).toBeNull();
    expect((q("preview-pick-another-tutor") as HTMLAnchorElement).getAttribute("href")).toBe("/learner/stages");
  });

  it("shows a V2 preparation status without offering start", async () => {
    readinessApi.get.mockResolvedValue({
      status: "ok",
      rows: [{
        tutorSlug: "cadence",
        readinessV2: {
          state: "preparing",
          reasons: [],
          objective: null,
          nextBasis: "fresh_start",
          asOf: "2026-01-02T00:00:00Z",
          etag: "job-1",
          preparation: { requestId: "job-1", status: "running", updatedAt: "2026-01-02T00:00:00Z" },
        },
      }],
    });
    const el = await mount();
    expect(q("preview-readiness-preparing")?.textContent).toContain("We're preparing this lesson");
    expect(q("preview-readiness-preparing")?.textContent).not.toMatch(/\b(requested|running|ready|failed|outdated)\b/i);
    expect(q(TUTOR_IDS.startCta)).toBeNull();
    expect(el.textContent).toContain("A lesson for your level is being prepared");
  });

  it("keeps start available after a readiness fetch error", async () => {
    readinessApi.get.mockResolvedValue({ status: "error", rows: [] });
    await mount();
    expect(q(TUTOR_IDS.startCta)).not.toBeNull();
  });

  it("prevents a second start activation before navigation", async () => {
    availabilityRead.mockReturnValue(ready());
    revalidate.mockResolvedValue({ allowed: true });
    readinessApi.get.mockResolvedValue({
      status: "ok",
      rows: [{ tutorSlug: "cadence", readiness: "ready" }],
    });
    await mount();
    const start = q(TUTOR_IDS.startCta) as HTMLButtonElement;
    await act(async () => start.click());
    expect((q(TUTOR_IDS.startCta) as HTMLButtonElement).getAttribute("aria-disabled")).toBe("true");
    await act(async () => (q(TUTOR_IDS.startCta) as HTMLButtonElement).click());
    expect(revalidate).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledOnce();
    expect(push).toHaveBeenCalledWith("/learner/stage/cadence");
  });
});

it("offers a non-Cadence tutor's available entry check with its subject key", async () => {
  const nova = { ...cadence(true), id: "nova", name: "Nova", subject: "math" } as Tutor;
  listTutorsForLearner.mockResolvedValue({ status: "success", data: [nova] });
  listAdaptiveDomains.mockResolvedValue({
    status: "success",
    data: {
      domains: [
        { tutorSlug: "nova", subjectKey: "science", entryCheck: { available: true } },
      ],
    },
  });
  offerEntryCheck.mockResolvedValue({
    status: "success",
    data: { session: { id: "entry-session" } },
  });
  const el = await mount("nova");
  expect(el.querySelector('[data-testid="entry-check-offer"]')).toBeTruthy();
  await act(async () => {
    el.querySelector<HTMLButtonElement>('[data-testid="entry-check-start"]')!.click();
  });
  expect(offerEntryCheck).toHaveBeenCalledWith("learner-1", "science");
});

describe("why line from real fields only", () => {
  it("renders nothing when there is no ready run and no interest", async () => {
    getLearnerInterests.mockResolvedValue({
      status: "success",
      data: { ...INTERESTS, topTheme: null },
    });
    await mount();
    expect(q("preview-why")).toBeNull();
  });

  it("names the ready run when one exists", async () => {
    listLessonRuns.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "r1",
          learnerId: "learner-1",
          tutorId: "cadence",
          subject: "music",
          title: "Beats",
          status: "ready",
        } as unknown as LessonRun,
      ],
    });
    getLearnerInterests.mockResolvedValue({
      status: "success",
      data: { ...INTERESTS, topTheme: null },
    });
    await mount();
    expect(q("preview-why")?.textContent).toContain("This one is ready for you to start.");
  });

  it("uses the server's attribution code for the interest half", async () => {
    await mount();
    expect(q("preview-why")?.textContent).toContain("Examples use Trains, you chose it.");
    expect(q("preview-theme-chip")?.textContent).toContain("Examples use your interest: Trains");
  });

  it("never invents a preference or a minute estimate", async () => {
    const el = await mount();
    expect(el.textContent).not.toMatch(/we think|you might like|probably/i);
    expect(el.textContent).not.toMatch(/~\s*\d+\s*min/);
    expect(el.textContent).not.toContain("%");
  });
});

describe("personalization waits for a known profile", () => {
  it("asks for nothing and themes nothing when the profile read failed", async () => {
    getLearner.mockResolvedValue({
      status: "error",
      error: { code: "NETWORK", message: "Network error" },
    });
    await mount();
    expect(getLearnerInterests).not.toHaveBeenCalled();
    expect(q("preview-theme-chip")).toBeNull();
    // The preview itself still works: only the personalization is withheld.
    expect(q("preview-honesty")).not.toBeNull();
  });
});

describe("ask a grown-up stays server-confirmed", () => {
  beforeEach(() => {
    listTutorsForLearner.mockResolvedValue({ status: "success", data: [cadence(false)] });
  });

  it("renders sent only after the server confirms", async () => {
    let settle: ((r: Result<unknown>) => void) | null = null;
    requestParentUpgrade.mockReturnValue(
      new Promise<Result<unknown>>((resolve) => {
        settle = resolve;
      }),
    );
    const el = await mount();
    const ask = [...el.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").includes("Ask my grown-up"),
    );
    await act(async () => {
      ask!.click();
    });
    // In flight: nothing claims the note arrived.
    expect(el.textContent).not.toContain("Your note is on its way");

    await act(async () => {
      settle!({ status: "success", data: {} });
    });
    expect(el.textContent).toContain("Your note is on its way");
  });

  it("shows the failure honestly when the request does not land", async () => {
    requestParentUpgrade.mockResolvedValue({
      status: "error",
      error: { code: "SVC_503", message: "unavailable" },
    });
    const el = await mount();
    const ask = [...el.querySelectorAll("button")].find((b) =>
      (b.textContent ?? "").includes("Ask my grown-up"),
    );
    await act(async () => {
      ask!.click();
    });
    expect(el.textContent).not.toContain("Your note is on its way");
    expect(el.textContent).toContain("the note didn't send");
  });
});
