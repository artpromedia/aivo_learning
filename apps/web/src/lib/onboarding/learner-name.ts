/**
 * The longest name a learner can be saved with.
 *
 * identity-svc stores the name in a 255-character column and refuses a longer
 * one (services/identity-svc/src/lib/learner-name.ts holds the same number).
 * The parent BFF refuses it before any store, and the web and native name
 * fields stop at this length, so a parent never types a name that cannot be
 * saved. Counted as `String.length`, which is what `maxLength` on an input
 * and on a React Native TextInput count.
 */
export const LEARNER_NAME_MAX_LENGTH = 255;

/**
 * The `name` part of a link from one onboarding step to the next: `&name=…`
 * when the page has the learner's real name, nothing when it does not.
 *
 * A page with no name shows a translated stand-in (`onboarding.yourChild`).
 * That stand-in is copy, not a name: carried in the link, the next page would
 * show it as the learner's name, in whatever language the first page was in.
 */
export function learnerNameParam(name: string | null | undefined): string {
  return name ? `&name=${encodeURIComponent(name)}` : "";
}
