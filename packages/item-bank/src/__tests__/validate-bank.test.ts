/**
 * scripts/validate-bank.mjs — the CI bank gate (`pnpm assessment:bank:validate`),
 * with its rules in scripts/validate-bank-lib.mjs.
 *
 * Four-area Discovery additions (implementation contract §6):
 *   - reviewed Speech / SEL content can enter the pipeline (subject "speech",
 *     optional measure / response_modes / content_language / rubric /
 *     surface), non-multiple-choice only for a non-academic measure;
 *   - reading MCQs are never relabelled as speech;
 *   - a coverage-blueprint report: math / reading floors (incl. the
 *     prerequisite ladder) FAIL, writing / SEL / speech gaps WARN;
 *   - the shipped v2 bank still validates OK.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error — plain ESM script without type declarations
import { blueprintCoverageReport, validateBank } from "../../scripts/validate-bank-lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const SCRIPTS_DIR = path.resolve(here, "../../scripts");
const SCRIPT = path.join(SCRIPTS_DIR, "validate-bank.mjs");
const V2_PATH = path.resolve(here, "../../data/assessment-bank-v2.json");
const loadV2 = () => JSON.parse(readFileSync(V2_PATH, "utf8"));

const reviewed = { status: "approved", reviewedBy: "Test Reviewer" };

/** A reviewed, non-MCQ Speech task — the shape future reviewed content takes. */
function speechTask(itemKey: string, gradeBand = "3") {
  return {
    itemKey,
    subject: "speech",
    skillId: `speech.expressive.${gradeBand}`,
    gradeBand,
    measure: "communication_measure",
    surface: "voice_response",
    response_modes: ["voice", "aac", "touch"],
    content_language: "en",
    prompt: "Tell me about the picture: what is happening?",
    rubric: {
      criteria: [
        { id: "expressive_content", description: "Describes the main event", weight: 0.6 },
        { id: "sentence_form", description: "Uses a complete utterance", weight: 0.4 },
      ],
    },
    review: reviewed,
  };
}

function withItems(extra: unknown[]) {
  const bank = loadV2();
  bank.items.push(...extra);
  return bank;
}

describe("validate-bank.mjs", () => {
  it("the shipped v2 bank still validates, with the blueprint gaps as warnings", () => {
    const { errors, warnings, pending } = validateBank(loadV2());
    expect(errors).toEqual([]);
    expect(pending).toBe(0);
    expect(warnings).toEqual([
      "ela.writing: thin at grade(s) 1-5 (fewer than 4 in-window item(s) or a prerequisite-ladder grade missing)",
      "sel: unsupported at grade(s) 10-12 (no in-window item)",
      "sel: thin at grade(s) 9 (fewer than 4 in-window item(s))",
      "speech: unsupported at grade(s) K-12 (discovery-coverage/1 has no speech learner tasks (0 item(s) in bank); governed external evidence only)",
    ]);
    const cli = spawnSync(process.execPath, [SCRIPT, V2_PATH], { encoding: "utf8" });
    expect(cli.status).toBe(0);
    expect(cli.stdout).toMatch(/^OK: 321 items/);
    expect(cli.stdout).toMatch(/WARN speech: unsupported at grade\(s\) K-12/);
  });

  it("accepts reviewed Speech content with its measure, response modes, language and rubric", () => {
    const { errors, warnings } = validateBank(withItems([speechTask("speech-3-describe-01"), speechTask("speech-4-describe-01", "4")]));
    expect(errors).toEqual([]);
    // Blueprint v1 still administers no Speech learner task — the gap stays visible.
    expect(warnings.join("\n")).toMatch(/speech: unsupported at grade\(s\) K-12 \(discovery-coverage\/1 has no speech learner tasks \(2 item\(s\) in bank\)/);
  });

  it("never lets a reading MCQ be relabelled as speech", () => {
    const reading = loadV2().items.find((i: any) => i.subject === "reading");
    const relabelled = { ...reading, itemKey: "speech-relabelled-01", subject: "speech" };
    const { errors } = validateBank(withItems([relabelled]));
    expect(errors).toContain(
      'speech-relabelled-01: speech items must declare measure "communication_measure" (reading items are never relabelled as speech)',
    );
    expect(errors.join("\n")).toMatch(/speech-relabelled-01: speech items need a "speech\." skillId/);
    // Even with the measure declared, a reading skill stays a reading skill.
    const disguised = { ...relabelled, itemKey: "speech-relabelled-02", measure: "communication_measure" };
    expect(validateBank(withItems([disguised])).errors).toContain(
      'speech-relabelled-02: speech items need a "speech." skillId (got "' + reading.skillId + '")',
    );
  });

  it("non-MCQ only for a non-academic measure, and only with a rubric; field vocabularies are closed", () => {
    const cases: Array<[Record<string, unknown>, RegExp]> = [
      [{ ...speechTask("x-1"), subject: "math", skillId: "math.x.3", measure: "academic_irt" }, /non-multiple-choice surface \("voice_response"\) is allowed only for a non-academic measure/],
      [{ ...speechTask("x-2"), rubric: undefined }, /x-2: a non-multiple-choice item needs a rubric/],
      [{ ...speechTask("x-3"), subject: "math", skillId: "math.x.3", measure: "sel_task" }, /x-3: measure "sel_task" is only for subject\(s\) sel/],
      [{ ...speechTask("x-4"), measure: "clinical_score" }, /x-4: unknown measure "clinical_score"/],
      [{ ...speechTask("x-5"), response_modes: ["telepathy"] }, /x-5: unknown response mode "telepathy"/],
      [{ ...speechTask("x-6"), response_modes: [] }, /x-6: response_modes must be a non-empty array/],
      [{ ...speechTask("x-7"), content_language: "English" }, /x-7: content_language must be a language tag/],
      [{ ...speechTask("x-8"), rubric: { criteria: [{ id: "a", description: "d", weight: 2 }] } }, /x-8: rubric weights must be in \[0, 1\]/],
      [{ ...speechTask("x-9"), surface: "hologram" }, /x-9: unknown surface "hologram"/],
    ];
    for (const [item, message] of cases) {
      expect(validateBank(withItems([item])).errors.join("\n")).toMatch(message);
    }
    // An SEL task may be non-MCQ under its own measure.
    const selTask = { ...speechTask("sel-3-feelings-task-01"), subject: "sel", skillId: "sel.emotion_recognition.3", measure: "sel_task" };
    expect(validateBank(withItems([selTask])).errors).toEqual([]);
  });

  it("math / reading floors (incl. the prerequisite ladder) FAIL; writing / SEL / speech gaps only WARN", () => {
    const bank = loadV2();
    // Drop every Grade 4 reading item: Grades 5-8 lose a ladder rung.
    bank.items = bank.items.filter((i: any) => !(i.subject === "reading" && i.gradeBand === "4"));
    const { errors } = validateBank(bank);
    expect(errors).toContain("grade 7: ela.reading has no prerequisite item at grade(s) 4");
    expect(errors).toContain("grade 5: ela.reading has no prerequisite item at grade(s) 4");

    // No writing and no SEL at all: legacy floors still hold, the blueprint warns, nothing fails.
    const noWritingSel = loadV2();
    noWritingSel.items = noWritingSel.items.filter((i: any) => i.subject !== "writing" && i.subject !== "sel");
    const r = validateBank(noWritingSel);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toContain("ela.writing: unsupported at grade(s) K-12 (no in-window item)");
    expect(r.warnings).toContain("sel: unsupported at grade(s) K-12 (no in-window item)");

    // Science + social studies never satisfy the math / reading floor.
    const report = blueprintCoverageReport(loadV2().items.filter((i: any) => i.subject === "science" || i.subject === "social_studies"));
    expect(report.errors).toContain("grade 7: math has only 0 item(s) in +/-3 window (< 4)");
    expect(report.errors).toContain("grade 7: ela.reading has only 0 item(s) in +/-3 window (< 4)");
  });

  it("the CLI exits 1 on a floor failure", () => {
    const bank = loadV2();
    bank.items = bank.items.filter((i: any) => i.subject !== "reading");
    const dir = mkdtempSync(path.join(tmpdir(), "validate-bank-"));
    const file = path.join(dir, "bank.json");
    writeFileSync(file, JSON.stringify(bank));
    const cli = spawnSync(process.execPath, [SCRIPT, file], { encoding: "utf8" });
    expect(cli.status).toBe(1);
    expect(cli.stderr).toMatch(/ela\.reading has only 0 item\(s\)/);
  });

  it("the CLI can never be skipped by how it is invoked (symlinked checkout or script, relative path)", () => {
    const bank = loadV2();
    bank.items = bank.items.filter((i: any) => i.subject !== "reading");
    const dir = mkdtempSync(path.join(tmpdir(), "validate-bank-link-"));
    const file = path.join(dir, "bank.json");
    writeFileSync(file, JSON.stringify(bank));
    // A symlinked scripts directory (a symlinked checkout) and a symlink to the script itself:
    // Node resolves the main module's real path, argv[1] keeps the link — a main-module
    // guard comparing the two would skip validation and exit 0.
    symlinkSync(SCRIPTS_DIR, path.join(dir, "scripts-link"), "dir");
    symlinkSync(SCRIPT, path.join(dir, "validate-link.mjs"));
    const invocations: Array<{ args: string[]; cwd?: string }> = [
      { args: [path.join(dir, "scripts-link", "validate-bank.mjs"), file] },
      { args: [path.join(dir, "validate-link.mjs"), file] },
      { args: [path.join("scripts-link", "validate-bank.mjs"), "bank.json"], cwd: dir },
    ];
    for (const { args, cwd } of invocations) {
      const failing = spawnSync(process.execPath, args, { encoding: "utf8", cwd });
      expect(failing.status, args.join(" ")).toBe(1);
      expect(failing.stderr).toMatch(/^FAIL: \d+ problem\(s\)/);
    }
    // And the same entry still passes a good bank.
    const ok = spawnSync(process.execPath, [path.join(dir, "scripts-link", "validate-bank.mjs"), V2_PATH], { encoding: "utf8" });
    expect(ok.status).toBe(0);
    expect(ok.stdout).toMatch(/^OK: 321 items/);
  });
});
