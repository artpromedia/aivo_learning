// @vitest-environment jsdom
/** FX04: per-tutor readiness on the hub, topic intake outcomes, and readiness-marked lesson gates. */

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
const notificationApi = vi.hoisted(() => ({
  getNotificationPreferences: vi.fn(),
  updateNotificationPreferences: vi.fn(),
}));
vi.mock("@/lib/api", () => notificationApi);
const listTutors = vi.fn();
vi.mock("@/lib/api/lesson-shell", () => ({ listLessonShellTutors: (...a: unknown[]) => listTutors(...a) }));

import { TutorCard } from "../StagesClient";
import { TopicIntake, topicIntakeHref, suggestedTutors } from "../TopicIntake";
import { LessonStateScreen } from "../lesson-shell/LessonStateScreen";
import { updateNotificationPreferences } from "@/lib/api";
import {
  FIXTURE_INTAKE_OPEN_TOPIC,
  FIXTURE_INTAKE_RESOLVED,
  FIXTURE_INTAKE_UNRESOLVED,
  FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER,
} from "@aivo/ui-state-contracts";
import {
  getTutorReadiness,
  effectiveReadiness,
  readinessFromTutorsPayload,
  TUTOR_READINESS_STUB,
  TUTOR_READINESS_STUB_MAP,
  type TutorReadiness,
} from "@/lib/api/tutor-readiness";
import { adaptTopicIntake } from "@/lib/api/topic-intake";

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
  afterEach(() => {
    listTutors.mockReset();
    delete process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS;
  });

  it("reads the per-learner readiness map, never defaults to ready", () => {
    const rows = readinessFromTutorsPayload({
      readiness: {
        nova: { readiness: "ready", nextLessonTitle: "Fractions", deliveryBand: "3" },
        sage: {},
        spark: { readiness: "bogus" },
        chrono: { readiness: "none", nextLessonTitle: null, deliveryBand: null },
      },
    });
    expect(rows).toEqual([
      { tutorSlug: "nova", readiness: "ready", nextLessonTitle: "Fractions", deliveryBand: "3" },
      { tutorSlug: "chrono", readiness: "none", nextLessonTitle: null, deliveryBand: null },
    ]);
    expect(effectiveReadiness(rows[0])).toBe("ready");
    expect(effectiveReadiness(rows[1])).toBe("unavailable");
    expect(readinessFromTutorsPayload(undefined)).toEqual([]);
    expect(readinessFromTutorsPayload({ tutors: [{ slug: "nova", readiness: "ready" }] })).toEqual([]);
  });

  it("parses optional V2 readiness and ignores malformed V2 while retaining legacy data", () => {
    const preparation = { requestId: "job-1", status: "running", updatedAt: "2026-01-02T00:00:00Z" };
    const rows = readinessFromTutorsPayload({
      readiness: {
        nova: {
          readiness: "preparing",
          readinessV2: {
            state: "preparing",
            reasons: ["curriculum_missing"],
            nextBasis: "fresh_start",
            preparation,
            asOf: "2026-01-02T00:00:00Z",
            etag: "v2-1",
            objective: { id: "obj-1", version: null, title: "Fractions" },
          },
        },
        sage: { readiness: "none", readinessV2: { state: "ready" } },
      },
    });
    expect(rows[0].readinessV2?.preparation).toEqual(preparation);
    expect(effectiveReadiness(rows[0])).toBe("preparing");
    expect(rows[1].readinessV2).toBeUndefined();
    expect(effectiveReadiness(rows[1])).toBe("unavailable");
  });

  it("the legacy stub matches the canonical fixture's legacy readiness fields", () => {
    const legacyFields = Object.fromEntries(
      Object.entries(FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER.readiness).map(
        ([slug, { readiness, nextLessonTitle, deliveryBand }]) =>
          [slug, { readiness, nextLessonTitle, deliveryBand }],
      ),
    );
    expect(TUTOR_READINESS_STUB_MAP).toEqual(legacyFields);
    expect(readinessFromTutorsPayload({ readiness: TUTOR_READINESS_STUB_MAP }))
      .toEqual(readinessFromTutorsPayload(FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER));
  });

  it("asks the tutors route for this learner and adapts the real payload", async () => {
    listTutors.mockResolvedValue({ status: "success", data: FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER });
    const result = await getTutorReadiness("l1");
    expect(listTutors).toHaveBeenCalledWith("l1");
    expect(result.status).toBe("ok");
    expect(result.rows.map((r) => [r.tutorSlug, r.readiness])).toEqual([
      ["nova", "ready"],
      ["sage", "practice_only"],
      ["pixel", "preparing"],
      ["muse", "none"],
    ]);
  });

  it("no learner or a failed read is no claim (stubs only behind the flag)", async () => {
    expect(await getTutorReadiness(null)).toEqual({ status: "error", rows: [] });
    expect(listTutors).not.toHaveBeenCalled();
    listTutors.mockRejectedValue(new Error("down"));
    expect(await getTutorReadiness("l1")).toEqual({ status: "error", rows: [] });
    process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS = "1";
    expect(await getTutorReadiness("l1")).toEqual({ status: "error", rows: TUTOR_READINESS_STUB });
  });
});

describe("hub TutorCard readiness (FX04)", () => {
  it("renders all four states and never drops a tutor", () => {
    render(
      <div>
        {TUTOR_READINESS_STUB.map((r: TutorReadiness) => (
          <TutorCard key={r.tutorSlug} tutor={tutor(r.tutorSlug, r.tutorSlug.toUpperCase())} promise="p" forYou={false} recent={false} radius={16} readiness={r} />
        ))}
      </div>,
    );
    for (const r of TUTOR_READINESS_STUB) expect(q(`tutors-card-${r.tutorSlug}`)).not.toBeNull();
    expect(q("tutors-card-nova-readiness-ready")?.textContent).toBe("Starts with Put fractions on a number line");
    expect(q("tutors-card-sage-readiness-practice_only")?.textContent).toBe("Practice today");
    expect(q("tutors-card-pixel-readiness-preparing")?.textContent).toBe("Not ready at your level yet");
    expect(q("tutors-card-muse-readiness-none")?.textContent).toBe("Not ready at your level yet");
    expect(q("tutors-card-pixel")?.getAttribute("aria-disabled")).toBeNull();
    expect(q("tutors-card-pixel")?.getAttribute("href")).toBe("/learner/stages/pixel");
    expect(q("tutors-card-muse-unlocked")?.textContent).toContain("See why");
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

  it("adapts the three frozen outcomes and builds the shell href", () => {
    const resolved = adaptTopicIntake(FIXTURE_INTAKE_RESOLVED);
    expect(topicIntakeHref(resolved)).toBe(`/learner/stage/nova?graphSkillId=${encodeURIComponent(FIXTURE_INTAKE_RESOLVED.graphSkillId)}`);
    const open = adaptTopicIntake(FIXTURE_INTAKE_OPEN_TOPIC);
    expect(open).toEqual({ kind: "open_topic", topic: FIXTURE_INTAKE_OPEN_TOPIC.openTopic.subjectText, tutorSlug: FIXTURE_INTAKE_OPEN_TOPIC.prepareTutorSlug });
    expect(topicIntakeHref(open)).toBe(
      `/learner/stage/${FIXTURE_INTAKE_OPEN_TOPIC.prepareTutorSlug}?topic=${encodeURIComponent(FIXTURE_INTAKE_OPEN_TOPIC.openTopic.subjectText)}`,
    );
    const general = adaptTopicIntake({ ...FIXTURE_INTAKE_OPEN_TOPIC, openTopic: { ...FIXTURE_INTAKE_OPEN_TOPIC.openTopic, tutorSlug: "general" }, prepareTutorSlug: "spark" });
    expect(general).toMatchObject({ kind: "open_topic", tutorSlug: "spark" });
    const un = adaptTopicIntake(FIXTURE_INTAKE_UNRESOLVED);
    expect(un).toEqual({ kind: "unresolved", tutorSlug: FIXTURE_INTAKE_UNRESOLVED.tutorSlug ?? null });
    expect(topicIntakeHref(un)).toBeNull();
    expect(adaptTopicIntake({ kind: "resolved", tutorSlug: "nova", graphSkillId: "x" })).toEqual({ kind: "unresolved", tutorSlug: "nova" });
    expect(suggestedTutors({ kind: "unresolved", tutorSlug: "chrono" })).toEqual(["chrono", "nova", "sage"]);
    expect(suggestedTutors({ kind: "unresolved", tutorSlug: null })).toEqual(["nova", "sage", "spark"]);
  });

  it("renders against the live route without the stub flag", () => {
    render(<TopicIntake learnerId="l1" />);
    expect(q("topic-intake")).not.toBeNull();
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

  it("resolved opens the tutor shell with the objective", async () => {
    process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS = "1";
    render(<TopicIntake learnerId="l1" />);
    await type("fractions");
    expect(push).toHaveBeenCalledWith(`/learner/stage/nova?graphSkillId=${encodeURIComponent(FIXTURE_INTAKE_RESOLVED.graphSkillId)}`);
  });

  it("an open topic opens the server-chosen shell carrying the topic", async () => {
    process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS = "1";
    render(<TopicIntake learnerId="l1" />);
    await type("volcanoes");
    expect(push).toHaveBeenCalledWith(`/learner/stage/${FIXTURE_INTAKE_OPEN_TOPIC.prepareTutorSlug}?topic=volcanoes`);
  });

  it("unresolved renders a kind retry with three tutors, the detected one first", async () => {
    process.env.NEXT_PUBLIC_AIVO_CONTRACT_STUBS = "1";
    render(<TopicIntake learnerId="l1" />);
    await type("?");
    expect(push).not.toHaveBeenCalled();
    expect(q("topic-intake-unresolved")?.textContent).toContain("Let's try that another way");
    const links = document.querySelectorAll('[data-testid^="topic-intake-suggestion-"]');
    expect(links.length).toBe(3);
    if (FIXTURE_INTAKE_UNRESOLVED.tutorSlug) {
      expect(links[0].getAttribute("data-testid")).toBe(`topic-intake-suggestion-${FIXTURE_INTAKE_UNRESOLVED.tutorSlug}`);
    }
  });
});

describe("no_lesson_for_grade — preparing marker (FX04)", () => {
  it("shows the honest no-lesson state without promising a readiness notification", () => {
    const props = { state: "empty_curriculum", tutor: null, tutorSlug: "spark", learnerId: "l1", context: { reason: "no_lesson_for_grade" }, onRetry: () => {} } as unknown as Parameters<typeof LessonStateScreen>[0];
    vi.mocked(updateNotificationPreferences).mockClear();
    render(<LessonStateScreen {...props} preparing />);
    expect(document.body.textContent).toContain("doesn't have a lesson for your level yet");
    expect(document.body.textContent).not.toMatch(/being prepared|ready soon|let you know|tell me when/i);
    expect(q("lesson-preparing-notify")).toBeNull();
    expect(q("lesson-gate-pick-another-tutor")?.textContent).toBe("Pick another tutor");
    expect(q("lesson-gate-pick-another-tutor")?.getAttribute("href")).toBe("/learner/stages");
    expect(q("lesson-gate-back")?.textContent).toBe("Back to my tutors");
    expect(updateNotificationPreferences).not.toHaveBeenCalled();
  });
});
