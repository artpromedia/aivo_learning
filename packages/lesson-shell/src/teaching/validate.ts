/**
 * teaching-program/v1 — the pedagogical program gate.
 *
 * A scene-schema pass or six stage labels are not teaching. This gate is the
 * offline qualification every authored (or later, generated) program and
 * every context realization must pass before it can be compiled and served:
 *
 *   PROGRAM
 *   - real explanation and a completed worked model precede guided work, and
 *     guided work precedes independent evidence (unless an exemption names
 *     its reason);
 *   - every worked model is an ordered chain of reasoning beats whose states
 *     hold the area-fraction invariants and whose actions actually change the
 *     state the way they claim;
 *   - a reteach uses a DIFFERENT representation from the model;
 *   - item stimuli carry no answer label, keys are unambiguous, and an
 *     `eq:a/b` fingerprint agrees with both the picture and the keyed choice;
 *   - the independent item was never demonstrated, guided or retaught
 *     (fingerprint freshness, theme-independent).
 *
 *   REALIZATION (against its program)
 *   - copy exists for every beat, model and item; narration agrees with each
 *     beat's semantic facts (counts, equality, the unit fraction);
 *   - learner-visible item text before an answer never states the key;
 *   - the realization is substantive (its lexicon is actually used), quiet
 *     when it claims to be, its shape is admitted by the construct, and it
 *     makes no unevidenced "you already know" claim.
 *
 * Pure. Returns every issue rather than throwing on the first.
 */
import {
  checkAreaFractionState,
  checkSameSizeWholes,
  fractionNameOf,
  partsAreEqual,
  stateFingerprint,
  type AreaFractionState,
} from "./area-fraction.js";
import {
  teachingProgramSchema,
  realizationSchema,
  type Beat,
  type BeatCopy,
  type CoreState,
  type ItemCopy,
  type TeachingItem,
  type TeachingNode,
  type TeachingProgram,
  type TeachingRealization,
} from "./program.js";

export interface TeachingIssue {
  code: string;
  path: string;
  message: string;
}

export interface TeachingValidation {
  ok: boolean;
  issues: TeachingIssue[];
}

const asState = (s: CoreState, shape: AreaFractionState["shape"] = "bar"): AreaFractionState => ({ ...s, shape });

const NUMBER_WORDS: Record<number, string[]> = {
  1: ["1", "one"],
  2: ["2", "two"],
  3: ["3", "three"],
  4: ["4", "four"],
  5: ["5", "five"],
  6: ["6", "six"],
  8: ["8", "eight"],
};
const ORDINAL_WORDS: Record<number, string[]> = {
  2: ["half", "halves"],
  3: ["third", "thirds"],
  4: ["fourth", "fourths", "quarter"],
  5: ["fifth"],
  6: ["sixth"],
  8: ["eighth"],
};
const SOUND_WORDS = /\b(whistle|whistles|toot|chug|choo|honk|crash|bang|boom|clang|roar)\b/i;
const UNEVIDENCED_CLAIM = /\b(you already know|you know how to|you've (already )?learned|you have (already )?learned|you remember)\b/i;

function mentionsNumber(text: string, n: number): boolean {
  const lower = text.toLowerCase();
  return (NUMBER_WORDS[n] ?? [String(n)]).some((w) => new RegExp(`(^|[^0-9/])${w}([^0-9/]|$)`, "i").test(lower));
}

/** Notation and spoken forms of a unit/non-unit fraction "a/b" a text could leak. */
export function answerForms(key: string): RegExp[] {
  const m = /^(\d+)\/(\d+)$/.exec(key);
  if (!m) return [];
  const [, a, b] = m;
  const forms: RegExp[] = [new RegExp(`(^|[^0-9])${a}\\s*/\\s*${b}([^0-9]|$)`)];
  const ord = ORDINAL_WORDS[Number(b)];
  if (ord && a === "1") forms.push(new RegExp(`\\bone[ -](${ord.join("|")})\\b`, "i"));
  if (ord && a !== "1") {
    const count = (NUMBER_WORDS[Number(a)] ?? [a]).join("|");
    forms.push(new RegExp(`\\b(${count})[ -](${ord.map((w) => (w.endsWith("s") ? w : `${w}s`)).join("|")})\\b`, "i"));
  }
  return forms;
}

/** Whether a beat's narration (and, for naming, caption) agrees with its semantic facts. */
function factIssues(beat: Beat, copy: BeatCopy, path: string): TeachingIssue[] {
  const issues: TeachingIssue[] = [];
  // The narration alone must carry the reasoning (a caption can't rescue a
  // narration that says the wrong count); the unit name must be in both.
  const text = copy.narration;
  for (const fact of beat.facts) {
    const [key, value] = fact.split("=");
    let ok = true;
    switch (key) {
      case "whole":
        ok = /\bwhole\b/i.test(text);
        break;
      case "parts":
      case "shaded":
        ok = mentionsNumber(text, Number(value));
        break;
      case "parts_equal":
        ok = /\b(equal|same (size|length|area|width))\b/i.test(text);
        break;
      case "parts_unequal":
        ok = /\b(not equal|unequal|different (sizes?|lengths?|areas?)|don't match|doesn't match|sticks out|hangs over)\b/i.test(text);
        break;
      case "unit":
        ok = text.includes(value!) && copy.caption.includes(value!);
        break;
      default:
        issues.push({ code: "unknown_fact", path, message: `fact "${fact}" has no checker` });
        continue;
    }
    if (!ok) issues.push({ code: "narration_disagrees_with_fact", path, message: `narration/caption does not express "${fact}"` });
  }
  return issues;
}

/** Whether the action actually transforms pre into post the way it claims. */
function actionIssues(beat: Beat, path: string): TeachingIssue[] {
  const { pre, post, action } = beat;
  const bad = (message: string) => [{ code: "action_state_mismatch", path, message }];
  switch (action) {
    case "show_whole":
      return post.parts === null ? [] : bad("show_whole must present an uncut whole");
    case "partition":
      return pre.parts === null && post.parts !== null && partsAreEqual(post.parts) && post.shaded.length === 0
        ? []
        : bad("partition must cut an uncut whole into equal, unshaded parts");
    case "highlight":
      return post.parts !== null && post.shaded.length > pre.shaded.length ? [] : bad("highlight must shade more parts");
    case "name":
      return post.label !== null && fractionNameOf(post) === post.label ? [] : bad("name must label the state with its fraction");
    case "overlay":
    case "contrast":
      return post.parts !== null && !partsAreEqual(post.parts) ? [] : bad(`${action} must show the unequal parts being compared`);
    case "recut":
      return pre.parts !== null && !partsAreEqual(pre.parts) && post.parts !== null && partsAreEqual(post.parts)
        ? []
        : bad("recut must replace unequal parts with equal parts");
  }
}

function beatChainIssues(beats: Beat[], path: string): TeachingIssue[] {
  const issues: TeachingIssue[] = [];
  beats.forEach((beat, i) => {
    const bp = `${path}.beats[${i}](${beat.id})`;
    for (const state of [beat.pre, beat.post]) {
      for (const inv of checkAreaFractionState(asState(state))) issues.push({ code: inv.code, path: bp, message: inv.message });
    }
    issues.push(...actionIssues(beat, bp));
    const prev = beats[i - 1];
    if (prev && stateFingerprint(asState(prev.post)) !== stateFingerprint(asState(beat.pre))) {
      issues.push({ code: "beat_discontinuity", path: bp, message: "a beat must start where the previous beat ended" });
    }
  });
  const last = beats[beats.length - 1];
  if (last && last.post.label === null) {
    issues.push({ code: "model_without_conclusion", path, message: "a worked model must end on the named result" });
  }
  return issues;
}

function itemIssues(item: TeachingItem, path: string): TeachingIssue[] {
  const issues: TeachingIssue[] = [];
  item.stimulus.forEach((s, i) => {
    for (const inv of checkAreaFractionState(asState(s))) issues.push({ code: inv.code, path: `${path}.stimulus[${i}]`, message: inv.message });
    if (s.label !== null) {
      issues.push({ code: "answer_on_stimulus", path: `${path}.stimulus[${i}]`, message: "an item's picture must not print a fraction label" });
    }
  });
  const sameSize = checkSameSizeWholes(item.stimulus.map((s) => asState(s)));
  if (sameSize) issues.push({ code: "unequal_wholes", path, message: sameSize });
  const correct = item.choices.filter((c) => c.correct);
  if (correct.length !== 1) issues.push({ code: "ambiguous_key", path, message: "an item needs exactly one keyed choice" });
  const keys = item.choices.map((c) => c.key);
  if (new Set(keys).size !== keys.length) issues.push({ code: "duplicate_choice", path, message: "choice keys must be distinct" });
  const eq = /^eq:(\d+\/\d+)$/.exec(item.answerFingerprint);
  if (eq) {
    const pictured = stateFingerprint(asState(item.stimulus[0]!));
    if (pictured !== item.answerFingerprint) {
      issues.push({ code: "fingerprint_disagrees_with_stimulus", path, message: `fingerprint ${item.answerFingerprint} but the picture is ${pictured}` });
    }
    if (correct[0] && correct[0].key !== eq[1]) {
      issues.push({ code: "key_disagrees_with_stimulus", path, message: `keyed ${correct[0].key} but the picture shows ${eq[1]}` });
    }
  }
  return issues;
}

function* itemsOf(node: TeachingNode): Generator<TeachingItem> {
  if (node.role === "guided") {
    yield node.item;
    if (node.reteach) yield node.reteach.followUp;
  } else if (node.role === "independent" || node.role === "transfer") {
    yield node.item;
  }
}

/** Validate a program on its own. */
export function validateTeachingProgram(input: unknown): TeachingValidation {
  const parsed = teachingProgramSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ code: "schema", path: i.path.join("."), message: i.message })),
    };
  }
  const program = parsed.data;
  const issues: TeachingIssue[] = [];
  const exempt = new Set(program.exemptions.map((e) => e.role));

  // Unique identities: concept/program/node/beat/item ids never collide.
  const ids = new Map<string, number>();
  const note = (id: string) => ids.set(id, (ids.get(id) ?? 0) + 1);
  for (const node of program.nodes) {
    note(node.id);
    if (node.role === "model") node.beats.forEach((b) => note(b.id));
    if (node.role === "guided" && node.reteach) node.reteach.beats.forEach((b) => note(b.id));
    for (const item of itemsOf(node)) note(item.id);
  }
  for (const [id, n] of ids) if (n > 1) issues.push({ code: "duplicate_id", path: id, message: `id ${id} is used ${n} times` });

  // Sequence: explain → model → guided → independent → reflect.
  const firstIndex = (role: TeachingNode["role"]) => program.nodes.findIndex((n) => n.role === role);
  const independentAt = firstIndex("independent");
  const require = (role: TeachingNode["role"], before: number | null) => {
    const at = firstIndex(role);
    if (at < 0) {
      if (!exempt.has(role)) issues.push({ code: "missing_phase", path: role, message: `the program has no ${role} node and no exemption` });
      return;
    }
    if (before !== null && before >= 0 && at > before) {
      issues.push({ code: "phase_out_of_order", path: role, message: `${role} must come before independent evidence` });
    }
  };
  require("explain", independentAt);
  require("model", independentAt);
  require("guided", independentAt);
  if (independentAt < 0) issues.push({ code: "missing_phase", path: "independent", message: "a teaching program must end in fresh independent evidence" });
  require("reflect", null);
  const explainAt = firstIndex("explain");
  const modelAt = firstIndex("model");
  if (explainAt >= 0 && modelAt >= 0 && modelAt < explainAt) {
    issues.push({ code: "phase_out_of_order", path: "model", message: "the explanation must precede the worked model" });
  }
  const guidedAt = firstIndex("guided");
  if (guidedAt >= 0 && modelAt >= 0 && guidedAt < modelAt) {
    issues.push({ code: "phase_out_of_order", path: "guided", message: "guided work must follow the worked model" });
  }

  const modelRepresentations = new Set<string>();
  const exposed = new Set<string>();
  program.nodes.forEach((node, i) => {
    const path = `nodes[${i}](${node.id})`;
    if (node.role === "model") {
      modelRepresentations.add(node.representation);
      issues.push(...beatChainIssues(node.beats, path));
      node.beats.forEach((b) => exposed.add(stateFingerprint(asState(b.post))));
    }
    if (node.role === "guided" && node.reteach) {
      if (modelRepresentations.has(node.reteach.representation)) {
        issues.push({ code: "reteach_same_representation", path, message: "a reteach must change the representation, not repeat the model" });
      }
      // A reteach starts from the misconception picture the learner just saw.
      issues.push(...beatChainIssues(node.reteach.beats, `${path}.reteach`));
    }
    for (const item of itemsOf(node)) {
      issues.push(...itemIssues(item, `${path}.item(${item.id})`));
      if (node.role === "independent" && exposed.has(item.answerFingerprint)) {
        issues.push({
          code: "independent_item_exposed",
          path,
          message: `independent item ${item.id} (${item.answerFingerprint}) was already demonstrated or practiced`,
        });
      }
    }
    // Everything shown before the independent check counts as exposure.
    if (node.role === "guided") {
      exposed.add(node.item.answerFingerprint);
      if (node.reteach) {
        node.reteach.beats.forEach((b) => exposed.add(stateFingerprint(asState(b.post))));
        exposed.add(node.reteach.followUp.answerFingerprint);
      }
    }
    if (node.role === "transfer") exposed.add(node.item.answerFingerprint);
    if (node.objectiveRole === "bridge" && program.prerequisites.length === 0) {
      issues.push({ code: "unbound_bridge", path, message: "a bridge node needs a declared prerequisite" });
    }
  });

  return { ok: issues.length === 0, issues };
}

function itemCopyIssues(item: TeachingItem, copy: ItemCopy | undefined, path: string): TeachingIssue[] {
  if (!copy) return [{ code: "missing_copy", path, message: `no copy for item ${item.id}` }];
  const issues: TeachingIssue[] = [];
  if (copy.stimulusText.length !== item.stimulus.length) {
    issues.push({ code: "static_equivalent_mismatch", path, message: "one text equivalent per stimulus picture" });
  }
  const key = item.choices.find((c) => c.correct)?.key ?? "";
  const forms = answerForms(key);
  // Everything the learner reads BEFORE answering. anotherWay/feedbackRight
  // are server-held until the ladder serves them.
  const visible: Array<[string, string]> = [
    ["prompt", copy.prompt],
    ["simplePrompt", copy.simplePrompt],
    ...copy.hints.map((h, i) => [`hints[${i}]`, h] as [string, string]),
    ...copy.stimulusText.map((t, i) => [`stimulusText[${i}]`, t] as [string, string]),
  ];
  for (const [field, text] of visible) {
    if (forms.some((re) => re.test(text))) {
      issues.push({ code: "answer_leak", path: `${path}.${field}`, message: `learner-visible text states the key ${key}` });
    }
  }
  for (const choice of item.choices) {
    if (!/^\d+\/\d+$/.test(choice.key) && !copy.choiceText?.[choice.key]) {
      issues.push({ code: "missing_choice_text", path, message: `choice "${choice.key}" needs learner-facing text` });
    }
  }
  return issues;
}

/** Validate one realization against its program. */
export function validateRealization(program: TeachingProgram, input: unknown): TeachingValidation {
  const parsed = realizationSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({ code: "schema", path: i.path.join("."), message: i.message })),
    };
  }
  const r = parsed.data;
  const issues: TeachingIssue[] = [];
  const base = `realization(${r.contextId})`;
  if (!program.objective.allowedShapes.includes(r.shape)) {
    issues.push({ code: "construct_shape_mismatch", path: base, message: `${r.shape} is not admitted by ${program.objective.construct}` });
  }
  const lexicon = r.lexicon.map((w) => w.toLowerCase());
  const usesLexicon = (text: string) => lexicon.some((w) => text.toLowerCase().includes(w));

  const allText: Array<[string, string]> = [];
  for (const node of program.nodes) {
    if (node.role === "model") {
      if (!r.models[node.id]) issues.push({ code: "missing_copy", path: `${base}.models.${node.id}`, message: "no title/prompt for model" });
      for (const beat of node.beats) {
        const copy = r.beats[beat.id];
        if (!copy) {
          issues.push({ code: "missing_copy", path: `${base}.beats.${beat.id}`, message: `no copy for beat ${beat.id}` });
          continue;
        }
        issues.push(...factIssues(beat, copy, `${base}.beats.${beat.id}`));
        allText.push([`beats.${beat.id}`, copy.narration]);
      }
    }
    if (node.role === "guided" && node.reteach) {
      if (!r.models[`${node.id}.reteach`]) {
        issues.push({ code: "missing_copy", path: `${base}.models.${node.id}.reteach`, message: "no title/prompt for reteach" });
      }
      for (const beat of node.reteach.beats) {
        const copy = r.beats[beat.id];
        if (!copy) {
          issues.push({ code: "missing_copy", path: `${base}.beats.${beat.id}`, message: `no copy for beat ${beat.id}` });
          continue;
        }
        issues.push(...factIssues(beat, copy, `${base}.beats.${beat.id}`));
        allText.push([`beats.${beat.id}`, copy.narration]);
      }
    }
    for (const item of itemsOf(node)) {
      const copy = r.items[item.id];
      issues.push(...itemCopyIssues(item, copy, `${base}.items.${item.id}`));
      if (copy) allText.push([`items.${item.id}`, copy.prompt]);
    }
  }
  // Substantive context: every beat and item prompt of an INTEREST context
  // actually speaks in that context. (The neutral core has no theme to use.)
  for (const [field, text] of r.interestSlugs.length ? allText : []) {
    if (!usesLexicon(text)) {
      issues.push({ code: "decorative_theme", path: `${base}.${field}`, message: "the context is not used — a renamed or decorative theme fails" });
    }
  }
  const everything = JSON.stringify(r);
  if (r.quiet && SOUND_WORDS.test(everything)) {
    issues.push({ code: "quiet_violation", path: base, message: "a quiet realization uses sound words" });
  }
  if (UNEVIDENCED_CLAIM.test(everything)) {
    issues.push({ code: "unevidenced_prior_knowledge", path: base, message: "copy asserts prior knowledge; use neutral we'll-check language" });
  }
  if (r.prerequisiteCheck.choices.length < 3 || !/new|teach|show me/i.test(r.prerequisiteCheck.choices[2]!)) {
    issues.push({ code: "missing_novice_route", path: `${base}.prerequisiteCheck`, message: "the check must offer a non-penalizing I'm-new route" });
  }
  return { ok: issues.length === 0, issues };
}

/**
 * Two realizations of one program are substantively different contexts:
 * every beat narration and item prompt differs, the art or shape differs and
 * the lexicons do not overlap. Recoloring, renaming one noun or adding an
 * emoji fails this.
 */
export function realizationsAreDistinct(a: TeachingRealization, b: TeachingRealization): { ok: boolean; sameFields: string[] } {
  const sameFields: string[] = [];
  for (const [id, copy] of Object.entries(a.beats)) if (b.beats[id]?.narration === copy.narration) sameFields.push(`beats.${id}`);
  for (const [id, copy] of Object.entries(a.items)) if (b.items[id]?.prompt === copy.prompt) sameFields.push(`items.${id}`);
  if (a.explain.chunks.join("|") === b.explain.chunks.join("|")) sameFields.push("explain.chunks");
  if (a.skin.art === b.skin.art && a.shape === b.shape && a.skin.wholeNoun === b.skin.wholeNoun) sameFields.push("skin");
  const overlap = a.lexicon.filter((w) => b.lexicon.includes(w));
  if (overlap.length === a.lexicon.length) sameFields.push("lexicon");
  return { ok: sameFields.length === 0, sameFields };
}
