/**
 * C03 verifier probe (verify-1, re-run cycle) — the copy channels fix-1 did
 * NOT hold back must not carry the key either.
 *
 * `projectStepForClient` now strips `feedbackRight` / `anotherWay` / `hints`
 * and `scene.win` / `nudge` / `another`. Every OTHER string a wire step
 * carries before the answer — `brainWhy`, `readAloud`, `title`, `chunks[]`,
 * `runLine`, `visual.*` captions and labels, `vocab[]`, `scene.greet`,
 * `scene.oops`, `scene.title`, `scene.speech.hint`, … — is scanned here with
 * the same "names exactly the correct choice and none of the wrong ones"
 * heuristic the round-0 probe applied to the held-back fields, plus the
 * scene-kind rules (keyed option / count target / expected `name = value`).
 *
 * The problem statement itself (`prompt`, `simplePrompt`, `readAloud` as its
 * TTS script, `scene.prompt`) and the rendered stimulus (choice labels, order
 * items, sources/zones/pads/cards, band payloads, speech word/chips, the
 * micSeed model line) are the activity and are excluded by construction.
 *
 * Known stimulus lines that trip the token heuristic are allow-listed with
 * the reason each is the activity, not a leak — so a NEW authored line in any
 * of these fields that restates the key fails this test.
 */
import { describe, expect, it } from "vitest";
import { projectStepForClient } from "../src/answer-key.js";
import { getAllTemplates, HOMEWORK_TEMPLATE } from "../src/templates/index.js";

const TEMPLATES = [...getAllTemplates(), HOMEWORK_TEMPLATE];

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** `val` appears as a whole token (not inside a longer number/word). */
const hasToken = (text: string, val: string) => new RegExp(`(^|[^\\p{L}\\p{N}/])${esc(val)}(?![\\p{L}\\p{N}/])`, "iu").test(text);

/** Every string on a value, with its dotted path. */
function strings(v: unknown, path: string, out: Array<[string, string]>): void {
  if (typeof v === "string") {
    out.push([path, v]);
    return;
  }
  if (Array.isArray(v)) {
    v.forEach((x, i) => strings(x, `${path}[${i}]`, out));
    return;
  }
  if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) strings(x, path ? `${path}.${k}` : k, out);
}

/** The problem statement and the rendered stimulus: the activity, never a leak. */
const STIMULUS_PATHS =
  /^(id|kind|stage|prompt|simplePrompt|readAloud|micSeed|micLabel|difficultyTier|choices\[\d+\]\.(t|e|emoji|lang)|items\[\d+\]\..*|subjects\[\d+\]\..*|mouthCue\..*|visual\.(type|emoji|words(\[\d+\])?|sentences(\[\d+\])?)|scene\.(prompt|sceneId|tutor|theme|skill|primitive|band|variant|targetVoice|celebration)|scene\.(sources|zones|pads|cards|scaffolds)(\[\d+\])?(\..*)?|scene\.answer\..*|scene\.bandActivity\..*|scene\.speech\.(word|sound|chips(\[\d+\])?))$/;

/**
 * Authored lines that name the key because they ARE the stimulus (the fraction
 * bar labelled with the fraction the learner locates; the experiment card
 * whose prompt already states which plant got no water; the adult-facing
 * scene title that names the lesson's number). Each is listed with the
 * template/step/path it applies to — nothing else is exempt.
 */
const KNOWN_STIMULUS: ReadonlySet<string> = new Set([
  "nova.fractions-number-line.v1/nl4 visual.bars[0].label",
  "nova.fractions-number-line.v1/nl4 visual.numberline.points[0].label",
  "nova.stage-handoff.v1/hs5-nova scene.title",
  "nova.all-tutors.v1/at4-nova scene.title",
  "spark.what-plants-need.v1/sp5 visual.caption",
]);

describe("C03 probe: no residual wire copy field names the key exclusively", () => {
  it("ordinary keyed choice steps and keyed scenes: every remaining string on the projected step is the activity, not the answer", () => {
    const failures: string[] = [];
    let keyedSteps = 0;
    let keyedScenes = 0;
    for (const template of TEMPLATES) {
      for (const stored of template.lesson.steps) {
        const wire = projectStepForClient(stored) as unknown as Record<string, unknown>;
        const out: Array<[string, string]> = [];
        strings(wire, "", out);
        const label = (p: string) => `${template.id}/${stored.id} ${p}`;

        const choices = stored.choices ?? [];
        const correct = choices.filter((c) => c.correct);
        const wrong = choices.filter((c) => !c.correct).map((c) => c.t);
        if (!stored.scene && correct.length > 0 && choices.length >= 2) {
          keyedSteps += 1;
          for (const [p, text] of out) {
            if (STIMULUS_PATHS.test(p) || KNOWN_STIMULUS.has(label(p))) continue;
            const namesKey = correct.every((c) => hasToken(text, c.t));
            const namesAnyWrong = wrong.some((w) => hasToken(text, w));
            if (namesKey && !namesAnyWrong) failures.push(`${label(p)}: "${text}" -> key "${correct.map((c) => c.t).join(" | ")}" (wrong: ${wrong.join(" | ")})`);
          }
        }

        const scene = stored.scene;
        if (scene && (scene.answer.kind === "choice" || scene.answer.kind === "count" || scene.answer.kind === "values")) {
          keyedScenes += 1;
          const a = scene.answer;
          for (const [p, text] of out) {
            if (!p.startsWith("scene.") || STIMULUS_PATHS.test(p) || KNOWN_STIMULUS.has(label(p))) continue;
            if (a.kind === "choice") {
              const key = String(a.correct);
              const others = a.options.map(String).filter((o) => o !== key);
              if (hasToken(text, key) && others.some((o) => !hasToken(text, o))) failures.push(`${label(p)}: "${text}" names the keyed option ${key}`);
            } else if (a.kind === "count") {
              if (!hasToken(scene.prompt, String(a.target)) && hasToken(text, String(a.target))) failures.push(`${label(p)}: "${text}" states the target count ${a.target}`);
            } else {
              for (const [name, value] of Object.entries(a.expected)) {
                if (new RegExp(`(^|[^\\p{L}])${esc(name)}\\s*=\\s*[−-]?\\s*${esc(String(Math.abs(value)))}(?![\\p{N}])`, "iu").test(text)) failures.push(`${label(p)}: "${text}" states ${name} = ${value}`);
              }
            }
          }
        }
      }
    }
    expect(keyedSteps).toBeGreaterThan(100);
    expect(keyedScenes).toBeGreaterThan(5);
    expect(failures, `${failures.length} residual wire copy field(s) name the key:\n  ${failures.join("\n  ")}`).toEqual([]);
  });

  it("the allow-list is exact: every listed stimulus line still exists and still trips the heuristic (a stale entry is a hole)", () => {
    const seen = new Set<string>();
    for (const template of TEMPLATES) {
      for (const stored of template.lesson.steps) {
        const out: Array<[string, string]> = [];
        strings(projectStepForClient(stored), "", out);
        for (const [p] of out) {
          const key = `${template.id}/${stored.id} ${p}`;
          if (KNOWN_STIMULUS.has(key)) seen.add(key);
        }
      }
    }
    expect([...seen].sort()).toEqual([...KNOWN_STIMULUS].sort());
  });
});
