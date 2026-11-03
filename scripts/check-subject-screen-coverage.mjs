#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const TODAY = "2026-11-03";
const RULES = ["R1", "R2", "R3", "R4", "R5", "R6", "EXCEPTIONS"];
const BAND_LABELS = new Map([
  ["Pre-K to 2", "prek2"],
  ["3 to 5", "g35"],
  ["6 to 8", "g68"],
  ["9 to 12", "g912"],
]);
const ENGINE_ENTRY_POINT_RE =
  /\b(?:evaluateSceneAnswer|correctSceneResponse|scoreAnswer|scoreTaskSupportAttempt|validateDomainTask|validateAuthoredPackFloor)\b/;
const SCORING_ASSERTION_RE =
  /\.(?:toBe|toEqual|toStrictEqual)\s*\(\s*["'`](?:correct|incorrect)["'`]\s*\)/i;
const ACCESSIBILITY_ASSERTION_RE =
  /(?:\b(?:getByRole|findByRole|queryByRole|toHaveRole|toHaveAccessibleName)\b|\brole\s*=\s*["'`]|aria-[\w-]+|\baccessibility(?:Label|Role|State)\b|\baxe\b)/i;
const TEST_PATH_RE =
  /(?:^|\/)(?:tests|__tests__)(?:\/|$)|\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const jsonOutput = args.includes("--json");
const rootArgIndex = args.indexOf("--root");
const root = path.resolve(
  rootArgIndex >= 0 ? args[rootArgIndex + 1] : path.join(scriptDir, ".."),
);

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted && char === '"' && text[index + 1] === '"') {
      field += '"';
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || index === text.length - 1) && !quoted) {
      if (index === text.length - 1 && char !== "\n") field += char;
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("coverage-matrix.csv has an unterminated quoted field");
  return rows.filter((values) => values.some((value) => value.trim() !== ""));
}

function isIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function exceptionShapeError(value, kind, index) {
  const prefix = `${kind}[${index}]`;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return `${prefix} must be an object`;
  }
  const required =
    kind === "rows"
      ? ["subject", "subDomain", "band", "reason", "decidedBy", "date", "reviewBy"]
      : ["patternId", "rule", "reason", "decidedBy", "date", "reviewBy"];
  for (const key of required) {
    if (typeof value[key] !== "string" || value[key].trim() === "") {
      return `${prefix}.${key} must be a non-empty string`;
    }
  }
  if (!isIsoDate(value.date)) return `${prefix}.date must be YYYY-MM-DD`;
  if (!isIsoDate(value.reviewBy)) return `${prefix}.reviewBy must be YYYY-MM-DD`;
  if (value.reviewBy < TODAY) return `${prefix}.reviewBy is earlier than ${TODAY}`;
  if (kind === "patterns" && value.band !== undefined && !BAND_LABELS.has(value.band)) {
    if (!["prek2", "g35", "g68", "g912"].includes(value.band)) {
      return `${prefix}.band must be a registered band`;
    }
  }
  if (
    kind === "patterns" &&
    !["planned", "R2", "R3", "R4", "R5", "R6"].includes(value.rule)
  ) {
    return `${prefix}.rule must be planned or a coverage rule`;
  }
  if (
    kind === "rows" &&
    value.subject === "Math" &&
    /^(?:Calculus|AP Statistics)/i.test(value.subDomain)
  ) {
    const ownerDecision =
      "owner decision (final): calculus and AP statistics deferred";
    if (value.decidedBy !== ownerDecision || value.reviewBy !== "2027-08-01") {
      return `${prefix} must retain the final calculus/AP Statistics owner decision and 2027-08-01 review`;
    }
  }
  return null;
}

function collectExceptions(value) {
  const errors = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { rows: [], patterns: [], errors: ["exception file must contain an object"] };
  }
  for (const key of ["rows", "patterns"]) {
    if (!Array.isArray(value[key])) {
      errors.push(`${key} must be an array`);
      continue;
    }
    value[key].forEach((exception, index) => {
      const error = exceptionShapeError(exception, key, index);
      if (error) errors.push(error);
    });
  }
  const rows = Array.isArray(value.rows) ? value.rows : [];
  const patterns = Array.isArray(value.patterns) ? value.patterns : [];
  const rowKeys = new Set();
  for (const [index, exception] of rows.entries()) {
    if (exception && typeof exception === "object") {
      const key = [exception.subject, exception.subDomain, exception.band].join("\u0000");
      if (rowKeys.has(key)) errors.push(`rows[${index}] duplicates a row exception`);
      rowKeys.add(key);
    }
  }
  const patternKeys = new Set();
  for (const [index, exception] of patterns.entries()) {
    if (exception && typeof exception === "object") {
      const key = [exception.patternId, exception.rule, exception.band ?? ""].join("\u0000");
      if (patternKeys.has(key)) errors.push(`patterns[${index}] duplicates a pattern exception`);
      patternKeys.add(key);
    }
  }
  return { rows, patterns, errors };
}

function isValidException(exception, kind) {
  return exceptionShapeError(exception, kind, 0) === null;
}

function rowExceptionFor(exceptions, row) {
  return exceptions.rows.find(
    (exception) =>
      exception.subject === row.subject &&
      exception.subDomain === row.subDomain &&
      exception.band === row.band &&
      isValidException(exception, "rows"),
  );
}

function patternExceptionFor(exceptions, patternId, rule, band) {
  return exceptions.patterns.find(
    (exception) =>
      isValidException(exception, "patterns") &&
      exception.patternId === patternId &&
      (exception.rule === rule || (rule !== "planned" && exception.rule === "planned")) &&
      (exception.band === undefined || exception.band === band),
  );
}

function pathExists(relativePath) {
  if (typeof relativePath !== "string" || relativePath.trim() === "") return false;
  const absolutePath = path.resolve(root, relativePath);
  const relativeToRoot = path.relative(root, absolutePath);
  return !relativeToRoot.startsWith("..") && !path.isAbsolute(relativeToRoot) && fs.existsSync(absolutePath);
}

function isTestPath(relativePath) {
  return typeof relativePath === "string" && TEST_PATH_RE.test(relativePath.replaceAll("\\", "/"));
}

function findTestFiles() {
  const testFiles = [];
  const ignoredDirectories = new Set([".git", "node_modules", "dist", "build", "coverage"]);
  const visit = (directory) => {
    if (!fs.existsSync(directory)) return;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) {
        visit(path.join(directory, entry.name));
      } else if (entry.isFile()) {
        const absolutePath = path.join(directory, entry.name);
        const relativePath = path.relative(root, absolutePath).replaceAll(path.sep, "/");
        if (isTestPath(relativePath)) testFiles.push(relativePath);
      }
    }
  };
  for (const directory of ["apps", "packages", "scripts", "tests"]) {
    visit(path.join(root, directory));
  }
  return testFiles;
}

function sceneBands(scene) {
  const explicitBand = scene.learnerAgeBand ?? scene.ageBand ?? scene.band;
  const directBand = {
    prek2: "prek2",
    g35: "g35",
    g68: "g68",
    g912: "g912",
    "6-8": "g68",
    "9-12": "g912",
    "6 to 8": "g68",
    "9 to 12": "g912",
  }[explicitBand];
  if (directBand) return [directBand];
  if (explicitBand === "k5") {
    const density =
      scene.bandActivity?.density ??
      scene.bandActivity?.model?.density ??
      scene.activity?.density;
    if (density === "prek2" || density === "g35") return [density];
    return ["prek2", "g35"];
  }
  return [];
}

function sceneLike(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.sceneId === "string" &&
    typeof value.skill === "string" &&
    typeof value.band === "string"
  );
}

function schemaOf(value) {
  return (
    (typeof value?.schema === "string" && value.schema) ||
    (typeof value?.domainTask?.schema === "string" && value.domainTask.schema) ||
    (typeof value?.step?.domainTask?.schema === "string" && value.step.domainTask.schema) ||
    (typeof value?.response?.schema === "string" && value.response.schema) ||
    null
  );
}

function allExportedArrays(...modules) {
  return modules.flatMap((module) =>
    Object.entries(module ?? {}).flatMap(([exportName, value]) =>
      Array.isArray(value) ? [{ exportName, value }] : [],
    ),
  );
}

function sceneEvidence(arrays) {
  const byId = new Map();
  for (const { value } of arrays) {
    for (const scene of value) {
      if (sceneLike(scene) && !byId.has(scene.sceneId)) byId.set(scene.sceneId, scene);
    }
  }
  return [...byId.values()];
}

function fixtureEvidence(arrays) {
  const fixtures = [];
  const seen = new Set();
  for (const { value } of arrays) {
    for (const fixture of value) {
      const schema = schemaOf(fixture);
      if (!schema) continue;
      const id = fixture.cardId ?? fixture.id ?? fixture.step?.id ?? schema;
      const key = `${schema}\u0000${id}`;
      if (!seen.has(key)) {
        fixtures.push({ id, schema });
        seen.add(key);
      }
    }
  }
  return fixtures;
}

function markdownExceptionLines(text, patternId) {
  const escaped = patternId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`\\b${escaped}\\b`);
  return text
    .split(/\r?\n/)
    .filter((line) => pattern.test(line) && /\b\d{4}-\d{2}-\d{2}\b/.test(line));
}

function indexTestFiles(relativePaths) {
  return relativePaths.map((relativePath) => {
    const text = fs.readFileSync(path.resolve(root, relativePath), "utf8");
    const engineReference = ENGINE_ENTRY_POINT_RE.test(text);
    const scoringAssertion = SCORING_ASSERTION_RE.test(text);
    return {
      path: relativePath,
      text,
      engineReference,
      scoringAssertion,
      accessibility: ACCESSIBILITY_ASSERTION_RE.test(text),
    };
  });
}

function testEvidence(entry, indexedTests) {
  const registered = (Array.isArray(entry.tests) ? entry.tests : [])
    .map((relativePath) => indexedTests.find((test) => test.path === relativePath))
    .filter(Boolean);
  const exemplarTest = indexedTests.find((test) =>
    (Array.isArray(entry.exemplars) ? entry.exemplars : []).some((exemplar) =>
      test.text.includes(exemplar),
    ),
  );
  const scoringFallback = indexedTests.find(
    (test) => test.engineReference || (exemplarTest === test && test.scoringAssertion),
  );
  const accessibilityFallback = indexedTests.find((test) => test.accessibility);
  const evidence = [...registered];
  for (const fallback of [scoringFallback, accessibilityFallback]) {
    if (fallback && !evidence.some((test) => test.path === fallback.path)) evidence.push(fallback);
  }
  return evidence.map(({ path: testPath, engineReference, scoringAssertion, accessibility, text }) => {
    const exemplarReference = (Array.isArray(entry.exemplars) ? entry.exemplars : []).some(
      (exemplar) => text.includes(exemplar),
    );
    return {
      path: testPath,
      engineReference,
      scoringAssertion,
      exemplarReference,
      scoring: engineReference || (exemplarReference && scoringAssertion),
      accessibility,
    };
  });
}

function axeEntries(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") return [];
  for (const key of ["patterns", "results", "records"]) {
    if (Array.isArray(value[key])) return value[key];
  }
  return [];
}

function axeWidthEvidence(record, width) {
  const widths = record.widths ?? record.viewports ?? record.runs;
  let result;
  if (Array.isArray(widths)) {
    result = widths.find((item) => Number(item?.width ?? item?.viewportWidth) === width);
  } else if (widths && typeof widths === "object") {
    result = widths[String(width)];
  }
  if (!result) return { found: false, violations: null };
  const violations = result.violations ?? result.violationCount;
  if (typeof violations === "number") return { found: true, violations };
  if (Array.isArray(violations)) return { found: true, violations: violations.length };
  return { found: true, violations: null };
}

function addViolation(violations, rule, id, detail) {
  violations.push({ rule, id: String(id), detail });
}

function installPackageSourceHook() {
  const packagesRoot = path.resolve(root, "packages");
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (!specifier.endsWith(".js") || !context.parentURL?.startsWith("file:")) {
        return nextResolve(specifier, context);
      }
      let parentPath;
      let sourcePath;
      try {
        parentPath = fileURLToPath(context.parentURL);
        sourcePath = fileURLToPath(new URL(specifier, context.parentURL));
      } catch {
        return nextResolve(specifier, context);
      }
      const relativeParent = path.relative(packagesRoot, parentPath);
      if (relativeParent.startsWith("..") || path.isAbsolute(relativeParent)) {
        return nextResolve(specifier, context);
      }
      const typescriptPath = sourcePath.replace(/\.js$/, ".ts");
      if (!fs.existsSync(sourcePath) && fs.existsSync(typescriptPath)) {
        return nextResolve(pathToFileURL(typescriptPath).href, context);
      }
      return nextResolve(specifier, context);
    },
  });
}

async function loadContentPack(rootPath) {
  const sourceDir = path.join(rootPath, "packages/content-pack/src");
  const registryPath = path.join(sourceDir, "pattern-coverage.ts");
  const contentIndexPath = path.join(sourceDir, "index.ts");
  const scenesIndexPath = path.join(sourceDir, "scenes/index.ts");
  if (![registryPath, contentIndexPath, scenesIndexPath].every((file) => fs.existsSync(file))) {
    throw new Error("content-pack source requires pattern-coverage.ts, index.ts, and scenes/index.ts");
  }
  installPackageSourceHook();
  const [registry, content, scenes] = await Promise.all([
    import(pathToFileURL(registryPath).href),
    import(pathToFileURL(contentIndexPath).href),
    import(pathToFileURL(scenesIndexPath).href),
  ]);
  return { registry, arrays: allExportedArrays(content, scenes) };
}

function inspectAxeFile(axePath, patterns, violations, notes) {
  if (!fs.existsSync(axePath)) {
    notes.push(`R6 axe certification skipped: ${path.relative(root, axePath)} is absent`);
    return null;
  }
  let records;
  try {
    records = axeEntries(JSON.parse(fs.readFileSync(axePath, "utf8")));
  } catch (error) {
    addViolation(violations, "R6", "axe-results", `invalid axe-results.json: ${String(error)}`);
    return [];
  }
  const evidence = [];
  for (const pattern of patterns) {
    if (pattern.status === "planned") continue;
    const record = records.find(
      (item) => item?.patternId === pattern.id || item?.id === pattern.id,
    );
    if (!record) {
      addViolation(violations, "R6", pattern.id, "axe-results.json has no certification record");
      evidence.push({ patternId: pattern.id, present: false });
      continue;
    }
    const widths = [375, 1440].map((width) => ({
      width,
      ...axeWidthEvidence(record, width),
    }));
    for (const result of widths) {
      if (!result.found || result.violations !== 0) {
        addViolation(
          violations,
          "R6",
          pattern.id,
          `axe certification at ${result.width}px must report zero violations`,
        );
      }
    }
    evidence.push({ patternId: pattern.id, present: true, widths });
  }
  return evidence;
}

async function runGate() {
  const violations = [];
  const notes = [];
  const csvPath = path.join(root, "docs/subject-screens/coverage-matrix.csv");
  const exceptionPath = path.join(root, "docs/subject-screens/P9/coverage-exceptions.json");
  const exceptionMatrixPath = path.join(root, "docs/mobile-parity-design/03-exception-matrix.md");
  const axePath = path.join(root, "docs/subject-screens/P9/a11y/axe-results.json");
  const csvText = fs.readFileSync(csvPath, "utf8");
  const csv = parseCsv(csvText);
  const headers = csv[0] ?? [];
  const column = (name) => headers.indexOf(name);
  const requiredColumns = ["subject", "sub-domain", "band", "pattern ID"];
  for (const name of requiredColumns) {
    if (column(name) < 0) throw new Error(`coverage-matrix.csv is missing the ${name} column`);
  }
  let exceptionData;
  try {
    exceptionData = collectExceptions(JSON.parse(fs.readFileSync(exceptionPath, "utf8")));
  } catch (error) {
    exceptionData = { rows: [], patterns: [], errors: [`cannot read exception file: ${String(error)}`] };
  }
  for (const error of exceptionData.errors) addViolation(violations, "EXCEPTIONS", "coverage-exceptions", error);

  const markdownExceptions = fs.existsSync(exceptionMatrixPath)
    ? fs.readFileSync(exceptionMatrixPath, "utf8")
    : "";
  const { registry, arrays } = await loadContentPack(root);
  const sourcePatterns = registry.PATTERN_COVERAGE;
  if (!Array.isArray(sourcePatterns)) throw new Error("pattern-coverage.ts does not export PATTERN_COVERAGE");
  const patterns = sourcePatterns.map((entry) => ({ ...entry }));
  const patternById = new Map();
  for (const pattern of patterns) {
    if (patternById.has(pattern.id)) {
      addViolation(violations, "R1", pattern.id, "pattern registry contains a duplicate ID");
    }
    patternById.set(pattern.id, pattern);
    if (pattern.status === "planned" && !patternExceptionFor(exceptionData, pattern.id, "planned")) {
      addViolation(violations, "EXCEPTIONS", pattern.id, "planned pattern requires a dated pattern exception");
    }
  }

  const scenes = sceneEvidence(arrays);
  const fixtures = fixtureEvidence(arrays);
  const indexedTests = indexTestFiles(findTestFiles());
  const csvRows = csv.slice(1);
  const rowEvidence = [];
  for (const [index, values] of csvRows.entries()) {
    const row = {
      subject: values[column("subject")]?.trim() ?? "",
      subDomain: values[column("sub-domain")]?.trim() ?? "",
      band: values[column("band")]?.trim() ?? "",
      patternIds: (values[column("pattern ID")] ?? "")
        .split(";")
        .map((id) => id.trim())
        .filter(Boolean),
      csvLine: index + 2,
    };
    const exception = rowExceptionFor(exceptionData, row);
    const mappedBand = BAND_LABELS.get(row.band);
    const evidence = { ...row, mappedBand: mappedBand ?? null, exception: exception ?? null, valid: true };
    if (!mappedBand) {
      addViolation(violations, "R1", `row-${row.csvLine}`, `unknown CSV band label "${row.band}"`);
      evidence.valid = false;
    } else if (!row.patternIds.length && !exception) {
      addViolation(
        violations,
        "R1",
        `row-${row.csvLine}`,
        `row ${row.subject} / ${row.subDomain} / ${row.band} has no pattern ID`,
      );
      evidence.valid = false;
    } else if (!exception) {
      for (const id of row.patternIds) {
        const pattern = patternById.get(id);
        if (!pattern) {
          addViolation(violations, "R1", `row-${row.csvLine}`, `pattern ${id} is not registered`);
          evidence.valid = false;
        } else if (pattern.status === "planned") {
          addViolation(violations, "R1", `row-${row.csvLine}`, `pattern ${id} is planned`);
          evidence.valid = false;
        } else if (!Array.isArray(pattern.bands) || !pattern.bands.includes(mappedBand)) {
          addViolation(
            violations,
            "R1",
            `row-${row.csvLine}`,
            `pattern ${id} does not include band ${mappedBand}`,
          );
          evidence.valid = false;
        }
      }
    }
    rowEvidence.push(evidence);
  }

  const patternEvidence = [];
  for (const pattern of patterns) {
    const plannedException = patternExceptionFor(exceptionData, pattern.id, "planned");
    const entryEvidence = {
      id: pattern.id,
      status: pattern.status,
      bands: pattern.bands ?? [],
      bandBlind: pattern.status === "domain-task",
      R2: { paths: pattern.native ?? [], missing: [] },
      R3: { paths: pattern.web ?? [], missing: [] },
      R4: pattern.status === "domain-task"
        ? { bandBlind: true, schema: pattern.schema ?? pattern.name ?? null, fixtures: [] }
        : { bands: [] },
      R5: { tests: [], matched: false },
      R6: { tests: [], matched: false },
      plannedException: plannedException ?? null,
    };
    if (pattern.status !== "planned") {
      for (const [rule, platform] of [
        ["R2", "native"],
        ["R3", "web"],
      ]) {
        const rawPaths = pattern[platform];
        const paths = Array.isArray(rawPaths) ? rawPaths : [];
        const missing = paths.filter((relativePath) => !pathExists(relativePath));
        entryEvidence[rule] = { paths, missing };
        const markdownMatch = markdownExceptionLines(markdownExceptions, pattern.id);
        const exception = patternExceptionFor(exceptionData, pattern.id, rule);
        const markdownExempt = (rule === "R2" || rule === "R3") && markdownMatch.length > 0;
        if (!exception && !markdownExempt) {
          if (!paths.length) {
            addViolation(violations, rule, pattern.id, `${platform} paths must be a non-empty list`);
          }
          for (const missingPath of missing) {
            addViolation(violations, rule, pattern.id, `missing ${platform} path ${missingPath}`);
          }
        }
        entryEvidence[rule].exception = exception ?? (markdownExempt ? markdownMatch : null);
      }

      if (pattern.status === "domain-task") {
        const schema = pattern.schema ?? (/^[A-Z0-9-]+@v\d+$/.test(pattern.name ?? "") ? pattern.name : null);
        const matches = schema ? fixtures.filter((fixture) => fixture.schema === schema) : [];
        entryEvidence.R4 = {
          bandBlind: true,
          schema,
          fixtures: matches,
        };
        if (!matches.length && !patternExceptionFor(exceptionData, pattern.id, "R4")) {
          addViolation(
            violations,
            "R4",
            pattern.id,
            schema ? `no content-pack domain fixture has schema ${schema}` : "domain-task pattern is missing its schema",
          );
        }
      } else {
        for (const band of pattern.bands ?? []) {
          const matches = scenes
            .filter(
              (scene) =>
                Array.isArray(pattern.exemplars) &&
                pattern.exemplars.includes(scene.skill) &&
                sceneBands(scene).includes(band),
            )
            .map((scene) => ({ sceneId: scene.sceneId, skill: scene.skill, band: scene.band }));
          const exception = patternExceptionFor(exceptionData, pattern.id, "R4", band);
          entryEvidence.R4.bands.push({ band, scenes: matches, exception: exception ?? null });
          if (!matches.length && !exception) {
            addViolation(
              violations,
              "R4",
              pattern.id,
              `no content-pack scene matches exemplar skill and band ${band}`,
            );
          }
        }
      }

      const tests = testEvidence(pattern, indexedTests);
      entryEvidence.R5.tests = tests;
      entryEvidence.R5.matched = tests.some((test) => test.scoring);
      if (!entryEvidence.R5.matched && !patternExceptionFor(exceptionData, pattern.id, "R5")) {
        addViolation(violations, "R5", pattern.id, "no existing registered test exercises deterministic scoring");
      }
      entryEvidence.R6.tests = tests;
      entryEvidence.R6.matched = tests.some((test) => test.accessibility);
      if (!entryEvidence.R6.matched && !patternExceptionFor(exceptionData, pattern.id, "R6")) {
        addViolation(violations, "R6", pattern.id, "no existing registered test asserts accessibility semantics");
      }
    }
    patternEvidence.push(entryEvidence);
  }
  const axeEvidence = inspectAxeFile(
    axePath,
    patterns,
    violations,
    notes,
  );
  const counts = Object.fromEntries(RULES.map((rule) => [rule, violations.filter((item) => item.rule === rule).length]));
  return {
    ok: violations.length === 0,
    asOf: TODAY,
    root,
    patternCount: patterns.length,
    csvRowCount: csvRows.length,
    sceneCount: scenes.length,
    domainFixtureCount: fixtures.length,
    bandLabels: [...new Set(csvRows.map((values) => values[column("band")]?.trim() ?? ""))],
    summary: { ...counts, total: violations.length },
    violations,
    rows: rowEvidence,
    patterns: patternEvidence,
    exceptions: exceptionData,
    axe: { checked: axeEvidence !== null, evidence: axeEvidence },
    notes,
    regexes: {
      R5_ENGINE_ENTRY_POINT: String(ENGINE_ENTRY_POINT_RE),
      R5_CORRECT_INCORRECT_ASSERTION: String(SCORING_ASSERTION_RE),
      R6_ACCESSIBILITY_ASSERTION: String(ACCESSIBILITY_ASSERTION_RE),
    },
  };
}

let report;
try {
  report = await runGate();
} catch (error) {
  const violations = [{ rule: "R0", id: "source-or-input", detail: String(error) }];
  report = {
    ok: false,
    asOf: TODAY,
    root,
    patternCount: 0,
    csvRowCount: 0,
    summary: { R0: 1, ...Object.fromEntries(RULES.map((rule) => [rule, 0])), total: 1 },
    violations,
    patterns: [],
    regexes: {
      R5_ENGINE_ENTRY_POINT: String(ENGINE_ENTRY_POINT_RE),
      R5_CORRECT_INCORRECT_ASSERTION: String(SCORING_ASSERTION_RE),
      R6_ACCESSIBILITY_ASSERTION: String(ACCESSIBILITY_ASSERTION_RE),
    },
  };
}

if (jsonOutput) {
  console.log(JSON.stringify(report, null, 2));
} else {
  for (const violation of report.violations) {
    console.log(`FAIL ${violation.rule} ${violation.id}: ${violation.detail}`);
  }
  for (const note of report.notes ?? []) console.log(`NOTE ${note}`);
  const summary = Object.entries(report.summary)
    .map(([rule, count]) => `${rule}=${count}`)
    .join(" ");
  console.log(
    `Subject-screen coverage: ${report.patternCount} patterns; ${report.csvRowCount} CSV rows; ${summary}`,
  );
}
if (!report.ok) process.exitCode = 1;
