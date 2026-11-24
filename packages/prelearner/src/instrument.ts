import {
  EDUCATION_SUBJECTS,
  KNOWLEDGE_STATES,
  ROLE_INSTRUMENT_VERSION,
  SETTINGS_BY_ROLE,
  SUPPORT_OPTIONS,
  WHEN_OPTIONS,
  isConstructAnswered,
  isQuestionVisible,
  roleInstrument,
  type AssessorRole,
  type ConstructAnswer,
  type ConstructQuestion,
  type ConstructSection,
  type LearnerAgeBand,
  type RoleAssessmentAnswers,
} from "./constructs.js";
import type { AdultRole, RequestStatus, RespondentRole, ScreenId, Translate } from "./types.js";
import { optSlug } from "./constructs.js";

/** English source tables for the preparation display vocabulary. The catalog
 * (`assessmentEcosystem.preparation.*`) holds the reviewed translations; the
 * localized UIs resolve the *Key helpers below instead of reading these
 * directly. The tables remain for the catalog's source of truth and for the
 * web preparation workspace, which is not yet localized. */
export const roleLabels: Record<RespondentRole, string> = {
  primary: "Primary parent",
  second: "Second parent",
  caregiver: "Caregiver",
  teacher: "Teacher",
  therapist: "Therapist",
  support: "School support staff",
  learner: "Learner",
};
export const statusLabels: Record<RequestStatus, string> = {
  requested: "Not started",
  draft: "In progress",
  submitted: "Submitted",
  declined: "Declined",
  expired: "Expired",
  revoked: "Withdrawn",
};
export const screenInfo: Record<ScreenId, readonly [string, "New" | "Edited"]> =
  {
    CO1: ["Preparation board", "Edited"],
    CO2: ["Choose respondents", "Edited"],
    CO3: ["Request activity", "Edited"],
    CO4: ["Discovery plan", "New"],
    R0: ["Your request", "Edited"],
    R1: ["Account access", "Edited"],
    R2: ["Consent and resume", "Edited"],
    R3: ["Your assessment", "Edited"],
    R4: ["Review answers", "Edited"],
    R5: ["Submission receipt", "Edited"],
    LW1: ["Discovery readiness", "Edited"],
    LW2: ["Discovery", "Edited"],
    EX1: ["Access and recovery", "Edited"],
  };
const roleMap: Record<AdultRole, AssessorRole> = {
  primary: "parent",
  second: "parent",
  caregiver: "caregiver",
  teacher: "teacher",
  therapist: "therapist",
  support: "teacher",
};

/* ── Localized display (catalog keys under `assessmentEcosystem`) ──────────────
 * The stored answer values never translate — evidence comparability does not
 * vary by locale — so these helpers only resolve DISPLAY text, mirroring the
 * assessment runner's `instrument.*` key scheme exactly (sections/q/opts by
 * optSlug, conditional questions falling back to their English wording, which
 * the catalog deliberately does not carry). */

/** Catalog key (relative to `assessmentEcosystem`) for a respondent role's display name. */
export const roleLabelKey = (role: RespondentRole) => "preparation.roles." + role;
/** Catalog key for a request status display name. */
export const statusLabelKey = (status: RequestStatus) => "preparation.status." + status;
/** Catalog key for a preparation screen's title. */
export const screenTitleKey = (id: ScreenId) => "preparation.screens." + id;
/** The AssessorRole whose instrument wording (and catalog keys) a respondent role uses. */
export const assessorRoleFor = (role: AdultRole): AssessorRole => roleMap[role];

const conditional = (q: Pick<ConstructQuestion, "when" | "ageBands">) =>
  Boolean(q.when || (q.ageBands && q.ageBands.length > 0));

/** Localized label and stem for a question from `sectionsFor(role, …)`. */
export function questionCopy(
  t: Translate,
  role: AdultRole,
  sectionKey: string,
  q: ConstructQuestion,
  learnerName: string,
): { label: string; stem: string } {
  if (conditional(q)) return { label: q.label, stem: q.stem };
  const base = "instrument.q." + roleMap[role] + "." + sectionKey + "." + q.id;
  return {
    label: t(base + ".label", { name: learnerName }),
    stem:
      role === "support" && supportStems[q.id] !== undefined
        ? t("preparation.supportStems." + q.id, { name: learnerName })
        : t(base + ".stem", { name: learnerName }),
  };
}
/** Localized display text for one option value of a question. */
export function optionCopy(t: Translate, q: ConstructQuestion, opt: string): string {
  if (conditional(q)) return q.optLabels?.[opt] ?? opt;
  return t("instrument.opts." + optSlug(opt));
}
/** Localized `formatAnswer`: same composition, display strings from the catalog. */
export function formatAnswerLocalized(
  t: Translate,
  q: ConstructQuestion,
  cell?: ConstructAnswer,
): string {
  if (!cell) return "";
  if (cell.k)
    return KNOWLEDGE_STATES.some((choice) => choice.id === cell.k)
      ? t("instrument.knowledge." + cell.k)
      : "";
  if (q.id === "EDU-SCHOOL") return formatAnswer(q, cell);
  if (q.id === "EDU-SUBJECTS") {
    if (!formatAnswer(q, cell)) return "";
    const data = JSON.parse(String(cell.v)) as { subject: string; source: "home" | "school" }[];
    return data
      .map(
        (item) =>
          t("instrument.opts." + optSlug(String(item.subject))) +
          " · " +
          t("preparation.subjectSources." + item.source),
      )
      .join(", ");
  }
  const values = Array.isArray(cell.v) ? cell.v : cell.v ? [cell.v] : [];
  return values.map((v) => optionCopy(t, q, v)).join(", ");
}
export const settingsFor = (role: AdultRole) => SETTINGS_BY_ROLE[roleMap[role]];
export const instrumentVersionFor = (role: AdultRole) =>
  role === "support"
    ? ROLE_INSTRUMENT_VERSION + "/proposed-support-module"
    : ROLE_INSTRUMENT_VERSION;
const supportStems: Partial<Record<string, string>> = {
  "STR-01":
    "Which strengths have you observed during your assigned school support work?",
  "COM-01":
    "How does this learner communicate during your school support sessions?",
  "EF-01":
    "During a school support activity, the learner stays with an assigned task for 10 or more minutes.",
};
export function sectionsFor(
  role: AdultRole,
  learnerName: string,
  ageBand: LearnerAgeBand,
): ConstructSection[] {
  const sections = roleInstrument(roleMap[role], learnerName, { ageBand });
  if (role !== "support") return sections;
  return sections
    .filter((section) =>
      ["strengths", "communication", "attention"].includes(section.key),
    )
    .map((section) => ({
      ...section,
      questions: section.questions.map((q) => ({
        ...q,
        stem: supportStems[q.id] ?? q.stem,
      })),
    }));
}
export interface QuestionEntry {
  key: string;
  section: ConstructSection;
  question: ConstructQuestion;
}
export function visibleQuestions(
  role: AdultRole,
  learnerName: string,
  ageBand: LearnerAgeBand,
  answers: RoleAssessmentAnswers,
): QuestionEntry[] {
  const mode = answers["educationContext.EDU-MODE"]?.v;
  return sectionsFor(role, learnerName, ageBand).flatMap((section) =>
    section.questions
      .filter((q) => isQuestionVisible(q, answers, ageBand))
      .filter(
        (q) =>
          q.id !== "EDU-SCHOOL" || mode === "in_school" || mode === "hybrid",
      )
      .filter((q) => q.id !== "EDU-SUBJECTS" || mode === "hybrid")
      .map((question) => ({
        key: section.key + "." + question.id,
        section,
        question,
      })),
  );
}
function parse(value: unknown): unknown {
  if (typeof value !== "string") return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function asName(value: unknown): string {
  return typeof value === "string" && value.trim().length <= 200
    ? value.trim()
    : "";
}
export function formatAnswer(
  q: ConstructQuestion,
  cell?: ConstructAnswer,
): string {
  if (!cell) return "";
  if (cell.k)
    return KNOWLEDGE_STATES.find((choice) => choice.id === cell.k)?.label ?? "";
  if (q.id === "EDU-SCHOOL") {
    const data = parse(cell.v);
    if (!record(data)) return "";
    return (
      asName(record(data.externalSchool) && data.externalSchool.name) ||
      asName(data.schoolName) ||
      asName(data.districtName) ||
      asName(data.schoolId) ||
      asName(data.districtId)
    );
  }
  if (q.id === "EDU-SUBJECTS") {
    const data = parse(cell.v);
    if (
      !Array.isArray(data) ||
      !data.length ||
      !data.every(
        (item) =>
          record(item) &&
          EDUCATION_SUBJECTS.some((subject) => subject === item.subject) &&
          (item.source === "home" || item.source === "school"),
      )
    )
      return "";
    if (new Set(data.map((item) => item.subject)).size !== data.length)
      return "";
    return data
      .map(
        (item) =>
          String(item.subject).replaceAll("_", " ") + " · " + item.source,
      )
      .join(", ");
  }
  const values = Array.isArray(cell.v) ? cell.v : cell.v ? [cell.v] : [];
  return values.map((v) => q.optLabels?.[v] ?? v).join(", ");
}
export function questionAnswered(
  q: ConstructQuestion,
  cell?: ConstructAnswer,
): boolean {
  if (!isConstructAnswered(q, cell) || !cell) return false;
  if (cell.k)
    return (
      KNOWLEDGE_STATES.some((choice) => choice.id === cell.k) && cell.v == null
    );
  if (q.id === "EDU-SCHOOL" || q.id === "EDU-SUBJECTS")
    return !!formatAnswer(q, cell);
  if (q.id === "EDU-YEAR")
    return typeof cell.v === "string" && /^\d{4}[-–]\d{4}$/.test(cell.v);
  const values = Array.isArray(cell.v) ? cell.v : [cell.v];
  return values.every(
    (value) =>
      typeof value === "string" &&
      value.trim().length > 0 &&
      value.length <= 1200 &&
      (!q.opts || q.opts.includes(value)),
  );
}
function validContext(cell: ConstructAnswer, role: AdultRole): boolean {
  return (
    (!cell.settings ||
      (Array.isArray(cell.settings) &&
        cell.settings.every((s) => settingsFor(role).includes(s)))) &&
    (!cell.when || WHEN_OPTIONS.some((x) => x.id === cell.when)) &&
    (!cell.support || SUPPORT_OPTIONS.some((x) => x.id === cell.support)) &&
    (cell.example == null ||
      (typeof cell.example === "string" && cell.example.length <= 800))
  );
}
export function validateAnswers(
  role: AdultRole,
  learnerName: string,
  ageBand: LearnerAgeBand,
  answers: RoleAssessmentAnswers,
): { valid: boolean; missing: string[] } {
  const missing = visibleQuestions(role, learnerName, ageBand, answers)
    .filter(({ key, question }) => {
      const cell = answers[key];
      const populated =
        cell && (cell.k || (Array.isArray(cell.v) ? cell.v.length : cell.v));
      return (
        (cell && !validContext(cell, role)) ||
        ((!question.optional || populated) && !questionAnswered(question, cell))
      );
    })
    .map(({ key }) => key);
  return { valid: !missing.length, missing };
}
export function submissionAnswers(
  role: AdultRole,
  learnerName: string,
  ageBand: LearnerAgeBand,
  answers: RoleAssessmentAnswers,
): RoleAssessmentAnswers {
  const selected: RoleAssessmentAnswers = {};
  const visible = visibleQuestions(role, learnerName, ageBand, answers);
  for (const { key } of visible) {
    if (answers[key])
      selected[key] = JSON.parse(
        JSON.stringify(answers[key]),
      ) as ConstructAnswer;
  }
  if (role === "primary" || role === "second") {
    for (const id of ["EDU-SCHOOL", "EDU-SUBJECTS"]) {
      const key = "educationContext." + id;
      if (!(key in selected) && !visible.some((q) => q.key === key))
        selected[key] = { k: "not_applicable" };
    }
  }
  return selected;
}
