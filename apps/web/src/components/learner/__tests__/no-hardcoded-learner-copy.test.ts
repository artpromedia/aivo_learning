/**
 * Guard: no hard-coded English on the learner screens of the web app.
 *
 * Every learner-visible string in `src/components/learner/**` and
 * `src/app/learner/**` comes from the message catalogue (`messages/*.json`,
 * all ten locales). Four detectors read every source file (tests, specs,
 * stories and `*.fixture.ts` data excluded):
 *
 *   1. `scanCopy` from scripts/i18n/adult-copy-ratchet.mjs, the detector the
 *      adult ratchet uses: JSX text of two or more Latin words, and a literal
 *      value on aria-label, aria-description, placeholder, title, alt or
 *      accessibilityLabel. A value with no Latin letter (a math example such
 *      as "1/2", or "0") is not copy and is skipped.
 *   2. Assignments: a string or template literal assigned to a copy-shaped
 *      name (title, sub, body, message, label, text, description, …), e.g.
 *      `title = "Taking a quick pause"` or `{ label: "Plain" }`.
 *   3. Expressions: a literal returned or chosen by `?:`, `??`, `||`, `return`
 *      or `=>`, e.g. `retryable ? "Your helper is…" : "…"`.
 *   4. JSX text runs that mix words and expressions, e.g.
 *      `Moves tried: {count}` or `{n} of {total} rows`.
 *
 * A literal counts as copy when it reads like words: it starts with a
 * capitalised word, or holds two lowercase words; class lists, CSS values and
 * key names do not. Fallbacks handed to a `msg(key, fallback)` helper are not
 * scanned; instead every key such a helper asks for must exist in the English
 * catalogue, so the fallback never renders.
 *
 * ALLOWED lists what may stay, each with its reason. It can only shrink: an
 * entry the scan no longer finds (or finds fewer times) fails the test, so it
 * is removed or lowered in the same commit.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { isRatchetSource, scanCopy, stripComments } from "../../../../../../scripts/i18n/adult-copy-ratchet.mjs";

const webRoot = process.cwd();
const SCOPE = ["src/components/learner", "src/app/learner"];

interface Allowed {
  /** Path from apps/web. */
  file: string;
  /** The literal as reported; omit to allow `count` findings anywhere in the file. */
  value?: string;
  count: number;
  reason: string;
}

const ALLOWED: Allowed[] = [
  {
    file: "src/components/learner/homework/homeworkStudioModel.ts",
    count: 303,
    reason:
      "homework studio content catalogue (16 domains, ~290 strings); needs its own " +
      "translation pass into homeworkHelper.studio.<domain>.*. Shrink this count as it moves.",
  },
  {
    file: "src/components/learner/lesson-shell/ContractSidecar.tsx",
    count: 6,
    reason: "dev/QA overlay: mounts only when NEXT_PUBLIC_AIVO_CONTRACT_SIDECAR=true, which no build sets",
  },
  {
    file: "src/app/learner/(app)/studio-preview/StudioSlicePreview.tsx",
    count: 2,
    reason: "dev-only preview: page.tsx returns notFound() unless NODE_ENV=development and AIVO_STUDIO_PREVIEW=1",
  },
  {
    file: "src/components/learner/lesson-shell/teaching/domains/echo/EchoSceneView.tsx",
    value: 'hard-coded title="wordIds"',
    count: 1,
    reason: "`const title = \"wordIds\" in state ? …` picks a catalogue key; nothing renders the literal",
  },
  {
    file: "src/components/learner/stage/band/science/CodonChain.tsx",
    count: 64,
    reason: "CODONS values are ids, rendered through learningPatterns.science.aminoAcids.<id>",
  },
  {
    file: "src/components/learner/stage/band/science/BondingBuilder.tsx",
    count: 2,
    reason: "SHAPES names are ids, rendered through t(`shapes.${name}`)",
  },
  {
    file: "src/components/learner/studio/LearningStudioHost.tsx",
    value: "Marker",
    count: 2,
    reason: "sentinel piece id; the button renders t(\"marker\") for it",
  },
  {
    file: "src/components/learner/studio/LearningStudioHost.tsx",
    value: "Lab Instrument",
    count: 1,
    reason: "instrumentRef sent with the answer; the label renders t(\"labInstrument\")",
  },
  {
    file: "src/components/learner/PathMapClient.tsx",
    value: "PreK",
    count: 1,
    reason: "grade-band id passed into the pathNode message",
  },
  {
    file: "src/components/learner/lesson-shell/WhyLessonPanel.tsx",
    value: "Google Classroom",
    count: 1,
    reason: "product name",
  },
  { file: "src/components/learner/lesson-shell/WhyLessonPanel.tsx", value: "Canvas", count: 1, reason: "product name" },
  { file: "src/components/learner/lesson-shell/WhyLessonPanel.tsx", value: "Schoology", count: 1, reason: "product name" },
  {
    file: "src/components/learner/lesson-shell/teaching/domains/cadence/notation.ts",
    value: "Fine",
    count: 1,
    reason: "music notation glyph (Italian score marking), printed as written in every language",
  },
];

const STR = String.raw`("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\`(?:[^\`\\]|\\.)*\`)`;
const COPY_NAMES =
  "title|sub|subtitle|body|message|label|text|description|heading|placeholder|ariaLabel|actionLabel|retryLabel|" +
  "ctaLabel|caption|hint|prompt|badge|announce|alt|eyebrow|helper|summary|headline|note|tooltip|emptyLabel";
const ASSIGNMENT = new RegExp(String.raw`\b(${COPY_NAMES})\s*(?::|=|\?\?=?|\|\|=?)\s*\{?\s*` + STR, "g");
const EXPRESSION = new RegExp(String.raw`(?:\?(?!\?|\.)|:|\?\?|\|\||\breturn|=>)\s*` + STR, "g");
const JSX_RUN = /(?<=>)((?:[^<>{}]|\{[^{}<>]*\})+)(?=<)/g;
const CODE_WORDS =
  /[;=()`"'[\]|&]|=>|\b(export|interface|type|Promise|satisfies|extends|class|const|let|as|return|import|Partial|Record|Readonly|Array|function|new)\b/;

function staticText(literal: string): string {
  const body = literal.slice(1, -1);
  return literal.startsWith("`") ? body.replace(/\$\{[^}]*\}/g, " ") : body;
}

/** Whether a literal reads like words a learner would see. */
export function copyLike(value: string): boolean {
  const text = value.trim();
  if (!/[A-Za-z]{2,}/.test(text)) return false;
  const tokens = text.split(/\s+/);
  if (tokens.some((token) => /[[\]{}=<>]|^[a-z]+-[a-z0-9-]+$|^[a-z-]+:[a-z]/.test(token))) return false;
  if (/\d(px|ms|s|%|deg)\b|\b(ease|ease-out|solid|transparent|cubic-bezier)\b|gradient\(|^top left$|^px\b/.test(text)) return false;
  if (/^(Arrow(Up|Down|Left|Right)|Home|End|Enter|Escape|Tab|Backspace|Delete|PageUp|PageDown|Space)$/.test(text)) return false;
  if (/^[A-Z][a-z]+/.test(text)) return true;
  return tokens.filter((token) => /^[a-z]{2,}[.,!?:;…]?$/.test(token)).length >= 2;
}

export interface Finding {
  line: number;
  value: string;
}

/** Every hard-coded learner-visible literal in one source file. */
export function scanLearnerCopy(raw: string, tsx: boolean): Finding[] {
  const found: Finding[] = [];
  for (const finding of scanCopy(raw, "a learner screen")) {
    const quoted = /"(.*)"/.exec(finding.message)?.[1] ?? "";
    if (!/[A-Za-z]/.test(quoted)) continue; // "1/2", "0": a math example, not copy
    found.push({ line: finding.line, value: finding.message.replace(/ on a learner screen — use a catalog key$/, "") });
  }
  const scanned = new Set(found.map((finding) => finding.line));
  const text = stripComments(raw);
  const lineOf = (index: number) => text.slice(0, index).split("\n").length;
  const push = (index: number, value: string) => {
    const line = lineOf(index);
    if (!scanned.has(line)) found.push({ line, value: value.trim().replace(/\s+/g, " ") });
  };
  for (const match of text.matchAll(ASSIGNMENT)) {
    const value = staticText(match[2]);
    if (copyLike(value)) push(match.index ?? 0, value);
  }
  for (const match of text.matchAll(EXPRESSION)) {
    const start = match.index ?? 0;
    const before = text.slice(Math.max(0, start - 80), start + match[0].length - match[1].length);
    if (/fallback\s*:\s*$/.test(before) || /\bmsg\(\s*(?:"[^"]*"|`[^`]*`|[\w.]+)\s*,\s*$/.test(before)) continue;
    const value = staticText(match[1]);
    if (copyLike(value)) push(start, value);
  }
  if (tsx) {
    for (const match of text.matchAll(JSX_RUN)) {
      const value = match[1].replace(/\{[^{}]*\}/g, " ").trim();
      if (!/[A-Za-z]{2,}/.test(value) || CODE_WORDS.test(value)) continue;
      if (/^[:,.?!·]/.test(value) || (/[?:]$/.test(value) && !/^[A-Z]/.test(value))) continue;
      if (copyLike(value)) push(match.index ?? 0, value);
    }
  }
  return found;
}

function sources(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(path.join(webRoot, dir), { withFileTypes: true })) {
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== "__tests__" && entry.name !== "node_modules") walk(rel);
      } else if (isRatchetSource(rel) && !/\.fixture\.tsx?$/.test(rel)) out.push(rel);
    }
  };
  for (const dir of SCOPE) walk(dir);
  return out.sort();
}

const english = JSON.parse(fs.readFileSync(path.join(webRoot, "messages", "en.json"), "utf8")) as Record<string, unknown>;
const hasMessage = (key: string) =>
  typeof key.split(".").reduce<unknown>((node, part) => (node && typeof node === "object" ? (node as Record<string, unknown>)[part] : undefined), english) === "string";

describe("learner screens carry no hard-coded English", () => {
  const files = sources();
  const findings = new Map<string, Finding[]>();
  for (const file of files) {
    const found = scanLearnerCopy(fs.readFileSync(path.join(webRoot, file), "utf8"), file.endsWith(".tsx"));
    if (found.length > 0) findings.set(file, found);
  }

  it("reads the learner folders", () => {
    expect(files.length).toBeGreaterThan(200);
    expect(files).toContain("src/components/learner/lesson-shell/LessonStateScreen.tsx");
    expect(files).toContain("src/app/learner/(app)/baseline/PreparedBaseline.tsx");
  });

  it("finds no literal outside the allowlist", () => {
    const unexplained: string[] = [];
    for (const [file, found] of findings) {
      const fileWide = ALLOWED.find((entry) => entry.file === file && entry.value === undefined);
      const rest = found.filter((finding) => !ALLOWED.some((entry) => entry.file === file && entry.value === finding.value));
      if (fileWide && rest.length <= fileWide.count) continue;
      for (const finding of rest) unexplained.push(`${file}:${finding.line} ${JSON.stringify(finding.value)}`);
    }
    expect(unexplained, "move these strings to messages/*.json (all ten locales)").toEqual([]);
  });

  it("keeps the allowlist exact, so it can only shrink", () => {
    const stale: string[] = [];
    for (const entry of ALLOWED) {
      const found = findings.get(entry.file) ?? [];
      const valued = ALLOWED.filter((other) => other.file === entry.file && other.value !== undefined).map((other) => other.value);
      const count =
        entry.value === undefined
          ? found.filter((finding) => !valued.includes(finding.value)).length
          : found.filter((finding) => finding.value === entry.value).length;
      if (count !== entry.count) stale.push(`${entry.file} ${entry.value ?? "(file)"}: allowed ${entry.count}, found ${count}`);
    }
    expect(stale, "lower or remove these ALLOWED entries").toEqual([]);
  });

  it("gives every msg(key, fallback) helper a key the English catalogue has", () => {
    const missing: string[] = [];
    for (const file of files) {
      const raw = fs.readFileSync(path.join(webRoot, file), "utf8");
      const namespace = raw.includes("useHomeworkCopy(")
        ? "learner.lesson.homework"
        : /const msg = [^\n]*\bt\.has\(/.test(raw)
          ? /const t = useTranslations\("([^"]+)"\)/.exec(raw)?.[1]
          : undefined;
      if (!namespace) continue;
      const text = stripComments(raw);
      const keys = [
        ...[...text.matchAll(/\bmsg\(\s*"([^"]+)"\s*,/g)].map((match) => match[1]),
        ...[...text.matchAll(/\b(?:key|labelKey): "([^"]+)", fallback:/g)].map((match) => match[1]),
      ];
      for (const key of new Set(keys)) if (!hasMessage(`${namespace}.${key}`)) missing.push(`${file}: ${namespace}.${key}`);
    }
    expect(missing, "add these keys to messages/*.json; the English fallback must never render").toEqual([]);
  });
});

describe("the detectors", () => {
  it("catch a hard-coded state title, a ternary and a mixed JSX run", () => {
    const source = [
      'title = "Taking a quick pause";',
      'const copy = retryable ? "Your helper is taking a quick pause" : t("x");',
      "<p>Moves tried: {count}</p>",
      '<input placeholder="1/2" />',
      '<div className="rounded-lg border px-3" style={{ transition: "opacity 200ms ease" }} />',
    ].join("\n");
    expect(scanLearnerCopy(source, true).map((finding) => finding.value)).toEqual([
      'hard-coded title="Taking a quick pause"',
      "Your helper is taking a quick pause",
      "Moves tried:",
    ]);
  });

  it("leave a msg() fallback to the key check", () => {
    expect(scanLearnerCopy('msg("subjectLabelMath", "Math"); const x = { key: "a", fallback: "Reading" };', false)).toEqual([]);
  });
});
