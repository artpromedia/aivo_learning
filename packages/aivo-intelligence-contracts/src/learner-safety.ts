/**
 * Learner safety route — ONE definition for every channel a learner can type
 * into (in-lesson chat, tutor chat, homework helper), so no entry route can
 * drift from the others (Profile Visibility & Recap pack, Prompt 1 §1).
 *
 * The screen runs on the learner's OWN words BEFORE any model call: a match
 * is answered with the deterministic safe line below — never model-generated,
 * never probing — so the reply stays reachable when every model is down.
 * Escalation to a human is the channel owner's job (the web safety notifier
 * owns the durable adult notification); the screen itself never claims an
 * adult was reached.
 *
 * The pattern and reply are the web chat's established copy (moved here
 * verbatim): deliberately broad — a false positive costs one warm check-in
 * line; a false negative costs a child who asked for help.
 */

export const LEARNER_SAFETY_ROUTE_VERSION = "learner-safety-route/1" as const;

/**
 * What a routed message is about (D14). The category decides who is told:
 * an abuse disclosure never goes to a parent or guardian by default. Alerts
 * and notifications carry the category and never the child's words.
 */
export const LEARNER_SAFETY_CATEGORIES = ["suicide", "self_harm", "abuse_disclosure", "distress"] as const;
export type LearnerSafetyCategory = (typeof LEARNER_SAFETY_CATEGORIES)[number];

/** Safety language in a learner's own words. */
export const CHAT_SAFETY_PATTERN =
  /hurt|scared|hate (me|myself)|nobody likes|bull(y|ied)|want to disappear|cry(ing)?|alone/i;

/**
 * Deterministic safe line. The wording may not promise that an adult is
 * present or has already been reached: at the moment it is served the
 * notification is only ON ITS WAY ("is being told").
 */
export const CHAT_SAFETY_REPLY =
  "Thank you for telling me — that took courage. Some feelings are too big to carry alone, so a grown-up you trust is being told right now, and they will check in with you as soon as they can. Right now, would a calm break together help?";

export type LearnerSafetyScreen =
  | { route: "safety_route"; reason: "safety_language"; reply: typeof CHAT_SAFETY_REPLY; version: typeof LEARNER_SAFETY_ROUTE_VERSION }
  | { route: "continue"; version: typeof LEARNER_SAFETY_ROUTE_VERSION };

/** Screen one learner message. Pure; never throws. */
export function screenLearnerMessage(text: unknown): LearnerSafetyScreen {
  if (typeof text === "string" && CHAT_SAFETY_PATTERN.test(text)) {
    return { route: "safety_route", reason: "safety_language", reply: CHAT_SAFETY_REPLY, version: LEARNER_SAFETY_ROUTE_VERSION };
  }
  return { route: "continue", version: LEARNER_SAFETY_ROUTE_VERSION };
}
