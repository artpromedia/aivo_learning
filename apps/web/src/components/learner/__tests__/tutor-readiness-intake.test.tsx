// @vitest-environment jsdom
/** FX04: per-tutor readiness on the hub, topic intake outcomes, the "being prepared" state. */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { SessionSummary, TutorShellIdentity } from "@aivo/lesson-shell";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useFormatter: () => ({ dateTime: (d: Date) => d.toISOString() }),
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
  };
});

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/lib/api", () => ({ getNotificationPreferences: vi.fn(), updateNotificationPreferences: vi.fn() }));
vi.mock("@/lib/api/lesson-shell", () => ({ listLessonShellTutors: vi.fn() }));

import { TutorCard } from "../StagesClient";
import { TopicIntake, topicIntakeHref } from "../TopicIntake";
import { LessonStateScreen } from "../lesson-shell/LessonStateScreen";
import { readinessFromTutorsPayload, adaptTopicIntake, TUTOR_READINESS_STUB, type TutorReadiness } from "@/lib/api/tutor-readiness";

const tutor = (id: string, name: string) => ({ id, name, subject: "math", unlocked: true, tier: "core" }) as unknown as Parameters<typeof TutorCard>[0]["tutor"];
const q = (id: string) => document.querySelector(`[data-testid="${id}"]`);

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

describe("tutor readiness contract (FX04 / IX01 item 5)", () => {
  it("keeps only rows with a known readiness, never defaults to ready", () => {
    const rows = readinessFromTutorsPayload([
      { slug: "nova", readiness: "ready", nextLessonTitle: "Fractions" },
      { slug: "sage" },
      { slug: "spark", readiness: "bogus" },
      { tutorSlug: "chrono", readiness: "none" },
    ]);
    expect(rows).toEqual([
      { tutorSlug: "nova", readiness: "ready", nextLessonTitle: "Fractions" },
      { tutorSlug: "chrono", readiness: "none", nextLessonTitle: null },
    ]);
    expect(readinessFromTutorsPayload(undefined)).toEqual([]);
  });
});

describe("hub TutorCard readiness (FX04)", () => {
  const cases: Array<[TutorReadiness, string | null]> = TUTOR_READINESS_STUB.map((r) => [r, null]);
  it("renders all four states and never drops a tutor", () => {
    render(
      <div>
        {cases.map(([r]) => (
          <TutorCard key={r.tutorSlug} tutor={tutor(r.tutorSlug, r.tutorSlug.toUpperCase())} promise="p" forYou={false} recent={false} radius={16} readiness={r} />
        ))}
      </div>,
    );
    for (const [r] of cases) expect(q(`tutors-card-${r.tutorSlug}`)).not.toBeNull();
    expect(q("tutors-card-nova-readiness-ready")?.textContent).toBe("Next: Fractions on a number line");
    expect(q("tutors-card-sage-readiness-practice_only")?.textContent).toBe("Practice today");
    expect(q("tutors-card-spark-readiness-preparing")?.textContent).toBe("A lesson for your level is being prepared");
    expect(q("tutors-card-chrono-readiness-none")?.textContent).toBe("No lesson here yet");
    expect(q("tutors-card-spark")?.getAttribute("aria-disabled")).toBe("true");
    expect(q("tutors-card-spark")?.getAttribute("href")).toBe("#");
    expect(q("tutors-card-chrono-unlocked")?.textContent).toContain("See why");
  });

  it("no readiness = unlabelled card that still taps through", () => {
    render(<TutorCard tutor={tutor("nova", "Nova")} promise="p" forYou={false} recent={false} radius={16} />);
    expect(document.querySelector('[data-testid^="tutors-card-nova-readiness"]')).toBeNull();
    expect(q("tutors-card-nova")?.getAttribute("href")).toBe("/learner/stages/nova");
  });
});

describe("topic intake (FX04 / IX01 item 6)", () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS;
    push.mockReset();
  });

  it("adapts the three outcomes and builds the shell href", () => {
    const resolved = adaptTopicIntake({ tutorSlug: "nova", graphSkillId: "math.fractions", gradeTarget: "4", confidence: 0.9 });
    expect(topicIntakeHref(resolved)).toBe("/learner/stage/nova?graphSkillId=math.fractions");
    const general = adaptTopicIntake({ kind: "open_topic", topic: "volcanoes", tutorSlug: "general" });
    expect(topicIntakeHref(general)).toBeNull();
    const open = adaptTopicIntake({ kind: "open_topic", topic: "volcanoes", tutorSlug: "spark" });
    expect(topicIntakeHref(open)).toBe("/learner/stage/spark?topic=volcanoes");
    const un = adaptTopicIntake({ state: "unresolved", suggestions: ["nova", "sage", "chrono", "spark"] });
    expect(un).toEqual({ kind: "unresolved", suggestions: ["nova", "sage", "chrono"] });
    expect(topicIntakeHref(un)).toBeNull();
  });

  it("is hidden while the intake route is not live", () => {
    render(<TopicIntake learnerId="l1" />);
    expect(q("topic-intake")).toBeNull();
  });

  const type = async (value: string) => {
    const input = q("topic-intake-input") as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setter.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      (q("topic-intake-submit") as HTMLButtonElement).click();
      await new Promise((r) => setTimeout(r, 0));
    });
  };

  it("happy path opens the tutor shell with the objective", async () => {
    process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS = "1";
    render(<TopicIntake learnerId="l1" />);
    await type("fractions");
    expect(push).toHaveBeenCalledWith("/learner/stage/nova?graphSkillId=math.fractions.number-line");
  });

  it("a general open topic asks the learner to pick a tutor, carrying the topic", async () => {
    process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS = "1";
    render(<TopicIntake learnerId="l1" />);
    await type("volcanoes");
    expect(push).not.toHaveBeenCalled();
    expect(q("topic-intake-choose-tutor")?.textContent).toContain("Pick a tutor for a lesson on volcanoes");
    expect(q("topic-intake-suggestion-spark")?.getAttribute("href")).toBe("/learner/stage/spark?topic=volcanoes");
  });

  it("unresolved renders a kind retry with suggested tutors", async () => {
    process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS = "1";
    render(<TopicIntake learnerId="l1" />);
    await type("?");
    expect(push).not.toHaveBeenCalled();
    expect(q("topic-intake-unresolved")?.textContent).toContain("Let's try that another way");
    expect(document.querySelectorAll('[data-testid^="topic-intake-suggestion-"]').length).toBe(3);
  });
});

describe("no_lesson_for_grade — being prepared (FX04)", () => {
  it("shows the preparing variant with a notify opt-in", () => {
    const props = { state: "empty_curriculum", tutor: null, tutorSlug: "spark", learnerId: "l1", context: { reason: "no_lesson_for_grade" }, onRetry: () => {} } as unknown as Parameters<typeof LessonStateScreen>[0];
    render(<LessonStateScreen {...props} preparing />);
    expect(document.body.textContent).toContain("is preparing a lesson for your level");
    expect(q("lesson-preparing-notify")?.textContent).toContain("Tell me when it's ready");
  });
});
