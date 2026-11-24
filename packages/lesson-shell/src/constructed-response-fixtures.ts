/**
 * constructed-response/v1: two small FIXTURE definitions.
 *
 * They are worked examples for the subject orders and the inputs of the
 * shared scorer's tests. No lesson serves them and they are not listed in
 * `CONSTRUCTED_RESPONSE_DEFINITIONS`; a runtime scores them only when a test
 * registers them.
 *
 *   1. `fixture.evidence-explain@1`: cite the sentence, then explain it.
 *      A number that has two defensible answers, a sentence read with
 *      rubric patterns (equivalent wordings are accepted, an unanticipated
 *      wording goes to review, one known misreading is a miss with its own
 *      cue), and an optional field that is saved and never graded.
 *   2. `fixture.cooling-model@1`: read a model the learner has just run.
 *      A learner-designed table checked by a rule over its rows, a rate
 *      accepted in two units with a tolerance, an interval, and an order
 *      with two accepted sequences and one that needs a person.
 *
 * Server-held: this module contains accepted values. Never import it from
 * `client.ts`.
 */
import { CONSTRUCTED_RESPONSE_CONTRACT_VERSION } from "./constructed-response.js";
import type { ConstructedResponseDefinition, CriterionReading, FormReading } from "./constructed-response-scoring.js";

/** What the evidence fixture's learner reads. Sentence numbers are 1-based. */
export const FIXTURE_EVIDENCE_STIMULUS = {
  claim: "Shade keeps water cooler than direct sun.",
  sentences: [
    "Two cups of water sat outside at noon.",
    "After one hour the cup in the shade measured 18 degrees.",
    "Both cups were the same size.",
    "After one hour the cup in the sun measured 27 degrees.",
  ],
} as const;

export const FIXTURE_EVIDENCE_EXPLAIN: ConstructedResponseDefinition = {
  contractVersion: CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
  formId: "fixture.evidence-explain",
  version: 1,
  title: "Fixture: cite the sentence and explain how it supports the claim",
  fields: [
    { id: "sentence", kind: "number", label: "Which sentence supports the claim? Write its number." },
    { id: "why", kind: "text", label: "How does that sentence support the claim?" },
    { id: "wonder", kind: "text", label: "Is there anything you still wonder about? You can leave this empty.", optional: true },
  ],
  criteria: [
    {
      id: "evidence",
      statement: "Cites a sentence that reports a measured temperature (sentence 2 or sentence 4). Either is accepted.",
      check: { kind: "number", fieldId: "sentence", accept: [{ value: 2 }, { value: 4 }] },
      cue: "Read the sentence you chose again. Does it report something that was measured?",
    },
    {
      id: "reasoning",
      statement: "Links the measurement to the claim: the shaded cup was cooler, or the cup in the sun was warmer.",
      check: {
        kind: "text",
        fieldId: "why",
        accept: [
          "{any:0-6} (shade|shaded) {any:0-6} (cooler|colder|lower|cool|cold) {any:0-6}",
          "{any:0-6} (sun|sunny) {any:0-6} (warmer|hotter|higher|warm|hot) {any:0-6}",
          "{any:0-6} (cooler|colder|lower) {any:0-4} (shade|shaded) {any:0-6}",
          "{any:0-6} (warmer|hotter|higher) {any:0-4} (sun|sunny) {any:0-6}",
        ],
        // A known misreading: the size of the cups is not what the claim is about.
        reject: ["{any:0-6} (same_size|size|sized) {any:0-6}"],
      },
      cue: "Say what your sentence tells you about temperature. Then say how that fits the claim.",
    },
  ],
  review: { route: "adult_review", reviewerNote: "An explanation outside the listed wordings: check that it ties a measured temperature to the claim about shade." },
};

/** The model the cooling fixture's learner ran: starts at 20 °C and falls 2 °C each minute for 5 minutes. */
export const FIXTURE_COOLING_MODEL = { startCelsius: 20, dropPerMinute: 2, minutes: 5 } as const;

/**
 * The table is the learner's own: any three different times within the run,
 * each with the temperature the model shows at that time. Many tables are
 * right. A row with a time and no temperature is unfinished; a cell that is
 * not a number is work this rule does not read.
 */
function coolingTableFitsModel(reading: FormReading): CriterionReading {
  const rows = reading.table("readings");
  if (rows.every((row) => row.every((cell) => cell.length === 0))) return { outcome: "blank" };
  if (rows.some((row) => row.some((cell) => cell.length === 0))) return { outcome: "blank", detail: "incomplete" };
  const numbers = rows.map((row) => row.map((cell) => Number(cell.replace(/[−–]/g, "-"))));
  if (numbers.some((row) => row.some((value) => !Number.isFinite(value)))) return { outcome: "outside_rubric", detail: "unreadable" };
  const minutes = numbers.map((row) => row[0]!);
  if (new Set(minutes).size !== minutes.length) return { outcome: "not_met", detail: "repeated_time" };
  const { startCelsius, dropPerMinute, minutes: length } = FIXTURE_COOLING_MODEL;
  const fits = numbers.every(([minute, celsius]) => minute! >= 0 && minute! <= length && Math.abs(celsius! - (startCelsius - dropPerMinute * minute!)) <= 0.5);
  return { outcome: fits ? "met" : "not_met" };
}

export const FIXTURE_COOLING_MODEL_FORM: ConstructedResponseDefinition = {
  contractVersion: CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
  formId: "fixture.cooling-model",
  version: 1,
  title: "Fixture: record and read a cooling model",
  fields: [
    { id: "readings", kind: "table", label: "Choose three times. Record what the model shows at each.", rows: 3, cols: 2, columns: ["Minutes", "Temperature in °C"] },
    { id: "rate", kind: "number", label: "How fast does the water cool? Give the number and its unit." },
    { id: "range", kind: "interval", label: "Between which two temperatures does the model stay?", unit: "°C" },
    {
      id: "method",
      kind: "ordering",
      label: "Put the steps you took in order.",
      options: [
        { id: "record", label: "Record a reading" },
        { id: "compare", label: "Compare the readings" },
        { id: "set", label: "Set the starting temperature" },
        { id: "run", label: "Run the model" },
      ],
    },
  ],
  criteria: [
    {
      id: "readings-fit",
      statement: "Three different times within the run, each with the temperature the model shows then (within half a degree).",
      check: { kind: "custom", fieldIds: ["readings"], evaluate: coolingTableFitsModel },
      cue: "Check each row against the model. Run it to that time and read the temperature again.",
      cues: { incomplete: "One row of your table is not finished yet.", repeated_time: "Two rows use the same time. Choose a different time for one of them." },
    },
    {
      id: "rate",
      statement: "States the cooling rate with a unit: 2 °C per minute (as a fall or as a negative change), or 120 °C per hour.",
      check: {
        kind: "number",
        fieldId: "rate",
        accept: [
          { value: 2, tolerance: 0.05, units: ["°C/min", "C/min", "°C per minute", "degrees per minute", "degrees/min"] },
          { value: -2, tolerance: 0.05, units: ["°C/min", "C/min", "°C per minute", "degrees per minute", "degrees/min"] },
          { value: 120, tolerance: 3, units: ["°C/h", "C/h", "°C per hour", "degrees per hour"] },
          { value: -120, tolerance: 3, units: ["°C/h", "C/h", "°C per hour", "degrees per hour"] },
        ],
      },
      cue: "Look at two rows of your table. How much does the temperature change, and over how much time?",
      cues: { unit_missing: "Your rate needs a unit. What is changing, and over what time?", unit_mismatch: "Check your unit against the times in your table." },
    },
    {
      id: "range",
      statement: "Gives the interval the model stays within: 10 °C to 20 °C.",
      check: { kind: "interval", fieldId: "range", accept: [{ lower: 10, upper: 20, tolerance: 0.5 }] },
      cue: "Find the model's coldest and warmest readings across the whole run.",
      cues: { reversed: "Put the lower temperature first.", incomplete: "Give both ends of the interval." },
    },
    {
      id: "method-order",
      statement: "Sets up before running and records before comparing. Recording during or right after the run are both accepted.",
      check: {
        kind: "ordering",
        fieldId: "method",
        accept: [
          ["set", "run", "record", "compare"],
          ["set", "record", "run", "compare"],
        ],
        // Defensible when the model was already running at its default start: a person decides.
        review: [["run", "set", "record", "compare"]],
      },
      cue: "Think about what has to be ready before the model can show you anything.",
    },
  ],
  review: { route: "adult_review", reviewerNote: "Check a table the rule could not read, a rate in an unlisted unit, and an order that starts by running the model." },
};

/** Both fixtures, for a test that registers them. */
export const CONSTRUCTED_RESPONSE_FIXTURES: readonly ConstructedResponseDefinition[] = [FIXTURE_EVIDENCE_EXPLAIN, FIXTURE_COOLING_MODEL_FORM];
