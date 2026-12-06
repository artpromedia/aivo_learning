/**
 * D4 (as amended 2026-12-06): NON_VERBAL and PRE_SYMBOLIC are served only
 * from an authored variant (`human`, `generated_reviewed`, or `agent_checked`
 * that passes the floor checks), never from a template. Coverage tests ask
 * the runtime whether a pack has servable content at a level instead of
 * assuming every level composes, so they keep passing as new content lands.
 * STANDARD, SUPPORTED and LOW_VERBAL are always expected to compose.
 */
import assert from "node:assert/strict";
import { activityDeliveryAtLevel } from "@aivo/tutor-runtime";
import { levelVariantFindings, type Activity, type ContentPack, type TutorFunctioningLevel } from "@aivo/content-pack";

export const AUTHORED_ONLY_LEVELS: ReadonlySet<string> = new Set(["NON_VERBAL", "PRE_SYMBOLIC"]);

/** Whether any of these packs can serve `skillId` at `level` today. */
export function levelHasServableContent(
  packs: ReadonlyArray<Pick<ContentPack, "activities" | "subject">>,
  skillId: string,
  level: TutorFunctioningLevel | string,
): boolean {
  if (!AUTHORED_ONLY_LEVELS.has(level)) return true;
  return packs.some((pack) =>
    pack.activities.some(
      (a) =>
        a.skillId === skillId &&
        activityDeliveryAtLevel(a, level as TutorFunctioningLevel, pack.subject).status === "served",
    ),
  );
}

const TEST_REVIEW = {
  writer: "test-fixture-writer",
  reviewer: "test-fixture-reviewer",
  reviewedAt: "2026-12-06T00:00:00.000Z",
  batch: "test-only",
} as const;

/**
 * TEST ONLY. A copy of `pack` whose activities for `skillIds` carry an
 * `agent_checked` NON_VERBAL variant that passes the floor checks (two
 * choices, short labels, a prompt that is a different task). For tests about
 * something other than level coverage (access methods, replanning); never
 * applied to real pack content.
 */
export function withTestAgentCheckedVariants<P extends ContentPack>(pack: P, skillIds: readonly string[]): P {
  const level = "NON_VERBAL" as const;
  const activities = pack.activities.map((a): Activity => {
    if (!skillIds.includes(a.skillId)) return a;
    const base = a.adaptations?.variants?.[level] ?? a.adaptations?.variants?.STANDARD;
    if (!base) return a;
    const correct = (a.choices ?? []).find((c: any) => c.correct) ?? a.choices?.[0];
    const other = (a.choices ?? []).find((c) => c !== correct);
    const choices = [correct, other]
      .filter((c): c is NonNullable<typeof c> => Boolean(c))
      .map((c) => ({ ...c, label: String(c.label).split(/\s+/).slice(0, 3).join(" ") }));
    const variant = {
      ...base,
      prompt: "Choose the one that fits.",
      ...(choices.length ? { choices } : {}),
      authoredBy: "agent_checked" as const,
      agentReview: { ...TEST_REVIEW },
    };
    const next = { ...a, adaptations: { ...a.adaptations, variants: { ...a.adaptations?.variants, [level]: variant } } } as Activity;
    assert.deepEqual(levelVariantFindings(next, level, String(pack.subject)), [], `test fixture ${a.id} must pass the floor checks`);
    return next;
  });
  return { ...pack, activities };
}
