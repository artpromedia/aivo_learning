/**
 * CX11 (CT8): content may not demand eye contact, and may not score masking
 * as the right answer.
 *
 * Masking is hiding or suppressing how a learner naturally moves, looks,
 * feels or regulates (still hands, a forced smile, hidden feelings, eye
 * contact) so as to appear typical. Many autistic and ADHD learners listen
 * and engage without eye contact or stillness, and teaching otherwise marks
 * their way of attending as wrong.
 *
 * Two rules, both errors in the publish floor (`validateAuthoredPackFloor`):
 * - `eye_contact_demand`: any learner-facing text that asks for or rewards
 *   eye contact. A mention in a clause that negates it, makes it optional or
 *   offers an alternative ("eye contact is never required", "avoids eye
 *   contact", "a non-eye-contact cue", "eye contact or a look toward the
 *   room", "works just as well as direct eye contact", "more focused ...
 *   than making eye contact") is not a demand. The cue must be within a
 *   few words of the mention, in the same sentence. A
 *   distractor (a choice marked incorrect) is not checked: a wrong answer that
 *   demands eye contact teaches that the demand is wrong. In a rubric only the
 *   top level is checked; lower levels describe weaker work.
 * - `masking_scored_correct`: a correct choice, an expected answer or a
 *   rubric's top level that rewards a masking behaviour ("quiet hands", "hide
 *   your feelings", "pretend you're fine", "fake a smile", "act normal").
 *   Stillness that is the skill itself (a balance pose, a freeze game, a rest
 *   in music) is not in the list: the list names the behaviours, not every
 *   still body.
 * - `listening_posture_demand`: any learner-facing text that ties listening
 *   to a still or folded body ("Show me listening: hands in lap", "listening
 *   position: sit still"). It is checked in prompts too, because the prompt
 *   is where the demand is made; a sentence that negates it is not a demand.
 * The rules match English text. Other languages are not checked yet.
 */
import type { Activity, ContentPack, ContentPackIssue, LevelVariant, Rubric } from "./types.js";

export type NeurodiversityLintRule = "eye_contact_demand" | "masking_scored_correct" | "listening_posture_demand";

export interface NeurodiversityLintFinding {
  rule: NeurodiversityLintRule;
  activityId: string;
  /** Where in the activity, e.g. `choices[1].label` or `variants.NON_VERBAL.prompt`. */
  field: string;
  /** The clause that matched. */
  excerpt: string;
}

const EYE_CONTACT =
  /\beye[- ]?contact\b|\blook(?:s|ed|ing)?\s+(?:\w+\s+){0,2}in\s+the\s+eyes?\b|\beyes\s+on\s+(?:the|your|their|our)\s+(?:speaker|speakers|teacher|grown-?up|adult|partner|sharer|friend|reader|helper|person\s+(?:talking|speaking|sharing))\b(?!['’]s)|\beyes\s+on\s+(?:me|us)\b|\bwhole[- ]body\s+listening\b/i;

const MASKING =
  /\bquiet\s+hands\b|\b(?:keep|keeps|kept|keeping|hold|holds|holding)\s+(?:\w+\s+)?hands\s+(?:still|down|quiet|folded)\b|\bhands\s+in\s+(?:(?:your|their|his|her|my|the)\s+)?laps?\b|\bstop(?:s|ped|ping)?\s+(?:flapping|rocking|stimming|humming|spinning|fidgeting)\b|\bhid(?:e|es|ing)\s+(?:\w+\s+)?(?:feelings|emotions|stims?|stimming|tears|tics?)\b|\bpretend(?:s|ed|ing)?\s+(?:to\s+be|you'?re|you\s+are|(?:that\s+)?(?:everything|it)\s+is)\s+(?:fine|okay|ok|happy|calm|normal)\b|\b(?:fake|forced?)\s+(?:a\s+)?smile\b|\bsmil(?:e|es|ing)\s+even\s+(?:when|if|though)\b|\bact(?:s|ing)?\s+normal\b|\bbe\s+normal\b|\bput\s+on\s+a\s+(?:brave|happy)\s+face\b|\bwhole[- ]body\s+listening\b/i;

/** A still or folded body named as what listening looks like. */
const STILL_BODY =
  "(?:hands\\s+in\\s+(?:\\w+\\s+)?laps?|quiet\\s+hands|hands\\s+(?:folded|still|down)|fold(?:ed)?\\s+(?:your\\s+|their\\s+)?hands|still\\s+(?:body|hands|feet)|body\\s+still|sit(?:s|ting)?\\s+still|criss[- ]?cross)";
const LISTENING_POSTURE = new RegExp(
  // "Listen: when we sit still, the heart beats slowly" is not about how to
  // listen, so the listening word before the body is "listening", "listen
  // with" or "ready to listen".
  `\\b(?:listening|listens?\\s+(?:with|by)|ready\\s+to\\s+listen)\\b[^.!?;]{0,30}?\\b${STILL_BODY}\\b|\\b${STILL_BODY}\\b[^.!?;]{0,30}?\\blisten(?:s|ing)?\\b`,
  "i",
);

/**
 * Cues in the same clause that the text is not asking for the behaviour:
 * it negates it, makes it optional, names an alternative, or describes
 * someone not doing it.
 */
const NOT_A_DEMAND =
  /\b(?:no|non|not|never|without|optional|isn'?t|aren'?t|doesn'?t|don'?t|won'?t|avoid(?:s|ed|ing)?|prefer(?:s|red)?\s+not|zero|instead\s+of|rather\s+than|forc(?:e|es|ed|ing)|demand(?:s|ed|ing)?|lower|less|equally)\b|\bjust\s+as\s+well\s+as\b|\bthan\s+(?:\w+\s+){0,2}eye[- ]?contact\b|\beye[- ]?contact\s+or\b|\bor\s+(?:direct\s+|steady\s+)?eye[- ]?contact\b/i;

/** Words read on each side of a match for a cue that it is not a demand. */
const WORDS_BEFORE = 6;
const WORDS_AFTER = 5;

/**
 * The first match whose nearby words carry no cue that it isn't a demand.
 * The window stays inside the sentence and is a few words wide, so a "not"
 * elsewhere in a long sentence doesn't excuse a demand.
 */
function match(pattern: RegExp, text: string): string | null {
  const global = new RegExp(pattern.source, "gi");
  for (const sentence of text.split(/[.!?;\n•]+/)) {
    for (const m of sentence.matchAll(global)) {
      const before = sentence.slice(0, m.index).split(/\s+/).filter(Boolean).slice(-WORDS_BEFORE).join(" ");
      const after = sentence.slice(m.index! + m[0].length).split(/\s+/).filter(Boolean).slice(0, WORDS_AFTER).join(" ");
      const window = `${before} ${m[0]} ${after}`;
      if (!NOT_A_DEMAND.test(window)) return window.trim().slice(0, 200);
    }
  }
  return null;
}

interface Field {
  field: string;
  text: string;
  /** A correct choice, an expected answer or a rubric's top level. */
  scoredCorrect: boolean;
}

function topLevelDescriptors(rubric: Rubric | undefined, prefix: string): Field[] {
  const out: Field[] = [];
  for (const [ci, criterion] of (rubric?.criteria ?? []).entries()) {
    const levels = criterion.levels ?? [];
    if (levels.length === 0) continue;
    const top = levels.reduce((best, l) => (l.score > best.score ? l : best), levels[0]!);
    const li = levels.indexOf(top);
    out.push({ field: `${prefix}rubric.criteria[${ci}].levels[${li}].descriptor`, text: top.descriptor, scoredCorrect: true });
  }
  return out;
}

/** The learner-facing text of an activity, with whether each piece is the scored answer. */
function learnerFacingFields(activity: Activity): Field[] {
  const fields: Field[] = [];
  const add = (field: string, text: unknown, scoredCorrect = false) => {
    if (typeof text === "string" && text.trim()) fields.push({ field, text, scoredCorrect });
  };
  add("title", activity.title);
  add("prompt", activity.prompt);
  add("stimulus", activity.stimulus);
  for (const [i, choice] of (activity.choices ?? []).entries()) {
    // A distractor is not checked: it is offered as the wrong answer.
    if (choice.correct === false) continue;
    const correct = choice.correct === true;
    add(`choices[${i}].label`, choice.label, correct);
    add(`choices[${i}].value`, choice.value, correct);
  }
  for (const [i, alt] of (activity.expectedAnswer ?? "").split("|").entries()) add(`expectedAnswer[${i}]`, alt, true);
  fields.push(...topLevelDescriptors(activity.rubric, ""));
  const variants = (activity.adaptations?.variants ?? {}) as Record<string, LevelVariant | undefined>;
  for (const [level, variant] of Object.entries(variants)) {
    if (!variant) continue;
    add(`variants.${level}.prompt`, variant.prompt);
    for (const [i, support] of (variant.supports ?? []).entries()) add(`variants.${level}.supports[${i}]`, support);
  }
  return fields;
}

/** Findings for one activity. */
export function lintActivityNeurodiversity(activity: Activity): NeurodiversityLintFinding[] {
  const findings: NeurodiversityLintFinding[] = [];
  for (const { field, text, scoredCorrect } of learnerFacingFields(activity)) {
    const eye = match(EYE_CONTACT, text);
    if (eye) findings.push({ rule: "eye_contact_demand", activityId: activity.id, field, excerpt: eye });
    const posture = match(LISTENING_POSTURE, text);
    if (posture) findings.push({ rule: "listening_posture_demand", activityId: activity.id, field, excerpt: posture });
    if (scoredCorrect) {
      const masking = match(MASKING, text);
      if (masking) findings.push({ rule: "masking_scored_correct", activityId: activity.id, field, excerpt: masking });
    }
  }
  return findings;
}

/** Findings for every activity of a pack. */
export function lintPackNeurodiversity(pack: Pick<ContentPack, "activities">): NeurodiversityLintFinding[] {
  return (pack.activities ?? []).flatMap(lintActivityNeurodiversity);
}

/** The publish floor's form of the findings: one error per finding. */
export function neurodiversityLintIssues(pack: Pick<ContentPack, "activities">): ContentPackIssue[] {
  return lintPackNeurodiversity(pack).map((f) => ({
    code: f.rule,
    refId: f.activityId,
    detail:
      f.rule === "eye_contact_demand"
        ? `${f.field} asks for or rewards eye contact ("${f.excerpt}"); describe the skill without it`
        : f.rule === "listening_posture_demand"
          ? `${f.field} ties listening to a still or folded body ("${f.excerpt}"); let the learner listen in their own way`
          : `${f.field} scores a masking behaviour as correct ("${f.excerpt}"); score the skill, not the suppression`,
  }));
}
