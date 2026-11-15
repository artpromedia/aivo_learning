// @vitest-environment node
/**
 * O3 (owner accepted the recommended default on 2026-11-15): a targeted
 * `?topic=` or `?graphSkillId=` link skips the kindergarten switch the way
 * `?resume=` does, so the lesson shell teaches what the link names. A bare
 * launch still asks the K switch.
 *
 * Renders the real server page with the session and the three stage
 * components stubbed to markers that echo their props.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => ({ id: "learner-1", role: "learner", tenantId: "tenant-1", name: "Ada" }),
  getSession: async () => ({ userId: "learner-1", role: "learner", tenantId: "tenant-1" }),
}));
vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/server/services/compliance/consent", () => ({ hasSpeechCaptureConsent: async () => false }));
vi.mock("@/components/learner/lesson-shell/LessonShellClient", () => ({
  LessonShellClient: (props: { openTopic?: string; graphSkillId?: string; resumeSessionId?: string }) => (
    <div
      data-testid="lesson-shell"
      data-topic={props.openTopic ?? ""}
      data-skill={props.graphSkillId ?? ""}
      data-resume={props.resumeSessionId ?? ""}
    />
  ),
}));
vi.mock("@/components/learner/kindergarten/KStageClient", () => ({ KStageClient: () => <div data-testid="k-stage" /> }));
vi.mock("@/components/learner/kindergarten/KStageSwitch", () => ({
  KStageSwitch: ({ fallback }: { fallback: React.ReactNode }) => <div data-testid="k-switch">{fallback}</div>,
}));

import TutorStagePage from "../page";

async function render(searchParams: Record<string, string>) {
  return renderToStaticMarkup(
    await TutorStagePage({ params: Promise.resolve({ tutorId: "nova" }), searchParams: Promise.resolve(searchParams) }),
  );
}

describe("learner stage entry and the kindergarten switch (O3)", () => {
  it("a bare launch asks the K switch", async () => {
    const html = await render({});
    expect(html).toContain('data-testid="k-switch"');
  });

  it.each([
    ["topic", { topic: "dinosaurs" }, 'data-topic="dinosaurs"'],
    ["graphSkillId", { graphSkillId: "aivo.math.k.count-to-ten" }, 'data-skill="aivo.math.k.count-to-ten"'],
  ])("a %s= link goes straight to the lesson shell with its target", async (_label, params, target) => {
    const html = await render(params);
    // Old page: both links went through the K switch, which drops the target for a K learner.
    expect(html).not.toContain('data-testid="k-switch"');
    expect(html).toContain('data-testid="lesson-shell"');
    expect(html).toContain(target);
  });

  it("an exact resume still skips the K switch", async () => {
    const html = await render({ resume: "sess-abc-12345" });
    expect(html).not.toContain('data-testid="k-switch"');
    expect(html).toContain('data-resume="sess-abc-12345"');
  });

  it("a blank topic or graph skill is no target: the bare launch still asks the K switch", async () => {
    const html = await render({ topic: "   ", graphSkillId: "" });
    expect(html).toContain('data-testid="k-switch"');
  });
});
