import { linguaChoiceSatisfies, linguaDisplay, linguaSelect, type LinguaState } from "./lingua-engine.js";
import { linguaTeachingSegmentSchema, type LinguaModel, type LinguaSegment } from "./lingua-model.js";
import { composerDisplay, composerPlanning } from "./lingua-composer-engine.js";
import type { LinguaExample, LinguaSpec } from "./lingua-specs.js";

function state(example: LinguaExample): LinguaState {
  const base: Omit<LinguaState, "display"> = { lines: example.lines, options: example.options, selected: null, goal: example.goal, register: example.register, ...(example.interaction ? { interaction: example.interaction } : {}), ...(example.speech ? { speech: example.speech } : {}), ...(example.reading ? { reading: example.reading } : {}), ...(example.entry ? { entry: example.entry } : {}), ...(example.form ? { form: example.form } : {}), ...(example.lexical ? { lexical: example.lexical } : {}), ...(example.script ? { script: example.script } : {}), ...(example.mediation ? { mediation: example.mediation } : {}), ...(example.composer ? { composer: example.composer, composerStage: "plan" as const } : {}) };
  return { ...base, display: linguaDisplay(base) };
}
function task(example: LinguaExample, kind: LinguaSpec["kind"], id: string): LinguaModel["guided"] {
  const initial = state(example);
  const choices = initial.options.map((_, selected) => {
    const next = linguaSelect(initial, selected);
    return { label: next.display.message, state: next, ...(linguaChoiceSatisfies(next) ? {} : { misconception: example.misconceptions?.[selected] ?? (kind === "lingua_listening_timeline" ? "detail_from_wrong_line" as const : "partner_detail_mismatch" as const) }) };
  });
  return { id, prompt: example.prompt, state: initial, choices, correct: choices.findIndex(c => linguaChoiceSatisfies(c.state)), hints: [example.explanation], right: example.explanation };
}
/**
 * The primary example set, then the spec's authored parallels in order.
 * The first set that shows no scored answer is served. A parallel is held
 * to a stricter check than the primary: none of its three scenes may show
 * a scored answer, because a parallel that only moved the answer from the
 * demonstration into a practice task would still give it away.
 */
export function generateLinguaTeachingSegment(kind: LinguaSpec["kind"], spec: LinguaSpec, options: { segmentId: string; avoid?: readonly string[] }): LinguaSegment | null {
  const primary = generateLinguaExampleSet(kind, spec, options);
  if (primary || !spec.parallels?.length || !options.avoid?.length) return primary;
  const tokens = options.avoid.map(token => token.trim().normalize("NFC").toLocaleLowerCase("es")).filter(Boolean);
  for (const parallel of spec.parallels) {
    const text = JSON.stringify(parallel).normalize("NFC").toLocaleLowerCase("es");
    if (tokens.some(token => text.includes(token))) continue;
    const segment = generateLinguaExampleSet(kind, { kind: spec.kind, construct: spec.construct, ...parallel }, options);
    if (segment) return segment;
  }
  return null;
}

function generateLinguaExampleSet(kind: LinguaSpec["kind"], spec: LinguaSpec, options: { segmentId: string; avoid?: readonly string[] }): LinguaSegment | null {
  if (kind !== spec.kind) return null;
  const demo = state(spec.demo);
  const demoText = [...(demo.mediation ? [JSON.stringify({ ...demo.mediation, explanation: spec.demo.explanation }), ...demo.options.map(o => JSON.stringify(o.mediationChoice))] : []),...(demo.composer ? [JSON.stringify({ ...demo.composer, explanation: spec.demo.explanation }), ...demo.options.flatMap(o => { if (!o.composerChoice) return []; const d = composerDisplay(demo.composer!, o.composerChoice, "form"); return [d.meaningDraft, d.finalDraft]; })] : []), ...(demo.script ? [JSON.stringify({ ...demo.script, explanation: spec.demo.explanation })] : []), ...(demo.lexical ? [JSON.stringify({ ...demo.lexical, explanation: spec.demo.explanation })] : []), ...(demo.form ? [JSON.stringify({ ...demo.form, explanation: spec.demo.explanation })] : []), ...(demo.entry ? [JSON.stringify({ ...demo.entry, explanation: spec.demo.explanation })] : []), ...(demo.speech ? [JSON.stringify({ ...demo.speech, explanation: spec.demo.explanation })] : []), ...demo.lines.map(l => l.text), ...demo.options.map(o => o.message)].join(" ").normalize("NFC").toLocaleLowerCase("es");
  if (options.avoid?.some(token => token.trim() && demoText.includes(token.trim().normalize("NFC").toLocaleLowerCase("es")))) return null;
  const selected = demo.options.findIndex((_, index) => linguaChoiceSatisfies(linguaSelect(demo, index)));
  if (selected < 0) return null;
  const guided = task(spec.guided, kind, "together");
  const wrong = guided.choices.find(c => c.misconception);
  if (!wrong?.misconception) return null;
  const reteachExplanation = spec.guided.composer ? `${wrong.state.display.composer!.reason} ${spec.guided.explanation}` : spec.guided.explanation;
  const result = {
    version: "teaching-segment/v1", segmentId: options.segmentId, domain: "world_languages",
    model: {
      kind, family: kind === "lingua_mediation_bridge" ? "lingua-10" : kind === "lingua_composer" ? "lingua-08" : kind === "lingua_script_board" ? "lingua-02" : kind === "lingua_lexical_map" ? "lingua-04" : kind === "lingua_form_builder" ? "lingua-05" : kind === "lingua_entry_map" ? "lingua-01" : kind === "lingua_listening_timeline" ? "lingua-03" : kind === "lingua_text_reader" ? "lingua-07" : kind === "lingua_speech_rehearsal" ? "lingua-06" : "lingua-09", construct: spec.construct,
      beats: [
        { id: "read", caption: demo.composer ? composerPlanning(demo.composer) : spec.demo.prompt, state: demo },
        { id: "connect", caption: `${demo.composer ? "Meaning revision: " : ""}I choose: “${demo.options[selected]!.message}”${demo.interaction ? ` This reply also fits: “${demo.interaction.alternative.message}”` : ""}`, why: spec.demo.explanation, state: linguaSelect(demo, selected) },
        ...(demo.composer ? [{ id: "form", caption: `Separate form correction: “${demo.composer.form.before}” → “${demo.composer.form.after}”. I keep the revised message and the writer's voice.`, why: demo.composer.form.reason, state: (() => { const next = { ...linguaSelect(demo, selected), composerStage: "form" as const }; return { ...next, display: linguaDisplay(next) }; })() }] : []),
      ], guided,
      misconception: {
        id: wrong.misconception, prompt: `Does “${wrong.label}” ${kind === "lingua_mediation_bridge" ? "preserve the source meaning, attribution, bounded scope and target audience" : kind === "lingua_composer" ? "serve the planned meaning goal without overwriting the writer's voice" : kind === "lingua_script_board" ? "preserve the reviewed script convention and written model" : kind === "lingua_lexical_map" ? "match the Spanish word's meaning and the cited evidence" : kind === "lingua_form_builder" ? "preserve the intended meaning and fit its cues" : kind === "lingua_entry_map" ? "fit what these language cards and practice plan show" : "give the detail this example needs"}?`, state: wrong.state, claimHolds: false,
        feedbackYes: reteachExplanation, feedbackNo: reteachExplanation,
        reteach: [{ id: "compare", caption: `${spec.guided.prompt}${spec.guided.interaction ? ` This reply also fits: “${spec.guided.interaction.alternative.message}”` : ""}`, why: reteachExplanation, state: guided.choices[guided.correct]!.state }],
        fresh: task(spec.fresh, kind, "new-scene"),
      },
      bridges: [
        { interest: "trains", caption: "Read it like a train sign. Match each detail to the question." },
        { interest: "space", caption: "Pretend you check a note for a space crew. Read it all before you reply." },
        { interest: "dinosaurs", caption: "Read it like a museum sign. Use what the note says. Do not guess." },
      ],
    },
  };
  const parsed = linguaTeachingSegmentSchema.safeParse(result);
  return parsed.success ? parsed.data : null;
}
