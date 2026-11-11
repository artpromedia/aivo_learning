import { scoredAnswerValues } from "../../scored-answers.js";
import type { Lesson, Step } from "../../types.js";
import type { TeachingAttachContext } from "./types.js";
import type { ChronoWorkedExample } from "./chrono-examples.js";
import { chronoWorkedExample, resolveChronoTopic } from "./chrono-topic-map.js";
import type { ChronoTopicRow } from "./chrono-topic-map.js";
import { presentChronoModel } from "./chrono-presentation.js";
import { generateChronoMapTopic, generateChronoSourceTopic, generateChronoCauseTopic, generateChronoClaimTopic, generateChronoCivicTopic, generateChronoEconomicTopic, type ChronoSceneOptions } from "./chrono-scene-generators.js";
import {
  chronoTimelineFacts, chronoTimelineSegmentSchema,
  type ChronoTimelineSegment, type ChronoTimelineState,
} from "./chrono-timeline.js";

function normalized(value: string | number): string {
  return String(value).normalize("NFKC").trim().toLowerCase().replace(/[.!?]+$/g, "").replace(/\s+/g, " ");
}

export function generateChronoTimeline(
  example: ChronoWorkedExample,
  options: { segmentId: string; avoid?: ReadonlySet<string>; gradeBand?: string },
): ChronoTimelineSegment | null {
  const avoid = new Set([...(options.avoid ?? [])].map(normalized));
  const states = [example.demo, example.guided, example.fresh];
  if (states.some((state) => state.events.some((event) => avoid.has(normalized(event.label)) || avoid.has(normalized(event.time))))) return null;
  const early = options.gradeBand !== undefined && ["K", "1", "2"].includes(options.gradeBand);
  example = structuredClone(example);
  if (early) for (const state of [example.demo, example.guided, example.fresh]) state.yearStyle = "plain";
  const demo = structuredClone(example.demo);
  const facts = chronoTimelineFacts(demo);
  const first = facts.events.find((event) => event.id === facts.earliest[0])!;
  const last = facts.events.find((event) => event.id === facts.latest[0])!;
  const firstCaption = facts.earliest.length > 1
    ? `${facts.events.filter((event) => facts.earliest.includes(event.id)).map((event) => `“${event.label}”`).join(" and ")} share the earliest date, ${first.dateLabel}.`
    : `“${first.label}” comes first. Its date is ${first.dateLabel}.`;
  const lastCaption = facts.latest.length > 1
    ? `${facts.events.filter((event) => facts.latest.includes(event.id)).map((event) => `“${event.label}”`).join(" and ")} share the latest date, ${last.dateLabel}.`
    : `“${last.label}” comes last on this timeline, at ${last.dateLabel}.`;
  const displayedFirst = facts.events[0]!;
  const ordered: ChronoTimelineState = { ...demo, view: "ordered", focus: first.id };
  const task = (id: string, state: ChronoTimelineState) => ({
    id, state: { ...structuredClone(state), view: "cards" as const, focus: undefined },
    action: "pick-earliest" as const,
    prompt: early ? `In “${state.title}”, which happened first?` : `Use the dates in “${state.title}”: which event happened earliest?`,
    hints: ["Read the date on each card.", "Find the earliest date. A card shown first may not have happened first."] as [string, string],
  });
  const segment = chronoTimelineSegmentSchema.parse({
    version: "teaching-segment/v1", segmentId: options.segmentId, domain: "social_studies",
    path: "First we will put dated events in time order. Then you will try new event cards.",
    model: {
      kind: "chrono-timeline", construct: "chronological-order",
      beats: [
        { id: "inspect", caption: demo.context, state: { ...demo, view: "cards" } },
        {
          id: "find-first", caption: firstCaption,
          why: "The earliest date belongs first, even when its card is shown in the middle. Dates tell us the time order.",
          state: ordered,
        },
        {
          id: "compare", caption: lastCaption,
          why: "A timeline shows when events happen. Being earlier does not by itself prove that one event caused another.",
          state: { ...ordered, focus: last.id },
        },
      ],
      guided: task("guided", example.guided),
      misconception: {
        name: "card-order-is-time-order",
        claim: `Someone says: “The first card shown, ‘${displayedFirst.label}’, must come first in time.” Is that right?`,
        explanation: `Card order is not time order. “${displayedFirst.label}” is dated ${displayedFirst.dateLabel}, but “${first.label}” is earlier, at ${first.dateLabel}.`,
        reteach: [{
          id: "use-dates", caption: `Move the card “${first.label}” to the start of the timeline.`,
          why: `No event here has a date earlier than ${first.dateLabel}. We use the dates to order the cards.`,
          state: ordered,
        }],
      },
      fresh: task("fresh", example.fresh),
    },
  });
  return { ...segment, model: presentChronoModel(segment.model) };
}

/**
 * The scored answers a Chrono model must not show: correct choices, the
 * labels of an ordering task and scene targets, plus the integers inside
 * them (a year in an answer is an answer).
 *
 * This used to walk every string and number on every scored step. That set
 * included the step's own stage and kind ("guided", "order", "show"), the
 * tutor slug and mastery weights (10, 5), and the timeline and civic models
 * were refused for containing those words and digits, never for showing an
 * answer: all three registered Chrono omissions at 8907560b were this.
 */
function scoredContent(lesson: Lesson): ReadonlySet<string> {
  const tokens = new Set<string>();
  for (const value of scoredAnswerValues(lesson)) {
    tokens.add(normalized(value));
    if (typeof value === "string") for (const match of value.matchAll(/-?\d+/g)) tokens.add(normalized(match[0]));
  }
  tokens.delete("");
  return tokens;
}

export function generateChronoTopicSegment(row: ChronoTopicRow, options: ChronoSceneOptions) {
  if (row.status === "unresolved") return null;
  if (row.kind === "chrono-source-inquiry") return generateChronoSourceTopic(row.canonicalSkillId, { ...options, gradeBand: row.gradeBand });
  if (row.kind === "chrono-cause-consequence") return generateChronoCauseTopic(row.canonicalSkillId, { ...options, gradeBand: row.gradeBand });
  if (row.kind === "chrono-claim-check") return generateChronoClaimTopic(row.canonicalSkillId, options);
  if (row.kind === "chrono-civic-process") return generateChronoCivicTopic(row.canonicalSkillId, options);
  if (row.kind === "chrono-economic-choice") return generateChronoEconomicTopic(row.canonicalSkillId, options);
  if (row.kind === "chrono-place-map") return generateChronoMapTopic(row.canonicalSkillId, options);
  const example = chronoWorkedExample(row);
  return example ? generateChronoTimeline(example, { ...options, gradeBand: row.gradeBand }) : null;
}

export function attachChronoTeaching(lesson: Lesson, ctx: TeachingAttachContext): Lesson {
  if (ctx.tutorSlug !== "chrono") return lesson;
  const index = lesson.steps.findIndex((step) => step.stage === "learn" && step.kind === "teach" && !step.teaching && !/~reteach|~a\d+(?:-|$)/.test(step.id));
  if (index < 0) return lesson;
  const row = resolveChronoTopic([...(ctx.graphSkillIds ?? []), ...(ctx.skillCode ? [ctx.skillCode] : [])]);
  if (!row) return lesson;
  const segment = generateChronoTopicSegment(row, {
    segmentId: `${ctx.templateId}#${lesson.steps[index]!.id}/chrono`.slice(0, 80),
    avoid: scoredContent(lesson),
  });
  if (!segment) return lesson;
  const steps = lesson.steps.slice();
  // The shared wire validator accepts registered domain models; Step's static type is Nova-only.
  steps[index] = { ...steps[index]!, teaching: segment as unknown as Step["teaching"] };
  return { ...lesson, steps };
}
