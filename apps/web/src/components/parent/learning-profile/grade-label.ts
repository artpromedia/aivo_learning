/**
 * Grade wording for the learning-profile surfaces (web FamilyLearningProfileView
 * and SubjectPlacementCard; the native LearningProfile screen and its cards
 * import this module through `@/`). Item C4.
 *
 * The profile carries three grade values that reach the reader: the enrolled
 * grade, the curriculum target grade, and each placement's `targetGrade`.
 * assessment-svc writes them as it received them: a bare code ("4", "K"),
 * the stored spelling ("Grade 4"), a band ("3-5", "g35") or, when nothing is
 * on file, the sentinel "unspecified" (profile-synthesizer.ts). Printed raw,
 * "3-5" and "unspecified" are English-shaped codes in every locale.
 *
 * This resolves them into the SAME closed vocabulary every other learner
 * surface uses: the `GradeBandLabel` key descriptors of
 * `apps/mobile/src/presentation.ts` (`formatGradeBand`), worded by the shared
 * `mobile.components.learnerMeta.grade.*` catalog both apps read. The rules
 * match `formatGradeBand` exactly (a mobile jest suite pins that parity) and
 * add only what the profile needs:
 *   - "unspecified" / "unknown" / blank are ABSENCE (null), so the surface
 *     prints its own "Not set" and never the sentinel;
 *   - "PK", "PRE_K", "Pre-Kindergarten" and "preschool" are Pre-K (stored
 *     spellings of learner.gradeLevel that formatGradeBand leaves as sent).
 * A value outside the vocabulary that is already human text ("Transition")
 * is shown as sent (`asIs`), never guessed into a neighbouring key.
 */

/** The closed grade-band label vocabulary (same shape as `@mobile/presentation`). */
export type ProfileGradeLabel =
  | { key: "range"; params: { from: string; to: string } }
  | { key: "single"; params: { grade: string } }
  | { key: "kindergarten" }
  | { key: "kToTwo" }
  | { key: "preK" }
  | { key: "asIs"; text: string };

/** A translator bound to `mobile.components.learnerMeta`. */
export type GradeMetaTranslator = (key: string, values?: Record<string, string | number>) => string;

/** Sentinels the services write when no grade is on file. */
const ABSENT = /^(unspecified|unknown|not[\s_-]?set|none|n\/a)$/i;

/** A profile grade value → a key descriptor, or null when no grade is known. */
export function profileGradeLabel(raw: string | number | null | undefined): ProfileGradeLabel | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s || ABSENT.test(s)) return null;
  const bare = s.replace(/^(grades?\s+)+/i, "").trim();
  if (!bare || ABSENT.test(bare)) return null;
  const gCode = bare.match(/^g(\d)(\d{1,2})$/i); // g35 · g68 · g912
  if (gCode) return { key: "range", params: { from: gCode[1]!, to: gCode[2]! } };
  const range = bare.match(/^(\d{1,2})\s*[-–]\s*(\d{1,2})$/); // 3-5
  if (range) return { key: "range", params: { from: range[1]!, to: range[2]! } };
  const single = bare.match(/^(\d{1,2})(st|nd|rd|th)?$/i); // 4 · 4th
  if (single) return { key: "single", params: { grade: single[1]! } };
  if (/^k$/i.test(bare)) return { key: "kindergarten" };
  if (/^k-?2$/i.test(bare)) return { key: "kToTwo" };
  // Every Pre-K spelling the platform stores (PreK, Pre-K, PRE_K, Pre K,
  // Pre-Kindergarten, PK, preschool: assessment-svc baseline-bank-readiness
  // PREK_RE), so a legacy learner.gradeLevel never prints as a code.
  if (/^(pre[\s_-]?k(indergarten)?|pk|preschool)$/i.test(bare)) return { key: "preK" };
  // Transitional kindergarten has no catalog key: "Grade TK", as the profile
  // header printed it before this module.
  if (/^tk$/i.test(bare)) return { key: "single", params: { grade: "TK" } };
  return { key: "asIs", text: bare };
}

/** Word a key descriptor with the shared learner-meta catalog. */
export function gradeLabelText(tMeta: GradeMetaTranslator, label: ProfileGradeLabel): string {
  switch (label.key) {
    case "asIs":
      return label.text;
    case "range":
      return tMeta("grade.range", label.params);
    case "single":
      return tMeta("grade.single", label.params);
    default:
      return tMeta(`grade.${label.key}`);
  }
}

/** The text a grade fact shows: its label, or `notSet` when no grade is known. */
export function profileGradeText(
  tMeta: GradeMetaTranslator,
  raw: string | number | null | undefined,
  notSet: string,
): string {
  const label = profileGradeLabel(raw);
  return label ? gradeLabelText(tMeta, label) : notSet;
}
