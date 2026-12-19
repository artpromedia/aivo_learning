// @vitest-environment jsdom
/**
 * AlsoTodayList, the secondary work beside the mission (board 1a).
 *
 * Locks: real rows only, no invented deadlines, no padding, and an empty
 * section disappears completely rather than leaving a heading over nothing.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { learnerHomePresentation } from "@/components/home/contract";
import type { LearnerClassworkEntry } from "@/lib/api/classroom-sync";
import type { HomeworkAssignment } from "@/lib/contracts/types";
import { AlsoTodayList, buildAlsoTodayRows, type AlsoTodayRow } from "./AlsoTodayList";

const FRAGMENT: Record<string, string> = {
  "learner.home.alsoToday.title": "Also today",
  "learner.home.alsoToday.open": "Open",
  "learner.home.alsoToday.homeworkTitle": "Homework: {subject}",
  "learner.home.alsoToday.dueToday": "Due today",
  "learner.home.alsoToday.dueTomorrow": "Due tomorrow",
  "learner.home.alsoToday.dueOn": "Due {date}",
  "learner.home.alsoToday.duePast": "Due {date}. It is still open for you.",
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
    useFormatter: () => ({
      dateTime: (value: Date) =>
        new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(value),
      relativeTime: () => "yesterday",
    }),
  };
});

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function classwork(overrides: Partial<LearnerClassworkEntry> = {}): LearnerClassworkEntry {
  return {
    id: "entry-1",
    sourceType: "google_classroom",
    priorityReason: null,
    state: "assigned",
    dueAt: null,
    item: {
      id: "item-1",
      itemKind: "assignment",
      title: "Reading response",
      dueAt: null,
      maxPoints: null,
      alternateUrl: null,
      deletedAt: null,
    },
    course: { id: "c1", name: "ELA", provider: "google_classroom", alternateUrl: null },
    sourceStatus: null,
    practiceStatus: "not_started" as LearnerClassworkEntry["practiceStatus"],
    ...overrides,
  };
}

function homework(overrides: Partial<HomeworkAssignment> = {}): HomeworkAssignment {
  return {
    id: "hw-1",
    subject: "math",
    status: "READY",
    problemCount: 5,
    createdAt: "2026-05-11T09:00:00.000Z",
    ...overrides,
  } as HomeworkAssignment;
}

describe("buildAlsoTodayRows", () => {
  it("keeps the real deadline the server gave a row", () => {
    const rows = buildAlsoTodayRows({
      classwork: [classwork({ dueAt: "2026-05-15T00:00:00.000Z" })],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].dueAt).toBe("2026-05-15T00:00:00.000Z");
    expect(rows[0].href).toBe("/learner/classwork/item-1");
  });

  it("never invents a deadline for homework, whose wire carries none", () => {
    const rows = buildAlsoTodayRows({ homework: [homework()] });
    expect(rows).toHaveLength(1);
    expect(rows[0].dueAt).toBeNull();
  });

  it("drops rows the server gave no title, rather than labelling a link with an id", () => {
    const rows = buildAlsoTodayRows({
      classwork: [classwork({ item: { ...classwork().item!, title: "   " } })],
    });
    expect(rows).toHaveLength(0);
  });

  it("skips homework that is not open", () => {
    const rows = buildAlsoTodayRows({ homework: [homework({ status: "COMPLETED" })] });
    expect(rows).toHaveLength(0);
  });

  it("orders dated work first, soonest deadline leading", () => {
    const rows = buildAlsoTodayRows({
      classwork: [
        classwork({ id: "e2", item: { ...classwork().item!, id: "later", title: "Later" }, dueAt: "2026-05-20T00:00:00.000Z" }),
        classwork({ id: "e3", item: { ...classwork().item!, id: "sooner", title: "Sooner" }, dueAt: "2026-05-14T00:00:00.000Z" }),
      ],
      homework: [homework()],
    });
    expect(rows.map((r) => r.id)).toEqual(["sooner", "later", "hw-1"]);
  });

  it("caps the list instead of filling the screen", () => {
    const rows = buildAlsoTodayRows({
      homework: [homework({ id: "a" }), homework({ id: "b" }), homework({ id: "c" }), homework({ id: "d" })],
    });
    expect(rows).toHaveLength(3);
  });

  it("never repeats the row already shown as the mission", () => {
    const rows = buildAlsoTodayRows({ homework: [homework({ id: "hw-1" })], excludeIds: ["hw-1"] });
    expect(rows).toHaveLength(0);
  });
});

let root: Root | null = null;
let host: HTMLElement;

function render(rows: AlsoTodayRow[]) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root!.render(
      <AlsoTodayList
        rows={rows}
        presentation={learnerHomePresentation("standard", "g35")}
        hitTarget={48}
      />,
    );
  });
  return host;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  host?.remove();
});

describe("AlsoTodayList rendering", () => {
  it("renders nothing at all when there are no real rows", () => {
    const el = render([]);
    expect(el.querySelector('[data-testid="also-today"]')).toBeNull();
    expect(el.textContent).toBe("");
  });

  it("renders one list item per row, with a due chip only where a deadline is real", () => {
    const el = render([
      {
        id: "item-1",
        title: "Reading response",
        source: "classwork",
        context: "ELA",
        dueAt: new Date(Date.now() + 26 * 60 * 60 * 1000).toISOString(),
        href: "/learner/classwork/item-1",
      },
      {
        id: "hw-1",
        title: "math",
        source: "homework",
        context: null,
        dueAt: null,
        href: "/learner/homework/hw-1",
      },
    ]);
    expect(el.querySelectorAll("li")).toHaveLength(2);
    expect(el.querySelectorAll('[data-testid="also-today-due"]')).toHaveLength(1);
    expect(el.textContent).toContain("Reading response");
    expect(el.textContent).not.toContain("%");
  });

  it("names homework chips outside the tutor subjects by their display name, never a key path (design sweep A5)", () => {
    const row = (id: string, title: string): AlsoTodayRow => ({ id, title, source: "homework", context: null, dueAt: null, href: `/learner/homework/${id}` });
    const el = render([row("hw-1", "reading"), row("hw-2", "social_studies"), row("hw-3", "other")]);
    expect(el.textContent).toContain("Homework: Reading");
    expect(el.textContent).toContain("Homework: Social Studies");
    expect(el.textContent).toContain("Homework: Other");
    expect(el.textContent).not.toMatch(/tutors\.subjects|subjectNames\.|social_studies/);
  });
});
