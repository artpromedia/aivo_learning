// @vitest-environment jsdom
/**
 * MeetingPrep — W5 §6.7 renders ONLY wire facts for the meeting itself
 * (the family overview's {meetingType, status, agreedTime, purpose}), the
 * honest "full invitation comes from the school" note for everything the
 * family wire does not carry, authored prep guidance, and on-device
 * questions. `pickNextMeeting` selects the real next meeting.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

const lookup = (path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );
const formatIcu = (raw: string, vals?: Record<string, unknown>): string => {
  let out = raw.replace(/\{(\w+), plural,([^]*)\}/, (_m, name: string, branches: string) => {
    const n = Number(vals?.[name] ?? 0);
    let chosen: string | null = null;
    let other = "";
    const re = /(=\d+|one|other)\s*\{([^{}]*)\}/g;
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(branches))) {
      if (mm[1] === "other") other = mm[2]!;
      if (mm[1] === "one" && n === 1) chosen = mm[2]!;
      if (mm[1] === `=${n}`) chosen = mm[2]!;
    }
    return (chosen ?? other).replace(/#/g, String(n));
  });
  out = out.replace(/\{(\w+)\}/g, (_m, name: string) => String(vals?.[name] ?? `{${name}}`));
  return out;
};

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    const full = ns ? `${ns}.${key}` : key;
    const raw = lookup(full);
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
    return formatIcu(raw, vals);
  },
  useLocale: () => "en",
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const getCanonicalFamilyOverview = vi.fn();
vi.mock("@/lib/api/iepCanonical", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/iepCanonical")>("@/lib/api/iepCanonical");
  return { ...actual, getCanonicalFamilyOverview: (...a: unknown[]) => getCanonicalFamilyOverview(...a) };
});

vi.mock("@/components/iep-canonical/FamilyAskAgent", () => ({
  FamilyAskAgent: ({ learnerId, baseVersionId }: { learnerId: string; baseVersionId: string | null }) => (
    <div data-testid="ask-agent" data-learner={learnerId} data-base={String(baseVersionId)} />
  ),
}));

import { MeetingPrep, pickNextMeeting } from "./MeetingPrep";
import type { MeetingSummaryWire } from "@/lib/api/iepCanonical";

const meeting = (over: Partial<MeetingSummaryWire>): MeetingSummaryWire => ({
  id: "m1",
  planId: "p1",
  meetingType: "annual_review",
  status: "scheduled",
  agreedTime: null,
  purpose: "",
  ...over,
});

const OVERVIEW = {
  learnerId: "l1",
  learnerName: "Jordan Mills",
  version: { id: "v3", versionNumber: 3, effectiveStart: "2026-09-08", effectiveEnd: null },
  goals: [
    { id: "g1", statement: "Goal one", domain: "reading", progress: "climbing steadily" },
    { id: "g2", statement: "Goal two", domain: "writing", progress: "no progress data has been recorded yet" },
  ],
  consentsPending: [],
  notices: [],
  meetings: [
    meeting({ id: "m-past", status: "held", agreedTime: "2020-01-01T10:00:00Z", purpose: "Old review" }),
    meeting({ id: "m-next", status: "scheduled", agreedTime: "2030-05-04T15:30:00Z", purpose: "Annual review of reading services" }),
  ],
};

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  window.localStorage.clear();
  getCanonicalFamilyOverview.mockReset().mockResolvedValue({ status: "success", data: OVERVIEW });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(el);
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });
}

const text = () => container!.textContent ?? "";
function button(label: RegExp): HTMLButtonElement {
  const found = [...container!.querySelectorAll("button")].find((b) => label.test(b.textContent ?? ""));
  if (!found) throw new Error(`No button matching ${label}`);
  return found as HTMLButtonElement;
}

describe("pickNextMeeting — real next-meeting selection", () => {
  const NOW = Date.parse("2026-08-25T12:00:00Z");

  it("picks the earliest FUTURE agreed time among upcoming statuses", () => {
    const picked = pickNextMeeting(
      [
        meeting({ id: "later", agreedTime: "2026-10-01T10:00:00Z" }),
        meeting({ id: "sooner", agreedTime: "2026-09-01T10:00:00Z" }),
        meeting({ id: "past", agreedTime: "2026-01-01T10:00:00Z" }),
      ],
      NOW,
    );
    expect(picked?.id).toBe("sooner");
  });

  it("never surfaces held or cancelled meetings as 'next'", () => {
    const picked = pickNextMeeting(
      [
        meeting({ id: "h", status: "held", agreedTime: "2030-01-01T10:00:00Z" }),
        meeting({ id: "c", status: "cancelled", agreedTime: "2030-01-01T10:00:00Z" }),
      ],
      NOW,
    );
    expect(picked).toBeNull();
  });

  it("falls back to an upcoming meeting whose time is not set yet, else null", () => {
    expect(pickNextMeeting([meeting({ id: "untimed", status: "proposed", agreedTime: null })], NOW)?.id).toBe("untimed");
    expect(pickNextMeeting([], NOW)).toBeNull();
  });
});

describe("MeetingPrep — only wire facts about the meeting", () => {
  it("renders the real next meeting's type/status/time/purpose and the honest details note", async () => {
    await render(<MeetingPrep learnerId="l1" />);
    // Wire facts, worded but never invented.
    expect(text()).toContain("annual review");
    expect(text()).toContain("Scheduled");
    expect(text()).toContain("2030");
    expect(text()).toContain("Annual review of reading services");
    // Everything the family wire does NOT carry is honestly deferred to the school.
    expect(text()).toContain("The full invitation");
    // No fabricated logistics: no invented room, attendee roster, or interpreter status.
    expect(text()).not.toMatch(/Room \d|Interpreter — requested|case manager\)/);
    // Prep guidance is anchored to the REAL goal count from the overview.
    expect(text()).toContain("The plan currently lists 2 goals");
    // Real agent entry bound to the real version.
    expect(container!.querySelector('[data-testid="ask-agent"]')?.getAttribute("data-base")).toBe("v3");
  });

  it("renders the honest empty state when no upcoming meeting exists on the wire", async () => {
    getCanonicalFamilyOverview.mockResolvedValue({ status: "success", data: { ...OVERVIEW, meetings: [] } });
    await render(<MeetingPrep learnerId="l1" />);
    expect(text()).toContain("No meeting is on the calendar yet");
    expect(text()).not.toContain("2030");
  });

  it("keeps 'my questions' on this device with honest copy", async () => {
    await render(<MeetingPrep learnerId="l1" />);
    expect(text()).toContain("Saved on this device only");

    const textareas = [...container!.querySelectorAll("textarea")];
    const box = textareas[textareas.length - 1] as HTMLTextAreaElement;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(box, "How is reading going at school?");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => button(/^Add$/).click());

    expect(text()).toContain("How is reading going at school?");
    const stored = window.localStorage.getItem("aivo.familyIep.engage.meetingQuestions.v1.l1");
    expect(stored && JSON.parse(stored)).toEqual(["How is reading going at school?"]);
  });
});
