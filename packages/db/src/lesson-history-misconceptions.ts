/**
 * Detector codes the supported lesson checkers may report for future
 * teaching. Display labels describe the observed pattern, never the learner.
 */
const ROUTED_CODES: Readonly<Record<string, readonly [string, readonly string[]]>> = {
  count_pieces_without_unit_size: ["Pieces counted without checking equal size", ["math"]],
  inverted_notation: ["Numerator and denominator order reversed", ["math"]],
  part_to_part: ["Part compared with another part instead of the whole", ["math"]],
  unequal_parts_ok: ["Unequal parts treated as equal shares", ["math"]],
  counts_one_part: ["One highlighted part counted instead of all highlighted parts", ["math"]],
  took_the_top_number_of_hops: ["Number-line hops misread in an equivalent fraction", ["math"]],
  used_widest_interval_slope: ["A wide interval used to estimate local rate", ["math"]],
  treated_interval_containing_zero_as_proof_of_difference: ["A zero-containing interval treated as proof of a difference", ["math"]],
  rebuilt_unaffected_steps: ["Unaffected steps replanned after a constraint change", ["life-skills", "executive-function"]],
  kept_the_miscue: ["A mismatched word kept after checking the text", ["reading", "writing"]],
  only_tested_ordinary_case: ["A program tested only on an ordinary input", ["coding"]],
  not_simplified: ["Fraction could be simplified", ["math"]],
  sign_error: ["Sign differs from the expected value", ["math"]],
  reciprocal: ["Numerator and denominator reversed", ["math"]],
  place_value: ["Digits shifted to different places", ["math"]],
  not_equivalent: ["Expression is not equivalent", ["math"]],
  missing_claim: ["Claim missing from a response", ["science", "reading", "writing"]],
  missing_evidence: ["Observation or measurement missing", ["science"]],
  missing_text_evidence: ["Supporting passage evidence missing", ["reading", "writing"]],
  missing_reasoning: ["Connection between claim and evidence missing", ["science"]],
  loop_count: ["Loop output count differs", ["coding"]],
  trace_error: ["Program trace differs", ["coding"]],
  offset_start: ["Rhythm starts at a different beat", ["music", "art"]],
  beat_mismatch: ["Rhythm pattern differs", ["music", "art"]],
  missing_accents: ["Required accent marks missing", ["languages", "world-languages", "spanish"]],
  article_agreement: ["Article does not agree with the noun", ["languages", "world-languages", "spanish"]],
  phrase_mismatch: ["Response differs from the practised phrase", ["languages", "world-languages", "spanish"]],
  membrane_wall_confusion: ["Cell membrane and wall confused", ["science"]],
  plants_lack_mitochondria: ["Mitochondria omitted from plant cells", ["science"]],
  all_plant_cells_have_chloroplasts: ["Chloroplasts assumed in every plant cell", ["science"]],
  walls_only_in_plants: ["Cell walls assumed unique to plants", ["science"]],
  nucleus_is_brain: ["A nucleus compared literally with a brain", ["science"]],
  energy_recycles_like_matter: ["Energy flow confused with matter cycling", ["science"]],
  light_becomes_atoms: ["Light mistaken for a source of atoms", ["science"]],
};

export interface LessonMisconceptionEntry {
  id: string;
  subject: string;
  label: string;
  guidanceCode: string;
}

export function lessonMisconceptionEntry(rawCode: unknown, subject: string): LessonMisconceptionEntry | null {
  if (typeof rawCode !== "string") return null;
  if (subject === "math" && ["denominator_addition", "added_denominators", "misc.math.frac.add-denominators"].includes(rawCode)) {
    return {
      id: "denominator_addition",
      subject,
      label: "Adding denominators when adding fractions",
      guidanceCode: "misc.math.frac.add-denominators",
    };
  }
  if (!Object.hasOwn(ROUTED_CODES, rawCode)) return null;
  const entry = ROUTED_CODES[rawCode];
  return entry?.[1].includes(subject)
    ? { id: `lesson.${subject}.${rawCode}`, subject, label: entry[0], guidanceCode: rawCode }
    : null;
}

export function lessonMisconceptionEntriesFor(subject: string): LessonMisconceptionEntry[] {
  return ["denominator_addition", ...Object.keys(ROUTED_CODES)].flatMap((code) => {
    const entry = lessonMisconceptionEntry(code, subject);
    return entry ? [entry] : [];
  });
}
