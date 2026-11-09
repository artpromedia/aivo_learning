/**
 * FX04 — "What do you want to learn?" (IX01 item 6, frozen in
 * docs/launch-redteam-2026-10-27/changes/IX01-contracts.md).
 *
 * POST /api/learning/lesson-shell/intake answers the `state` union. The
 * result is only a suggestion: prepare re-validates the graph skill
 * (`objectiveGraphSkillId`) or open topic the client echoes back.
 */
import type { Result } from "../contracts/types";
import {
  FIXTURE_INTAKE_OPEN_TOPIC,
  FIXTURE_INTAKE_RESOLVED,
  FIXTURE_INTAKE_UNRESOLVED,
  type IntakePayload,
} from "@aivo/ui-state-contracts";
import { viaServiceWrite } from "./wire/transport";
import { contractStubsEnabled } from "./tutor-readiness";

export type TopicIntakeResult =
  | { kind: "resolved"; tutorSlug: string; graphSkillId: string; skillTitle: string | null }
  | { kind: "open_topic"; topic: string; tutorSlug: string }
  | { kind: "unresolved"; tutorSlug: string | null };

export function adaptTopicIntake(w: unknown): TopicIntakeResult {
  const p = (w ?? {}) as Record<string, unknown>;
  if (p.state === "resolved" && typeof p.tutorSlug === "string" && typeof p.graphSkillId === "string") {
    return {
      kind: "resolved",
      tutorSlug: p.tutorSlug,
      graphSkillId: p.graphSkillId,
      skillTitle: typeof p.skillTitle === "string" ? p.skillTitle : null,
    };
  }
  const open = p.openTopic as { subjectText?: unknown } | undefined;
  // openTopic.tutorSlug may be "general" (display only); prepareTutorSlug is
  // always a real shell, so the lesson opens there.
  if (p.state === "open_topic" && typeof p.prepareTutorSlug === "string" && typeof open?.subjectText === "string") {
    return { kind: "open_topic", topic: open.subjectText, tutorSlug: p.prepareTutorSlug };
  }
  return { kind: "unresolved", tutorSlug: typeof p.tutorSlug === "string" ? p.tutorSlug : null };
}

function stubIntake(text: string): IntakePayload {
  const lower = text.toLowerCase();
  if (/fraction|math|number/.test(lower)) return FIXTURE_INTAKE_RESOLVED;
  if (lower.trim().length > 2) {
    return {
      ...FIXTURE_INTAKE_OPEN_TOPIC,
      openTopic: { ...FIXTURE_INTAKE_OPEN_TOPIC.openTopic, subjectText: text.trim().slice(0, 200) },
    };
  }
  return FIXTURE_INTAKE_UNRESOLVED;
}

export async function submitTopicIntake(learnerId: string, text: string): Promise<Result<TopicIntakeResult>> {
  if (contractStubsEnabled()) return { status: "success", data: adaptTopicIntake(stubIntake(text)) };
  return viaServiceWrite<IntakePayload, TopicIntakeResult>(
    "learning",
    "/api/learning/lesson-shell/intake",
    { method: "POST", body: { learnerId, text } },
    (w) => adaptTopicIntake(w),
    async () => ({ status: "error", error: { code: "LEARNING_SERVICE_UNCONFIGURED", message: "Topic intake is unavailable right now.", ref: "AIVO-LEARN-503" } }),
  );
}
