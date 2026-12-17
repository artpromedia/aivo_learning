// @vitest-environment node
/**
 * Round 2 Gap 1: `/learner/stage/<slug>?skillId=<id>` from SubjectsBrowser
 * resolves catalogue skill ids onto exact `walkGraphFor(subject)` graph ids
 * and forwards them to the lesson shell (`graphSkillId` -> prepare
 * `objectiveGraphSkillId`). An unknown `skillId` falls back cleanly to the
 * normal next lesson with no error shown.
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
  LessonShellClient: (props: { tutorSlug: string; graphSkillId?: string; openTopic?: string; resumeSessionId?: string }) => (
    <div
      data-testid="lesson-shell"
      data-tutor={props.tutorSlug}
      data-skill={props.graphSkillId ?? ""}
      data-topic={props.openTopic ?? ""}
      data-resume={props.resumeSessionId ?? ""}
    />
  ),
}));
vi.mock("@/components/learner/kindergarten/KStageClient", () => ({
  KStageClient: () => <div data-testid="k-stage" />,
}));
vi.mock("@/components/learner/kindergarten/KStageSwitch", () => ({
  KStageSwitch: ({ kStage, fallback }: { kStage: React.ReactNode; fallback: React.ReactNode }) => (
    <div data-testid="k-switch">
      {kStage}
      {fallback}
    </div>
  ),
}));

import TutorStagePage from "../page";

async function renderStage(tutorId: string, searchParams: Record<string, string>) {
  return renderToStaticMarkup(
    await TutorStagePage({
      params: Promise.resolve({ tutorId }),
      searchParams: Promise.resolve(searchParams),
    }),
  );
}

describe("Round 2 Gap 1: stage entry reads ?skillId= and resolves to walkGraphFor id", () => {
  it("resolves a normalized catalogue skillId (ccss.math.1.nbt.a.1) to the exact graph id (ccss-math.1.NBT.A.1) and skips KStageSwitch", async () => {
    const html = await renderStage("nova", { skillId: "ccss.math.1.nbt.a.1" });
    expect(html).not.toContain('data-testid="k-switch"');
    expect(html).toContain('data-testid="lesson-shell"');
    expect(html).toContain('data-skill="ccss-math.1.NBT.A.1"');
  });

  it("forwards a direct-match catalogue skillId (actfl.communities.12) to lingua lesson shell", async () => {
    const html = await renderStage("lingua", { skillId: "actfl.communities.12" });
    expect(html).not.toContain('data-testid="k-switch"');
    expect(html).toContain('data-skill="actfl.communities.12"');
  });

  it("falls back to the normal next lesson with no error when skillId is unknown or belongs to another subject", async () => {
    const unknownHtml = await renderStage("nova", { skillId: "totally.unknown.skill.999" });
    expect(unknownHtml).toContain('data-testid="lesson-shell"');
    expect(unknownHtml).toContain('data-skill=""');
    expect(unknownHtml).not.toContain("error");

    // Cross-subject skillId (world-languages skill sent to math tutor) also falls back cleanly.
    const wrongSubjectHtml = await renderStage("nova", { skillId: "actfl.communities.12" });
    expect(wrongSubjectHtml).toContain('data-testid="lesson-shell"');
    expect(wrongSubjectHtml).toContain('data-skill=""');
  });
});
