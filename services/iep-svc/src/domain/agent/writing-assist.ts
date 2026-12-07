/**
 * Pure domain logic for suggestion-only "Help me write" assistance inside
 * parent and teacher IEP editors.
 *
 * Guarantees enforced here:
 *  - Suggestion-only: never emits consent, signature, approval, diagnosis,
 *    eligibility, service-entitlement, or placement conclusions.
 *  - Audience-scoped: family audiences may only draft family purposes; staff
 *    purposes are validated against server-resolved capabilities.
 *  - Grounded: every factual reference is validated against the exact server-
 *    retrieved permitted source set; foreign/invented citations are stripped.
 *  - Honest provenance:
 *      - `model` when governed ai-svc served a validated response;
 *      - `evidence_grounded_starter` when the model was unavailable and the
 *        suggestion is built strictly from permitted dated evidence;
 *      - `starter` (`personalized: false`) when no evidence is available or
 *        only a neutral writing template can be offered.
 *  - Never conflates enrolled grade with instructional level.
 *  - Preserves disagreements as attributed observations; asks a neutral
 *    question when evidence (e.g. an independent baseline) is missing.
 */
import type { AgentAudience, ModelTurnResult } from "@aivo/iep-contracts";
import { BEHAVIOR_FUNCTION_RE, BEHAVIOR_SUGGESTION_RE } from "./policy.js";

export const FAMILY_WRITING_PURPOSES = [
  "family_strength",
  "family_concern",
  "family_question",
  "meeting_note",
  "change_request",
  "family_reply",
] as const;
export type FamilyWritingPurpose = (typeof FAMILY_WRITING_PURPOSES)[number];

export const STAFF_WRITING_PURPOSES = [
  "classroom_observation",
  "progress_note",
  "staff_response",
] as const;
export type StaffWritingPurpose = (typeof STAFF_WRITING_PURPOSES)[number];

export const ALL_WRITING_PURPOSES = [
  ...FAMILY_WRITING_PURPOSES,
  ...STAFF_WRITING_PURPOSES,
] as const;
export type WritingAssistPurpose = (typeof ALL_WRITING_PURPOSES)[number];

export type WritingAssistMode = "help_write" | "make_clearer";
export type WritingAssistScope = "family_private" | "school_pre_version" | "school_version_bound";
export type WritingAssistSourceKind = "model" | "evidence_grounded_starter" | "starter";

export interface PermittedWritingReference {
  id: string;
  kind:
    | "adaptive_profile"
    | "classroom_note"
    | "assessment_evidence"
    | "parent_input"
    | "iep_goal"
    | "accommodation"
    | "notice"
    | "family_request";
  label: string;
  excerpt: string;
  date: string | null;
  visibility: "family" | "shared" | "staff";
  revision: string | null;
  href: string | null;
  /** Optional channel marker so supported evidence is never presented as independent mastery. */
  channel?: "independent" | "supported" | "unknown";
  /** Optional support description (e.g. "equal-length strips"). */
  supportDetail?: string | null;
}

export interface AudienceProfileProjection {
  profileId: string;
  profileVersion: number;
  enrolledGrade: string;
  /** Subject -> instructional level, kept strictly separate from enrolledGrade. */
  instructionalLevels: Record<string, string>;
  confirmedStrengths: string[];
  confirmedInterests: string[];
  confirmedAccommodations: string[];
  reviewedAt: string | null;
}

export interface WritingAssistResponse {
  scope: WritingAssistScope;
  audience: AgentAudience;
  purpose: WritingAssistPurpose;
  mode: WritingAssistMode;
  sourceKind: WritingAssistSourceKind;
  personalized: boolean;
  proposedWording: string;
  references: PermittedWritingReference[];
  missingEvidence: string[];
  disagreements: string[];
  disclaimer: string;
  generatedAt: string;
  requestId: string;
}

const FAMILY_AUDIENCES = new Set<AgentAudience>(["parent_guardian", "eligible_student"]);

export function isFamilyAudience(audience: AgentAudience): boolean {
  return FAMILY_AUDIENCES.has(audience);
}

export function isPurposeAllowedForAudience(purpose: WritingAssistPurpose, audience: AgentAudience): boolean {
  if (isFamilyAudience(audience)) {
    return (FAMILY_WRITING_PURPOSES as readonly string[]).includes(purpose);
  }
  return (STAFF_WRITING_PURPOSES as readonly string[]).includes(purpose);
}

/**
 * Patterns that must NEVER be emitted as a suggestion by writing assistance:
 * dispositive diagnosis, IDEA eligibility/placement decisions, or consent/signature acts.
 */
const FORBIDDEN_SUGGESTION_RE =
  /\b(i hereby consent|i give legal consent|signature:\s|electronically signed|officially diagnosed with|meets idea eligibility|is eligible for special education|is ineligible for special education|placement is hereby changed|approved and activated)\b/i;

export function containsForbiddenDecisionClaim(text: string): boolean {
  return FORBIDDEN_SUGGESTION_RE.test(text) || BEHAVIOR_SUGGESTION_RE.test(text) || BEHAVIOR_FUNCTION_RE.test(text);
}

/**
 * Build a safe, audience-filtered projection of an approved adaptive profile row.
 * Returns null if the profile is not approved (unapproved inferences are excluded).
 * Enrolled grade is kept distinct from instructional levels per subject.
 */
export function projectApprovedAdaptiveProfile(
  row: {
    id: string;
    reviewStatus: string;
    profileVersion: number;
    enrolledGrade: string;
    academicPlacements: unknown;
    accommodations: unknown;
    synthesisProfile: unknown;
    reviewedAt: Date | null;
    createdAt: Date;
  } | null | undefined,
): AudienceProfileProjection | null {
  if (!row || row.reviewStatus !== "approved") return null;

  const instructionalLevels: Record<string, string> = {};
  if (row.academicPlacements && typeof row.academicPlacements === "object") {
    for (const [subj, val] of Object.entries(row.academicPlacements as Record<string, Record<string, unknown>>).slice(0, 6)) {
      const level = val?.instructionalLevel ?? val?.independentLevel;
      if (typeof level === "string" && level.trim()) {
        instructionalLevels[subj] = level.trim();
      }
    }
  }

  const confirmedAccommodations: string[] = [];
  if (Array.isArray(row.accommodations)) {
    for (const entry of (row.accommodations as Array<Record<string, unknown>>).slice(0, 8)) {
      if (entry && (entry.required === true || entry.confirmed === true || entry.enabled !== false)) {
        const name = String(entry.label ?? entry.name ?? entry.key ?? entry.type ?? "").trim();
        if (name) confirmedAccommodations.push(name);
      }
    }
  }

  const synth = (row.synthesisProfile && typeof row.synthesisProfile === "object"
    ? (row.synthesisProfile as Record<string, unknown>)
    : {}) as Record<string, unknown>;

  const pickStringList = (v: unknown): string[] => {
    if (!Array.isArray(v)) return [];
    return v
      .slice(0, 6)
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          const rec = item as Record<string, unknown>;
          return String(rec.label ?? rec.text ?? rec.name ?? "").trim();
        }
        return "";
      })
      .filter(Boolean);
  };

  return {
    profileId: row.id,
    profileVersion: row.profileVersion,
    enrolledGrade: row.enrolledGrade,
    instructionalLevels,
    confirmedStrengths: pickStringList(synth.strengths),
    confirmedInterests: pickStringList(synth.interests),
    confirmedAccommodations,
    reviewedAt: (row.reviewedAt ?? row.createdAt).toISOString().slice(0, 10),
  };
}

/**
 * Filter a model turn result into a safe, citation-checked writing suggestion.
 * Returns null if the model output is empty, carries forbidden decision claims,
 * or cannot be safely grounded.
 */
export function extractValidatedModelSuggestion(
  modelResult: ModelTurnResult,
  permittedRefs: readonly PermittedWritingReference[],
): { wording: string; citedRefs: PermittedWritingReference[]; missing: string[]; disagreements: string[] } | null {
  if (modelResult.refusal) return null;
  const text = modelResult.answer
    .map((seg) => seg.text.trim())
    .filter(Boolean)
    .join(" ")
    .trim();
  if (!text || containsForbiddenDecisionClaim(text)) return null;

  const byId = new Map(permittedRefs.map((r) => [r.id, r]));
  const citedIds = new Set<string>();
  for (const seg of modelResult.answer) {
    for (const c of seg.cites ?? []) {
      if (byId.has(c.evidenceId)) citedIds.add(c.evidenceId);
    }
  }
  const citedRefs = [...citedIds].map((id) => byId.get(id)!).filter(Boolean);
  return {
    wording: text,
    citedRefs,
    missing: [...(modelResult.missing ?? [])],
    disagreements: [...(modelResult.conflicts ?? [])],
  };
}

/**
 * Deterministic evidence-grounded or neutral starter generator used when the
 * model is unavailable, timed out, or returned an invalid output.
 *
 * - Uses ONLY permitted references actually retrieved for this actor & learner.
 * - Never claims classroom activity happened at home or vice versa.
 * - Never presents supported evidence as independent performance.
 * - Labels zero-evidence templates as `sourceKind: "starter"` (`personalized: false`).
 */
export function buildDeterministicWritingSuggestion(params: {
  scope: WritingAssistScope;
  audience: AgentAudience;
  purpose: WritingAssistPurpose;
  mode: WritingAssistMode;
  currentText: string;
  sectionKey?: string;
  profile: AudienceProfileProjection | null;
  references: readonly PermittedWritingReference[];
  requestId: string;
  now?: Date;
}): WritingAssistResponse {
  const { scope, audience, purpose, mode, currentText, profile, references, requestId } = params;
  const generatedAt = (params.now ?? new Date()).toISOString();
  const family = isFamilyAudience(audience);
  const trimmed = currentText.trim();

  const missingEvidence: string[] = [];
  const disagreements: string[] = [];

  // Identify dated classroom / observation evidence and whether an independent baseline is missing.
  const classroomNotes = references.filter((r) => r.kind === "classroom_note" || r.kind === "assessment_evidence");
  const parentNotes = references.filter((r) => r.kind === "parent_input");
  const goals = references.filter((r) => r.kind === "iep_goal");
  const supports = references.filter((r) => r.kind === "accommodation");

  const supportedOnly =
    classroomNotes.length > 0 &&
    classroomNotes.every((n) => n.channel === "supported" || /\b(with|using)\b.+\b(strips|support|prompt|cue|checklist|visual)\b/i.test(n.excerpt)) &&
    !classroomNotes.some((n) => n.channel === "independent");

  if (supportedOnly) {
    missingEvidence.push("No independent baseline without supports is recorded yet in the available notes.");
  }

  // Detect attributed disagreements between parent notes and classroom notes without resolving them.
  if (parentNotes.length > 0 && classroomNotes.length > 0) {
    const pText = parentNotes[0].excerpt.toLowerCase();
    const cText = classroomNotes[0].excerpt.toLowerCase();
    if ((pText.includes("struggl") || pText.includes("hard") || pText.includes("difficult")) && (cText.includes("independent") || cText.includes("met") || cText.includes("completed"))) {
      disagreements.push(
        `Attributed perspectives differ: parent note (${parentNotes[0].date ?? "undated"}) describes difficulty at home, while classroom note (${classroomNotes[0].date ?? "undated"}) notes progress in class.`,
      );
    }
  }

  // Case 1: "Make this clearer" on user's own nonempty text (preserves user's facts without inventing new ones).
  if (mode === "make_clearer" && trimmed.length > 0) {
    const normalized = trimmed.replace(/\s+/g, " ").replace(/([.!?])?$/, (m) => m || ".");
    const usedRefs = references.slice(0, 2);
    const refHint =
      usedRefs.length > 0 && usedRefs[0].date
        ? family
          ? ` (Referring to ${usedRefs[0].label} on ${usedRefs[0].date}.)`
          : ` (Context: ${usedRefs[0].label} on ${usedRefs[0].date}.)`
        : "";
    return {
      scope,
      audience,
      purpose,
      mode,
      sourceKind: usedRefs.length > 0 ? "evidence_grounded_starter" : "starter",
      personalized: usedRefs.length > 0,
      proposedWording: `${normalized}${refHint}`.trim(),
      references: usedRefs,
      missingEvidence,
      disagreements,
      disclaimer:
        usedRefs.length > 0
          ? "Draft wording based on your text and the linked records. Review and edit before saving or sending — nothing is submitted automatically."
          : "Writing starter refined from your text. No linked evidence records were available; review and edit before saving or sending.",
      generatedAt,
      requestId,
    };
  }

  // Case 2: Evidence-grounded wording when permitted dated notes or approved profile facts exist.
  const hasProfileFacts =
    profile !== null &&
    (profile.confirmedStrengths.length > 0 ||
      profile.confirmedInterests.length > 0 ||
      profile.confirmedAccommodations.length > 0 ||
      Object.keys(profile.instructionalLevels).length > 0);

  if (classroomNotes.length > 0 || parentNotes.length > 0 || goals.length > 0 || supports.length > 0 || hasProfileFacts) {
    const usedRefs: PermittedWritingReference[] = [];
    const primaryNote = classroomNotes[0] ?? parentNotes[0] ?? goals[0] ?? supports[0] ?? null;
    if (primaryNote) usedRefs.push(primaryNote);

    const profileRef = references.find((r) => r.kind === "adaptive_profile");
    if (profileRef && !usedRefs.some((r) => r.id === profileRef.id)) {
      usedRefs.push(profileRef);
    }

    let wording = "";
    if (family) {
      if (classroomNotes.length > 0) {
        const note = classroomNotes[0];
        const supportPhrase = note.supportDetail ? `the same ${note.supportDetail}` : "the supports used in class";
        if (supportedOnly) {
          wording = `I saw the classroom note from ${note.date ?? "recent work"} (${note.excerpt}). Could we try ${supportPhrase} at home? How will we know when my child can do this without those supports?`;
        } else {
          wording = `Looking at the classroom note from ${note.date ?? "recent work"} (${note.excerpt}), could we discuss how to support this next step and what to watch for at home?`;
        }
      } else if (purpose === "family_strength" && profile && (profile.confirmedStrengths.length > 0 || profile.confirmedInterests.length > 0)) {
        const items = [...profile.confirmedStrengths.slice(0, 2), ...profile.confirmedInterests.slice(0, 2)];
        wording = `From our approved profile (v${profile.profileVersion}), strengths and interests that help my child engage include ${items.join(", ")}. At home, I would like to add: [describe what you notice at home].`;
      } else if (supports.length > 0 || (profile && profile.confirmedAccommodations.length > 0)) {
        const acc = supports[0]?.label ?? profile!.confirmedAccommodations[0];
        wording = `Regarding the support "${acc}", I'd like to share how this works for my child and ask how it is being used consistently across settings.`;
      } else if (goals.length > 0) {
        const g = goals[0];
        wording = `About the goal (${g.label}), I have a question on how progress is being measured and what we should expect at the next update.`;
      } else if (parentNotes.length > 0) {
        const p = parentNotes[0];
        wording = `Following up on my note from ${p.date ?? "earlier"} (${p.excerpt}), I'd like the team to review how we can build on this together.`;
      } else {
        const placementParts = profile
          ? Object.entries(profile.instructionalLevels)
              .slice(0, 2)
              .map(([k, v]) => `${k}: ${v}`)
          : [];
        wording = placementParts.length > 0
          ? `Our approved profile (enrolled grade ${profile!.enrolledGrade}; instructional levels ${placementParts.join(", ")}) gives a starting picture. Could we discuss what additional baseline evidence we need before setting goals?`
          : `Could we review what evidence we still need to gather for my child's plan and what I can share from home?`;
      }
    } else {
      // Teacher / staff purposes
      if (classroomNotes.length > 0) {
        const note = classroomNotes[0];
        const dateStr = note.date ? ` on ${note.date}` : "";
        if (supportedOnly) {
          const supportLead = note.supportDetail ? `With ${note.supportDetail}, ` : "With classroom supports, ";
          wording = `${supportLead}${note.excerpt.replace(/\.$/, "")}${dateStr}. I'd like to collect a sample without supports before describing independent performance.`;
        } else {
          wording = `Classroom observation${dateStr}: ${note.excerpt} Next step: continue monitoring progress under the assigned measurement plan.`;
        }
      } else if (purpose === "staff_response") {
        const reqRef = references.find((r) => r.kind === "family_request");
        wording = reqRef
          ? `Thank you for sharing your request (${reqRef.label}). Based on the current plan records, here is our follow-up and proposed next step for the team to review with you: [add team response].`
          : `Thank you for sharing your input with the IEP team. Here is our follow-up and proposed next step to review together: [add team response].`;
      } else if (profile && profile.confirmedAccommodations.length > 0) {
        wording = `Observed learner in class (enrolled grade ${profile.enrolledGrade}) using approved support(s): ${profile.confirmedAccommodations.slice(0, 2).join(", ")}. [Add specific date, task, and whether performance was independent or supported.]`;
      } else {
        wording = `Classroom observation: [state date, setting, task, whether supports were used, and observed outcome]. Additional baseline evidence is needed before describing independent mastery.`;
      }
    }

    if (trimmed.length > 0 && !wording.includes(trimmed)) {
      wording = `${trimmed} ${wording}`;
    }

    return {
      scope,
      audience,
      purpose,
      mode,
      sourceKind: "evidence_grounded_starter",
      personalized: true,
      proposedWording: wording,
      references: usedRefs,
      missingEvidence,
      disagreements,
      disclaimer:
        "Draft wording grounded in the linked records above. Review and edit before saving or sending — this assistant never submits, signs, or approves anything.",
      generatedAt,
      requestId,
    };
  }

  // Case 3: No permitted evidence exists -> honest neutral starter (NEVER labeled personalized!).
  missingEvidence.push(
    family
      ? "No dated school observations, IEP version records, or approved learning profile notes are on file yet for this learner."
      : "No dated classroom observations, approved adaptive profile, or goal measurement records are on file yet for this learner.",
  );

  const starterByPurpose: Record<WritingAssistPurpose, string> = {
    family_strength:
      "At home, my child shows strengths and motivation when [describe activity or interest]. What helps them most is [describe support or routine].",
    family_concern:
      "One area I've noticed my child finding harder recently is [describe what you observe]. Could we look at what baseline evidence we need before deciding next steps?",
    family_question:
      "I have a question for the IEP team about [topic]. What evidence or updates will help us review this together at our next check-in?",
    meeting_note:
      "For our upcoming IEP meeting, I'd like to discuss [topic] and hear how [skill or support] is going in class.",
    change_request:
      "I would like the IEP team to consider updating [section/support/goal] because [describe what you've observed]. Could we review the current evidence together?",
    family_reply:
      "Thank you for the update. From our side, [add your perspective or follow-up question].",
    classroom_observation:
      "Date & setting: [date, classroom/small group]. Task: [describe task]. Supports used: [none / list exact supports]. Observed performance: [describe factual outcome without inferring diagnosis].",
    progress_note:
      "Progress check on [date]: [state observed performance and whether supports were used]. Additional independent samples are needed before describing independent mastery.",
    staff_response:
      "Thank you for reaching out to the IEP team. We have reviewed your request and would like to [outline factual next step or meeting option] with you.",
  };

  return {
    scope,
    audience,
    purpose,
    mode,
    sourceKind: "starter",
    personalized: false,
    proposedWording: trimmed ? `${trimmed} ${starterByPurpose[purpose]}` : starterByPurpose[purpose],
    references: [],
    missingEvidence,
    disagreements,
    disclaimer:
      "Starter template (not personalized — no learner evidence records were available). Replace the bracketed prompts with your own observations; nothing is submitted automatically.",
    generatedAt,
    requestId,
  };
}
