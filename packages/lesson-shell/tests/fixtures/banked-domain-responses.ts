/**
 * C6 fixtures — `domainResponse.value` shapes for the five banked families,
 * written against the STARTER bank items (packages/db seed-domain-items.ts,
 * version 1 of each `itemKey`) with what the server concludes for each.
 *
 * `source` says who sends the shape:
 *   canonical           banked-domain-response@v1 (what a client should send)
 *   historical_web      apps/web domain surfaces before the contract
 *   historical_native   apps/mobile domain surfaces before the contract
 *   historical_server   the unversioned field the scorer has always read
 *
 * Test data only: this file lives outside `src`, is not built and is not
 * exported by the package. The starter items are marked "(Seed item)".
 */
import {
  BANKED_DOMAIN_RESPONSE_VERSION,
  type BankedResponseDisposition,
  type BankedResponseKind,
  type BankedResponseReason,
  type BankedResponseSchema,
  type BankedResponseStatus,
} from "../../src/banked-domain-response.js";

export interface BankedResponseFixture {
  id: string;
  /** Starter bank item key (version 1). */
  itemKey: string;
  schema: BankedResponseSchema;
  source: "canonical" | "historical_web" | "historical_native" | "historical_server";
  value: unknown;
  expect: {
    kind: BankedResponseKind | null;
    status: BankedResponseStatus;
    disposition: BankedResponseDisposition;
    reasonCode: BankedResponseReason | null;
    /** The scorer's verdict; null when nothing is scored. */
    result: "correct" | "incorrect" | null;
    /** Compatibility rules the server applied (legacy shapes only). */
    adaptations?: string[];
    /** Served ids a repair names. */
    targets?: string[];
  };
}

const V = BANKED_DOMAIN_RESPONSE_VERSION;
const NOTE = { itemKey: "seed.cad-note.id-001", schema: "CAD-NOTE@v1" } as const;
const BEAT = { itemKey: "seed.cad-beat.tap-001", schema: "CAD-BEAT@v1" } as const;
const SAGE = { itemKey: "seed.sage-comp.choice-001", schema: "SAGE-COMP@v1" } as const;
const ECHO = { itemKey: "seed.echo-comm.comp-001", schema: "ECHO-COMM@v1" } as const;
const HAR = { itemKey: "seed.har-id.set-001", schema: "HAR-ID@v1" } as const;

const scored = (kind: BankedResponseKind, result: "correct" | "incorrect", adaptations: string[] = []) =>
  ({ kind, status: "scored", disposition: "scored", reasonCode: null, result, adaptations }) as const;
const repair = (
  kind: BankedResponseKind | null,
  status: "incomplete" | "malformed",
  reasonCode: BankedResponseReason,
  targets?: string[],
) => ({ kind, status, disposition: "repair", reasonCode, result: null, ...(targets ? { targets } : {}) }) as const;
const unscored = (kind: BankedResponseKind | null, status: BankedResponseStatus, reasonCode: BankedResponseReason, adaptations: string[] = []) =>
  ({ kind, status, disposition: "unscored", reasonCode, result: null, adaptations }) as const;

/** Cue-relative offsets within the scorer's tolerance of a 100 ms latency. */
const ON_BEAT = [130, 95, 150, 110];
/** Cue-relative offsets well outside it. */
const OFF_BEAT = [400, 520, 610, 480];
/** What the historical surfaces send: time since the FIRST tap, no latency. */
const FIRST_TAP_RELATIVE = [0, 660, 1335, 2000];

export const BANKED_RESPONSE_FIXTURES: BankedResponseFixture[] = [
  // ---- CAD-NOTE@v1: notes do / re / mi ------------------------------------
  { id: "note.historical.single.correct", ...NOTE, source: "historical_web", value: { notes: ["mi"] }, expect: scored("note_identification", "correct", ["cad_note_single_notes_array"]) },
  { id: "note.historical.single.incorrect", ...NOTE, source: "historical_native", value: { notes: ["do"] }, expect: scored("note_identification", "incorrect", ["cad_note_single_notes_array"]) },
  { id: "note.historical.two-notes", ...NOTE, source: "historical_web", value: { notes: ["do", "mi"] }, expect: repair("note_identification", "malformed", "ambiguous_selection") },
  { id: "note.historical.none", ...NOTE, source: "historical_native", value: { notes: [] }, expect: repair("note_identification", "incomplete", "no_selection") },
  { id: "note.historical.repeated", ...NOTE, source: "historical_web", value: { notes: ["mi", "mi"] }, expect: repair("note_identification", "malformed", "duplicate_values") },
  { id: "note.historical.not-in-item", ...NOTE, source: "historical_web", value: { notes: ["fa"] }, expect: repair("note_identification", "malformed", "value_not_in_item") },
  { id: "note.server.noteId", ...NOTE, source: "historical_server", value: { noteId: "mi" }, expect: scored("note_identification", "correct") },
  { id: "note.server.conflict", ...NOTE, source: "historical_server", value: { noteId: "mi", notes: ["do"] }, expect: repair("note_identification", "malformed", "conflicting_values") },
  { id: "note.historical.unreadable", ...NOTE, source: "historical_web", value: { note: "mi" }, expect: repair(null, "malformed", "unreadable_shape") },
  { id: "note.canonical.correct", ...NOTE, source: "canonical", value: { responseVersion: V, kind: "note_identification", noteId: "mi" }, expect: scored("note_identification", "correct") },
  { id: "note.canonical.incorrect", ...NOTE, source: "canonical", value: { responseVersion: V, kind: "note_identification", noteId: "re", surface: "native" }, expect: scored("note_identification", "incorrect") },
  { id: "note.canonical.not-in-item", ...NOTE, source: "canonical", value: { responseVersion: V, kind: "note_identification", noteId: "fa" }, expect: repair("note_identification", "malformed", "value_not_in_item") },
  { id: "note.canonical.unknown-field", ...NOTE, source: "canonical", value: { responseVersion: V, kind: "note_identification", noteId: "mi", notes: ["mi"] }, expect: repair(null, "malformed", "unknown_field") },
  { id: "note.canonical.wrong-kind", ...NOTE, source: "canonical", value: { responseVersion: V, kind: "identified_set", ids: ["mi"] }, expect: repair(null, "malformed", "kind_not_accepted_for_item") },
  { id: "note.canonical.unsupported-version", ...NOTE, source: "canonical", value: { responseVersion: "banked-domain-response@v9", kind: "note_identification", noteId: "mi" }, expect: repair(null, "malformed", "unsupported_response_version") },
  { id: "note.canonical.no-stimulus", ...NOTE, source: "canonical", value: { responseVersion: V, kind: "unscored_alternate", reason: "stimulus_unavailable" }, expect: unscored("unscored_alternate", "unscored_alternate", "stimulus_unavailable") },

  // ---- CAD-BEAT@v1: 4 beats -----------------------------------------------
  { id: "beat.historical.taps-only", ...BEAT, source: "historical_web", value: { tapOffsetsMs: FIRST_TAP_RELATIVE }, expect: unscored("rhythm_taps", "uncalibrated", "calibration_missing") },
  { id: "beat.historical.taps-only.native", ...BEAT, source: "historical_native", value: { tapOffsetsMs: [0, 500, 900, 1400] }, expect: unscored("rhythm_taps", "uncalibrated", "calibration_missing") },
  { id: "beat.historical.unreadable", ...BEAT, source: "historical_web", value: { taps: 4 }, expect: repair(null, "malformed", "unreadable_shape") },
  { id: "beat.server.calibrated.on-beat", ...BEAT, source: "historical_server", value: { tapOffsetsMs: ON_BEAT, latencyMs: 100 }, expect: scored("rhythm_taps", "correct") },
  { id: "beat.server.calibrated.off-beat", ...BEAT, source: "historical_server", value: { tapOffsetsMs: OFF_BEAT, latencyMs: 100 }, expect: scored("rhythm_taps", "incorrect") },
  { id: "beat.server.latency-not-a-number", ...BEAT, source: "historical_server", value: { tapOffsetsMs: ON_BEAT, latencyMs: "100" }, expect: unscored("rhythm_taps", "uncalibrated", "calibration_invalid") },
  { id: "beat.canonical.on-beat", ...BEAT, source: "canonical", value: { responseVersion: V, kind: "rhythm_taps", timingReference: "cue", tapOffsetsMs: ON_BEAT, calibration: { latencyMs: 100, source: "timing_flow" } }, expect: scored("rhythm_taps", "correct") },
  { id: "beat.canonical.off-beat", ...BEAT, source: "canonical", value: { responseVersion: V, kind: "rhythm_taps", timingReference: "cue", tapOffsetsMs: OFF_BEAT, calibration: { latencyMs: 100 } }, expect: scored("rhythm_taps", "incorrect") },
  { id: "beat.canonical.no-calibration", ...BEAT, source: "canonical", value: { responseVersion: V, kind: "rhythm_taps", timingReference: "cue", tapOffsetsMs: ON_BEAT, calibration: null }, expect: unscored("rhythm_taps", "uncalibrated", "calibration_missing") },
  { id: "beat.canonical.implausible-calibration", ...BEAT, source: "canonical", value: { responseVersion: V, kind: "rhythm_taps", timingReference: "cue", tapOffsetsMs: ON_BEAT, calibration: { latencyMs: 99999 } }, expect: unscored("rhythm_taps", "uncalibrated", "calibration_invalid") },
  { id: "beat.canonical.too-few-taps", ...BEAT, source: "canonical", value: { responseVersion: V, kind: "rhythm_taps", timingReference: "cue", tapOffsetsMs: [130, 95], calibration: { latencyMs: 100 } }, expect: repair("rhythm_taps", "incomplete", "too_few_taps") },
  { id: "beat.canonical.first-tap-reference", ...BEAT, source: "canonical", value: { responseVersion: V, kind: "rhythm_taps", timingReference: "first_tap", tapOffsetsMs: FIRST_TAP_RELATIVE, calibration: { latencyMs: 100 } }, expect: repair(null, "malformed", "unreadable_shape") },
  { id: "beat.canonical.unscored-alternate", ...BEAT, source: "canonical", value: { responseVersion: V, kind: "unscored_alternate", reason: "calibration_unavailable" }, expect: unscored("unscored_alternate", "unscored_alternate", "calibration_unavailable") },

  // ---- SAGE-COMP@v1: one question, id "0" ---------------------------------
  { id: "sage.web.q0.correct", ...SAGE, source: "historical_web", value: { construct: "reading-comprehension", answers: { q0: "Under the soil" } }, expect: scored("question_choices", "correct", ["sage_q_index_alias"]) },
  { id: "sage.web.q0.incorrect", ...SAGE, source: "historical_web", value: { construct: "reading-comprehension", answers: { q0: "On a leaf" } }, expect: scored("question_choices", "incorrect", ["sage_q_index_alias"]) },
  { id: "sage.web.unanswered", ...SAGE, source: "historical_web", value: { construct: "reading-comprehension", answers: {} }, expect: repair("question_choices", "incomplete", "unanswered_questions", ["0"]) },
  { id: "sage.native.index.correct", ...SAGE, source: "historical_native", value: { construct: "reading-comprehension", answers: { 0: "Under the soil", text: "" } }, expect: scored("question_choices", "correct", ["sage_empty_text_field_ignored"]) },
  { id: "sage.native.index.incorrect", ...SAGE, source: "historical_native", value: { construct: "reading-comprehension", answers: { 0: "In the sky", text: "" } }, expect: scored("question_choices", "incorrect", ["sage_empty_text_field_ignored"]) },
  { id: "sage.native.cleared", ...SAGE, source: "historical_native", value: { construct: "reading-comprehension", answers: { 0: "", text: "" } }, expect: repair("question_choices", "incomplete", "unanswered_questions", ["0"]) },
  { id: "sage.historical.both-agree", ...SAGE, source: "historical_web", value: { answers: { q0: "Under the soil", 0: "Under the soil" } }, expect: scored("question_choices", "correct", ["sage_q_index_alias"]) },
  { id: "sage.historical.both-conflict", ...SAGE, source: "historical_web", value: { answers: { q0: "Under the soil", 0: "On a leaf" } }, expect: repair("question_choices", "malformed", "conflicting_values", ["0"]) },
  { id: "sage.historical.question-not-in-item", ...SAGE, source: "historical_web", value: { answers: { q3: "Under the soil" } }, expect: repair("question_choices", "malformed", "unknown_question_id") },
  { id: "sage.historical.choice-not-in-item", ...SAGE, source: "historical_web", value: { answers: { q0: "In the pond" } }, expect: repair("question_choices", "malformed", "value_not_in_item", ["0"]) },
  { id: "sage.historical.unreadable", ...SAGE, source: "historical_web", value: { answer: "Under the soil" }, expect: repair(null, "malformed", "unreadable_shape") },
  { id: "sage.canonical.correct", ...SAGE, source: "canonical", value: { responseVersion: V, kind: "question_choices", answers: [{ questionId: "0", choice: "Under the soil" }] }, expect: scored("question_choices", "correct") },
  { id: "sage.canonical.incorrect", ...SAGE, source: "canonical", value: { responseVersion: V, kind: "question_choices", answers: [{ questionId: "0", choice: "On a leaf" }] }, expect: scored("question_choices", "incorrect") },
  { id: "sage.canonical.unanswered", ...SAGE, source: "canonical", value: { responseVersion: V, kind: "question_choices", answers: [] }, expect: repair("question_choices", "incomplete", "unanswered_questions", ["0"]) },
  { id: "sage.canonical.alias-refused", ...SAGE, source: "canonical", value: { responseVersion: V, kind: "question_choices", answers: [{ questionId: "q0", choice: "Under the soil" }] }, expect: repair("question_choices", "malformed", "unknown_question_id") },
  { id: "sage.canonical.repeated-question", ...SAGE, source: "canonical", value: { responseVersion: V, kind: "question_choices", answers: [{ questionId: "0", choice: "Under the soil" }, { questionId: "0", choice: "On a leaf" }] }, expect: repair("question_choices", "malformed", "duplicate_values", ["0"]) },

  // ---- ECHO-COMM@v1: receptive (comprehension) starter ---------------------
  { id: "echo.historical.message.correct", ...ECHO, source: "historical_web", value: { message: "In the tree" }, expect: scored("receptive_choice", "correct", ["echo_message_exact_choice"]) },
  { id: "echo.historical.message.incorrect", ...ECHO, source: "historical_native", value: { message: "On the ground" }, expect: scored("receptive_choice", "incorrect", ["echo_message_exact_choice"]) },
  { id: "echo.historical.message.two-symbols", ...ECHO, source: "historical_web", value: { message: "In the tree On the ground" }, expect: repair(null, "malformed", "choice_unresolved") },
  { id: "echo.historical.message.free-text", ...ECHO, source: "historical_web", value: { message: "the bird is up high" }, expect: repair(null, "malformed", "choice_unresolved") },
  { id: "echo.historical.message.empty", ...ECHO, source: "historical_native", value: { message: "" }, expect: repair("receptive_choice", "incomplete", "no_selection") },
  { id: "echo.server.choiceId", ...ECHO, source: "historical_server", value: { choiceId: "In the tree" }, expect: scored("receptive_choice", "correct") },
  { id: "echo.server.conflict", ...ECHO, source: "historical_server", value: { choiceId: "In the tree", message: "On the ground" }, expect: repair("receptive_choice", "malformed", "conflicting_values") },
  { id: "echo.server.not-in-item", ...ECHO, source: "historical_server", value: { choiceId: "In the sky" }, expect: repair("receptive_choice", "malformed", "value_not_in_item") },
  { id: "echo.canonical.correct", ...ECHO, source: "canonical", value: { responseVersion: V, kind: "receptive_choice", choiceId: "In the tree" }, expect: scored("receptive_choice", "correct") },
  { id: "echo.canonical.incorrect", ...ECHO, source: "canonical", value: { responseVersion: V, kind: "receptive_choice", choiceId: "On the ground" }, expect: scored("receptive_choice", "incorrect") },
  { id: "echo.canonical.not-in-item", ...ECHO, source: "canonical", value: { responseVersion: V, kind: "receptive_choice", choiceId: "In the sky" }, expect: repair("receptive_choice", "malformed", "value_not_in_item") },
  { id: "echo.canonical.expressive", ...ECHO, source: "canonical", value: { responseVersion: V, kind: "expressive_message", message: "I need a break", symbols: ["I", "need", "break"] }, expect: unscored("expressive_message", "expressive_communication", "expressive_communication") },
  { id: "echo.canonical.unscored-alternate", ...ECHO, source: "canonical", value: { responseVersion: V, kind: "unscored_alternate", reason: "access_need" }, expect: unscored("unscored_alternate", "unscored_alternate", "access_need") },

  // ---- HAR-ID@v1: story feelings happy / sad / worried ---------------------
  { id: "har.historical.selected.correct", ...HAR, source: "historical_web", value: { selected: ["happy", "worried"] }, expect: scored("identified_set", "correct", ["har_selected_alias"]) },
  { id: "har.historical.selected.incorrect", ...HAR, source: "historical_native", value: { selected: ["happy"] }, expect: scored("identified_set", "incorrect", ["har_selected_alias"]) },
  { id: "har.historical.selected.none", ...HAR, source: "historical_web", value: { selected: [] }, expect: repair("identified_set", "incomplete", "no_selection") },
  { id: "har.historical.selected.not-in-item", ...HAR, source: "historical_web", value: { selected: ["happy", "angry"] }, expect: repair("identified_set", "malformed", "value_not_in_item") },
  { id: "har.historical.selected.repeated", ...HAR, source: "historical_web", value: { selected: ["happy", "happy", "worried"] }, expect: repair("identified_set", "malformed", "duplicate_values") },
  { id: "har.native.share-with-keyed-set", ...HAR, source: "historical_native", value: { shareRequested: true, selected: ["happy", "worried"] }, expect: unscored("optional_disclosure", "optional_disclosure", "optional_disclosure", ["har_share_requested"]) },
  { id: "har.native.share-empty", ...HAR, source: "historical_native", value: { shareRequested: true, selected: [] }, expect: unscored("optional_disclosure", "optional_disclosure", "optional_disclosure", ["har_share_requested"]) },
  { id: "har.server.ids", ...HAR, source: "historical_server", value: { ids: ["worried", "happy"], shareSkipped: true }, expect: scored("identified_set", "correct") },
  { id: "har.server.conflict", ...HAR, source: "historical_server", value: { ids: ["happy", "worried"], selected: ["sad"] }, expect: repair("identified_set", "malformed", "conflicting_values") },
  { id: "har.historical.unreadable", ...HAR, source: "historical_web", value: { feelings: ["happy"] }, expect: repair(null, "malformed", "unreadable_shape") },
  { id: "har.canonical.correct", ...HAR, source: "canonical", value: { responseVersion: V, kind: "identified_set", ids: ["worried", "happy"] }, expect: scored("identified_set", "correct") },
  { id: "har.canonical.incorrect", ...HAR, source: "canonical", value: { responseVersion: V, kind: "identified_set", ids: ["sad"] }, expect: scored("identified_set", "incorrect") },
  { id: "har.canonical.none", ...HAR, source: "canonical", value: { responseVersion: V, kind: "identified_set", ids: [] }, expect: repair("identified_set", "incomplete", "no_selection") },
  { id: "har.canonical.disclosure", ...HAR, source: "canonical", value: { responseVersion: V, kind: "optional_disclosure" }, expect: unscored("optional_disclosure", "optional_disclosure", "optional_disclosure") },
  { id: "har.canonical.private-check-in", ...HAR, source: "canonical", value: { responseVersion: V, kind: "private_check_in", ids: ["happy", "worried"] }, expect: unscored("private_check_in", "private_check_in", "private_check_in") },
];

export const bankedResponseFixture = (id: string): BankedResponseFixture => {
  const fixture = BANKED_RESPONSE_FIXTURES.find((f) => f.id === id);
  if (!fixture) throw new Error(`unknown banked response fixture: ${id}`);
  return fixture;
};
