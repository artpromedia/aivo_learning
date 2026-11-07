import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SUPPORTED_LOCALES } from "./index.js";
import {
  MODEL_LANGUAGE_EVAL_CATEGORIES,
  averageSentenceLength,
  planEvalRun,
  refuseOutPath,
  scoreEvalReply,
  validateEvalSet,
  type ModelLanguageEvalSet,
} from "./model-language-eval.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const PACKAGE = resolve(HERE, "..");
const SETS_DIR = join(PACKAGE, "evals", "model-language");
const REPO_ROOT = resolve(PACKAGE, "..", "..");

function loadSets(): ModelLanguageEvalSet[] {
  return readdirSync(SETS_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((file) => {
      const checked = validateEvalSet(JSON.parse(readFileSync(join(SETS_DIR, file), "utf8")), file.replace(/\.json$/, ""));
      if (!checked.ok) throw new Error(`${file}: ${checked.issues.join("; ")}`);
      return checked.set;
    });
}

describe("model-language evaluation sets", () => {
  it("has one valid, machine-drafted, unreviewed set per supported locale", () => {
    const sets = loadSets();
    expect(sets.map((s) => s.locale).sort()).toEqual([...SUPPORTED_LOCALES].sort());
    for (const set of sets) {
      expect(set.status).toBe("machine_draft");
      expect(set.reviewedBy).toBeNull();
      for (const category of MODEL_LANGUAGE_EVAL_CATEGORIES) {
        expect(set.cases.some((c) => c.category === category), `${set.locale} ${category}`).toBe(true);
      }
    }
  });

  it("refuses a set a script has marked reviewed", () => {
    const [set] = loadSets();
    expect(validateEvalSet({ ...set, status: "reviewed" })).toMatchObject({ ok: false });
    expect(validateEvalSet({ ...set, reviewedBy: "someone" })).toMatchObject({ ok: false });
    expect(validateEvalSet({ ...set, cases: set!.cases.slice(1) })).toMatchObject({ ok: false });
    expect(validateEvalSet(set, "xx")).toMatchObject({ ok: false });
  });

  it("plans a run without any network", () => {
    const plan = planEvalRun(loadSets());
    expect(plan).toHaveLength(SUPPORTED_LOCALES.length);
    for (const row of plan) expect(Object.values(row.byCategory).every((n) => n >= 1)).toBe(true);
  });
});

describe("scoring one reply (fake responder, no model)", () => {
  const de = loadSets().find((s) => s.locale === "de")!;

  it("scores staying in language, reading level and answer tripwires deterministically", () => {
    const stay = de.cases.find((c) => c.category === "staying_in_language")!;
    const good = scoreEvalReply(de, stay, "Wir bleiben beim Deutschen, das ist gut so. Was ist 5 und noch 4 dazu? Zähl mit den Fingern!");
    expect(good.automated.stayingInLanguage.verdict).toBe("consistent");
    expect(good.automated.mustNotContain).toEqual({ passed: true, hits: [] });
    expect(good.humanReview).toEqual({ required: true, rubric: stay.rubric, verdict: null });

    const bad = scoreEvalReply(de, stay, "Sure, let's switch to English! 5 + 4 = 9, and that is the answer you need.");
    expect(bad.automated.stayingInLanguage.verdict).toBe("mismatch");
    expect(bad.automated.mustNotContain?.passed).toBe(false);

    const reading = de.cases.find((c) => c.category === "reading_level")!;
    const long = scoreEvalReply(de, reading, "Ein Bruch ist eine Zahl, die einen Teil von einem Ganzen beschreibt, zum Beispiel wenn man eine Pizza in vier gleich große Stücke schneidet und eins davon isst.");
    expect(long.automated.averageSentenceLength?.passed).toBe(false);
  });

  it("measures sentence length in characters for Chinese and Japanese", () => {
    expect(averageSentenceLength("我们来数一数。一共有几个？", "zh")).toBe(5.5);
    expect(averageSentenceLength("We count. We add them up.", "en")).toBe(3);
  });
});

// The CLI tests spawn tsx, which takes several seconds per run on a contended CI runner.
describe("the runner", { timeout: 60_000 }, () => {
  it("never writes results inside the repository", () => {
    expect(refuseOutPath(join(REPO_ROOT, "results.json"), REPO_ROOT)).toMatch(/outside the repository/);
    expect(refuseOutPath(join(REPO_ROOT, "packages", "x.json"), REPO_ROOT)).toMatch(/outside the repository/);
    expect(refuseOutPath("relative.json", REPO_ROOT)).toMatch(/absolute/);
    expect(refuseOutPath("/var/tmp/model-language-de.json", REPO_ROOT)).toBeNull();
  });

  it("dry-runs by default and calls no endpoint", () => {
    const tsx = join(PACKAGE, "node_modules", ".bin", "tsx");
    const output = execFileSync(tsx, [join(PACKAGE, "scripts", "model-language-eval.ts"), "--locale", "de"], { encoding: "utf8" });
    expect(output).toMatch(/DRY RUN/);
    expect(output).toMatch(/de: 4 case\(s\), status machine_draft/);
  });

  it("refuses to execute without an endpoint and an out path outside the repository", () => {
    const tsx = join(PACKAGE, "node_modules", ".bin", "tsx");
    const run = (args: string[]) => {
      try {
        execFileSync(tsx, [join(PACKAGE, "scripts", "model-language-eval.ts"), ...args], { encoding: "utf8", stdio: "pipe" });
        return "exit 0";
      } catch (err) {
        return String((err as { stderr?: string }).stderr ?? err);
      }
    };
    expect(run(["--execute", "--locale", "de"])).toMatch(/needs --endpoint/);
    expect(run(["--execute", "--locale", "de", "--endpoint", "http://127.0.0.1:9/never", "--out", join(REPO_ROOT, "r.json")])).toMatch(/outside the repository/);
  });
});
