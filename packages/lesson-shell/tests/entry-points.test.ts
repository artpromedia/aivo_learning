/**
 * BK-F1: `./client` must never reach the lesson template registry, the
 * selector, the answer key or (through any of them) the content-pack root
 * and its seeded packs; `./server` must keep the whole root API; and
 * package.json must declare the entries, the guard's condition order and
 * the audited `sideEffects` list.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import * as root from "../src/index.js";
import * as client from "../src/client.js";
import * as server from "../src/server.js";

const pkgRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(pkgRoot, "src");
const packagesDir = resolve(pkgRoot, "..");
const repoRoot = resolve(packagesDir, "..");
const pkg = JSON.parse(readFileSync(join(pkgRoot, "package.json"), "utf8"));

/** Value (non type-only) import and re-export specifiers of one module. */
function valueSpecifiers(file: string): string[] {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const out: string[] = [];
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
      const clause = st.importClause;
      const typeOnly =
        clause?.isTypeOnly ||
        (clause && !clause.name && clause.namedBindings && ts.isNamedImports(clause.namedBindings) &&
          clause.namedBindings.elements.length > 0 && clause.namedBindings.elements.every((e) => e.isTypeOnly));
      if (!typeOnly) out.push(st.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
      const typeOnly =
        st.isTypeOnly ||
        (st.exportClause && ts.isNamedExports(st.exportClause) && st.exportClause.elements.length > 0 &&
          st.exportClause.elements.every((e) => e.isTypeOnly));
      if (!typeOnly) out.push(st.moduleSpecifier.text);
    }
  }
  return out;
}

/** Source file a workspace specifier of the three BK-F1 packages loads. */
function workspaceSource(spec: string): string | null {
  const m = spec.match(/^@aivo\/(skill-graphs|content-pack|lesson-shell)(\/.*)?$/);
  if (!m) return null;
  const dir = join(packagesDir, m[1]);
  const exp = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).exports?.[m[2] ? `.${m[2]}` : "."];
  const target: string | undefined = typeof exp === "string" ? exp : exp?.import;
  if (!target) throw new Error(`${spec} is not exported`);
  return join(dir, target.replace(/^\.\/dist\//, "src/").replace(/\.js$/, ".ts"));
}

/** Every workspace source module `entry` loads at runtime, plus its external specifiers. */
function moduleGraph(entry: string): { files: string[]; external: string[] } {
  const files = new Set<string>();
  const external = new Set<string>();
  const stack = [entry];
  while (stack.length > 0) {
    const file = stack.pop()!;
    if (files.has(file)) continue;
    files.add(file);
    for (const spec of valueSpecifiers(file)) {
      if (!spec.startsWith(".")) {
        const ws = workspaceSource(spec);
        external.add(spec);
        if (ws) stack.push(ws);
        continue;
      }
      const base = resolve(dirname(file), spec).replace(/\.js$/, "");
      const target = [`${base}.ts`, join(base, "index.ts")].find((p) => existsSync(p));
      if (!target) throw new Error(`${relative(packagesDir, file)}: cannot resolve ${spec}`);
      stack.push(target);
    }
  }
  return { files: [...files].map((f) => relative(packagesDir, f)).sort(), external: [...external].sort() };
}

const SERVER_ONLY_MODULE = [
  /^lesson-shell\/src\/(index|server|server-only|answer-key|select)\.ts$/,
  /^lesson-shell\/src\/templates\//,
  /^lesson-shell\/src\/scored-lessons\//,
  /^content-pack\/src\/(index|server|server-only|authoring|gallery|validate|validate-floor|digest|locale-certification)\.ts$/,
  /^content-pack\/src\/(seeds|scenes|lessons)\//,
  /^content-pack\/src\/(pattern-coverage|pattern-gallery-fixtures|nova-exemplars|whole-learner-exemplars|whole-learner-coverage)\.ts$/,
  /^skill-graphs\//,
];
const isServerOnly = (file: string) => SERVER_ONLY_MODULE.some((re) => re.test(file));

describe("@aivo/lesson-shell/client", () => {
  it("never loads the template registry, the selector, the answer key, a seed or a package root", () => {
    const { files, external } = moduleGraph(join(srcDir, "client.ts"));
    expect(files.filter(isServerOnly)).toEqual([]);
    expect(external.filter((s) => /^@aivo\/(skill-graphs|content-pack|lesson-shell)(\/server)?$/.test(s))).toEqual([]);
  });

  it("exports only root names, bound to the same values, and nothing that selects, keys or stores lessons", () => {
    for (const [name, value] of Object.entries(client)) {
      expect(root, name).toHaveProperty(name);
      expect((root as Record<string, unknown>)[name], name).toBe(value);
    }
    for (const name of [
      "getTemplatesForTutor", "getAllTemplates", "getTemplateById", "HOMEWORK_TEMPLATE",
      "EXPLANATION_EXTENSIONS", "explanationExtensionFor",
      "selectLesson", "templateBindsSkill", "boundSkillIdFor", "allowedGradeRange", "SELECTOR_MODEL",
      "correctAnswerFor", "correctSceneResponse", "revealFor", "projectLessonForClient", "projectStepsForClient", "learnerProjectors",
    ]) {
      expect(client, name).not.toHaveProperty(name);
    }
    // Every root name is on the client or is one of the server-only names.
    const serverOnly = Object.keys(root).filter((name) => !(name in client)).sort();
    // teaching-program/v1: the compiler, its cache, the program registry and
    // the authored programs (item keys) are server-only like the templates.
    // scored-lesson/v1: the definitions (keys, replies to wrong answers,
    // reserve forms), the gate, the registry and the reviewer copy likewise.
    // constructed-response/v1: the definitions (accepted values), the scorer,
    // the registry and the two fixtures likewise, and the subject definitions
    // (C22 debugging test table, C23 revised plan). The form, its response and
    // their mapping onto learner-work/v1 are on the client. C8/C24: the
    // serving gate (course enrollment, evidence-form rendering) is
    // server-only too.
    // D11-R6 renderer coverage inspects planner and template registries, so it
    // remains server-only.
    expect(serverOnly).toEqual([
      "ACTIVITY_TEMPLATE_COVERAGE",
      "BAND_ACTIVITY_COVERAGE",
      "CLUB_YEARBOOK",
      "CODES_HAS_REPEAT",
      "COMPASS_REPLAN_SCHEDULE",
      "COMPASS_REPLAN_SCHEDULE_DELAYED",
      "COMPASS_REPLAN_SCHEDULE_RECHECK",
      "COMPASS_REPLAN_SCHEDULE_TRANSFER",
      "CONSTRUCTED_RESPONSE_DEFINITIONS",
      "CONSTRUCTED_RESPONSE_DEFINITIONS_BY_OBJECTIVE",
      "CONSTRUCTED_RESPONSE_FIXTURES",
      "CONSTRUCTED_RESPONSE_SCORER_VERSION",
      "DEBUG_TEST_TABLE_DEFINITIONS",
      "DEBUG_TEST_TABLE_LANGUAGE_NOTE",
      "DEBUG_TEST_TABLE_MIN_ROWS",
      "DEBUG_TEST_TABLE_OBSERVED_BASIS",
      "DEBUG_TEST_TABLE_PROGRAMS",
      "DEBUG_TEST_TABLE_ROWS",
      "EXPLANATION_EXTENSIONS",
      "FIXTURE_COOLING_MODEL",
      "FIXTURE_COOLING_MODEL_FORM",
      "FIXTURE_EVIDENCE_EXPLAIN",
      "FIXTURE_EVIDENCE_STIMULUS",
      "FOOD_DRIVE_VIDEO",
      "FRESH_FORM_ROLES",
      "GAME_STEP_SET_KINDS",
      "GARDEN_BOARD",
      "HEIGHTS_IN_ORDER",
      "HOMEWORK_PROGRAM_VERSION",
      "HOMEWORK_PROGRAM_VERSIONS",
      "HOMEWORK_TEMPLATE",
      "INDEPENDENT_FORM_ROLES",
      "LEARNER_WORK_MODE_COVERAGE",
      "LEVELS_FIRST_DROP",
      "LOANS_ANY_OVERDUE",
      "MATH_TOPIC_KINDS",
      "MATH_TOPIC_MAP",
      "NOVA_CANONICAL_SKILLS",
      "NOVA_PROPOSED_TOPICS",
      "NOVA_TOPIC_FAMILY_DEFINITIONS",
      "NOVA_UNIT_FRACTIONS_PROGRAM",
      "NOVA_UNIT_FRACTIONS_REALIZATIONS",
      "PIXEL_DEBUG_TEST_TABLE",
      "PIXEL_DEBUG_TEST_TABLE_DELAYED",
      "PIXEL_DEBUG_TEST_TABLE_RECHECK",
      "PIXEL_DEBUG_TEST_TABLE_TRANSFER",
      "REALIZATION_REASONS",
      "RENDERER_COVERAGE",
      "REPLAN_DEFINITIONS",
      "REPLAN_PROJECTS",
      "REPLAN_SCHEDULE_ROW_LABEL",
      "RIVER_BRIEFING",
      "SAFE_FALLBACKS",
      "SCENE_PRIMITIVE_COVERAGE",
      "SCIENCE_ACTIVITY_COVERAGE",
      "SCORED_FORM_ROLES",
      "SCORED_LESSON_DEFINITIONS",
      "SCORED_LESSON_SCHEMA",
      "SELECTOR_MODEL",
      "SERVED_CONTENT_PIN_VERSION",
      "STEP_KIND_COVERAGE",
      "STORY_STEP_SET_KINDS",
      "STUDIO_ACTION_COVERAGE",
      "STUDIO_COPY_VARIANTS",
      "STUDIO_PRACTICE_MANIFEST",
      "STUDIO_PRACTICE_VERSION",
      "TEACHING_DOMAIN_MODULES",
      "TEACHING_DOMAIN_REGISTRY",
      "TEACHING_TUTORS",
      "TeachingCompileError",
      "allowedGradeRange",
      "applyCrossDomainPlan",
      "boundSkillIdFor",
      "buildDeterministicGameTemplate",
      "buildDeterministicStoryTemplate",
      "choicePinReason",
      "choiceShuffleSeedFor",
      "chooseRealization",
      "classifyHomeworkTask",
      "clearTeachingCompileCache",
      "compileHomeworkProgramTemplate",
      "compileStudioPracticeSet",
      "compileStudioPracticeTemplate",
      "compileTeachingLesson",
      "compileTeachingLessonCached",
      "constructedResponseDefinitionsForObjective",
      "constructedResponseProblems",
      "constructedResponseRegistry",
      "containsToken",
      "contentDigest",
      "correctAnswerFor",
      "correctSceneResponse",
      "createConstructedResponseRegistry",
      "criterionFieldIds",
      "debugTestTableDefinition",
      "disclosesForm",
      "explanationExtensionFor",
      "gateScoredLessons",
      "gateStoryOrGameLesson",
      "getAllStudioPracticeTemplates",
      "getAllTemplates",
      "getNovaFamilyReadiness",
      "getRefusedScoredLessons",
      "getScoredLessonByKey",
      "getScoredLessonByTemplateId",
      "getScoredLessonTemplateById",
      "getScoredLessonTemplates",
      "getScoredLessons",
      "getStudioPracticeTemplateById",
      "getStudioPracticeTemplates",
      "getTeachingDomain",
      "getTeachingDomainModelSchemas",
      "getTeachingProgram",
      "getTemplateById",
      "getTemplatesForTutor",
      "hasKeyedChoiceSet",
      "homeworkProgramShapeOf",
      "homeworkProgramVersionOf",
      "isTeachingTutor",
      "keyPositionProblems",
      "lateScoredAnswers",
      "learnerProjectors",
      "learnerSceneSkill",
      "listedLetters",
      "neutralRealization",
      "normalizeCode",
      "normalizeExpression",
      "normalizeMathSkillId",
      "normalizeUnit",
      "pinnedStudioSegmentId",
      "projectEvidenceForm",
      "projectLessonForClient",
      "projectStepForClient",
      "projectStepsForClient",
      "proposedTopicTeachingSpec",
      "qualifiedInterestSlugs",
      "readEvidenceForm",
      "readListCell",
      "readNumberEntry",
      "readResultCell",
      "readTaskCell",
      "realizationCacheKey",
      "realizeTeachingTemplate",
      "registerForGrade",
      "registerTeachingProgram",
      "rendererCoverageProblems",
      "replanDefinition",
      "replanStimulus",
      "resolveMathTopic",
      "resolveStudioReadingDemand",
      "revealFor",
      "scoreConstructedResponse",
      "scoredAnswersOfSteps",
      "scoredFormFor",
      "scoredLessonDelayedForms",
      "scoredLessonFreshChecks",
      "scoredLessonPracticeFor",
      "scoredLessonRendererNeeds",
      "scoredLessonRequiresCourse",
      "scoredLessonReviewCopy",
      "scoredLessonServingGate",
      "seededPermutation",
      "selectLesson",
      "selectStudioPracticeForEmptyGrade",
      "servableScoredLessonTemplates",
      "servedContentPin",
      "shuffleInsertedSteps",
      "shuffleLessonChoices",
      "stepCopyPaths",
      "studioCopyVariantFor",
      "studioCopyVariantRef",
      "studioPracticeFrameCopy",
      "studioPracticeGuaranteeProblems",
      "studioPracticeLessonsCopy",
      "studioPracticePinnedLessonsCopy",
      "studioPracticeTemplateId",
      "studioPracticeTemplatesForGrade",
      "teachingAnswerTokens",
      "teachingMaterialOf",
      "teachingSegmentTextOf",
      "teachingShowsAnswer",
      "teachingWireForClient",
      "teachingWireForLesson",
      "templateBindsSkill",
      "topicTeachingSpec",
      "validateScoredLesson",
      "verifyServedContentPin",
      "withStoredTeachingSegmentText",
      "withholdStudioAboveReadingDemand",
      "withoutInvalidTeaching",
    ]);
  });
});

describe("@aivo/lesson-shell/server", () => {
  it("exports every root name, bound to the same value", () => {
    expect(Object.keys(server).sort()).toEqual(Object.keys(root).sort());
    for (const name of Object.keys(root)) {
      expect((server as Record<string, unknown>)[name], name).toBe((root as Record<string, unknown>)[name]);
    }
  });
});

describe("package.json", () => {
  it("declares the root, ./client and the guarded ./server", () => {
    expect(pkg.main).toBe("dist/index.js");
    expect(pkg.types).toBe("dist/index.d.ts");
    expect(pkg.exports["."]).toEqual({ types: "./dist/index.d.ts", import: "./dist/index.js", default: "./dist/index.js" });
    expect(pkg.exports["./client"]).toEqual({ types: "./dist/client.d.ts", import: "./dist/client.js", default: "./dist/client.js" });
    // Order matters: the first matching condition wins. `react-server` must
    // precede `browser`, and `browser` must precede `import`/`default`.
    expect(Object.entries(pkg.exports["./server"])).toEqual([
      ["types", "./dist/server.d.ts"],
      ["react-server", "./dist/server.js"],
      ["browser", "./dist/server-only.js"],
      ["import", "./dist/server.js"],
      ["default", "./dist/server.js"],
    ]);
    expect(readFileSync(join(srcDir, "server-only.ts"), "utf8")).toMatch(/^import "server-only";$/m);
    expect(readFileSync(join(srcDir, "server.ts"), "utf8")).not.toMatch(/^import "server-only"/m);
  });

  // Audited (docs/perf/bk-f1-client-bundles-design.md): templates throw at
  // load when a seed scene is missing; answer-key loads the content-pack
  // root and with it the seeded-pack floor gate; index and server re-export
  // answer-key; server-only is the web guard.
  const SIDE_EFFECT_FILES = ["index", "server", "server-only", "answer-key"];

  it("lists exactly the audited side-effect modules, in dist and src form", () => {
    expect(pkg.sideEffects).toEqual([
      ...SIDE_EFFECT_FILES.flatMap((m) => [`./dist/${m}.js`, `./src/${m}.ts`]),
      "./dist/templates/*.js",
      "./src/templates/*.ts",
    ]);
    for (const m of SIDE_EFFECT_FILES) expect(existsSync(join(srcDir, `${m}.ts`)), m).toBe(true);
    expect(readdirSync(join(srcDir, "templates")).filter((f) => f.endsWith(".ts")).length).toBeGreaterThan(0);
  });

  it("every module declared side-effect-free runs no top-level statement beyond declarations", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".ts") && !e.name.endsWith(".test.ts") ? [join(dir, e.name)] : [],
      );
    const listed = (file: string) =>
      SIDE_EFFECT_FILES.some((m) => file === join(srcDir, `${m}.ts`)) || file.startsWith(join(srcDir, "templates") + "/");
    const offenders: string[] = [];
    for (const file of walk(srcDir)) {
      if (listed(file)) continue;
      const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
      for (const st of sf.statements) {
        const declarative =
          (ts.isImportDeclaration(st) && st.importClause !== undefined) || ts.isExportDeclaration(st) ||
          ts.isVariableStatement(st) || ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) ||
          ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st) || ts.isEnumDeclaration(st) ||
          ts.isModuleDeclaration(st);
        if (!declarative) offenders.push(`${relative(pkgRoot, file)}: ${st.getText().slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("application package imports", () => {
  it("does not import lesson-shell package source from production app files", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? walk(join(dir, entry.name)) : /\.(?:ts|tsx)$/.test(entry.name) ? [join(dir, entry.name)] : [],
      );
    const specifiers = (file: string): string[] => {
      const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
      const out: string[] = [];
      const visit = (node: ts.Node) => {
        if (
          (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
          node.moduleSpecifier &&
          ts.isStringLiteral(node.moduleSpecifier)
        ) {
          out.push(node.moduleSpecifier.text);
        } else if (
          ts.isCallExpression(node) &&
          node.arguments.length > 0 &&
          ts.isStringLiteral(node.arguments[0]) &&
          ((ts.isIdentifier(node.expression) && node.expression.text === "require") ||
            node.expression.kind === ts.SyntaxKind.ImportKeyword)
        ) {
          out.push(node.arguments[0].text);
        } else if (
          ts.isImportEqualsDeclaration(node) &&
          ts.isExternalModuleReference(node.moduleReference) &&
          node.moduleReference.expression &&
          ts.isStringLiteral(node.moduleReference.expression)
        ) {
          out.push(node.moduleReference.expression.text);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
      return out;
    };
    const appRoots = [join(repoRoot, "apps/web/src"), join(repoRoot, "apps/mobile/src")];
    const offenders = appRoots.flatMap((root) =>
      walk(root)
        .filter((file) => !relative(root, file).split(sep).includes("__tests__") && !/\.(?:test|spec)\.tsx?$/.test(file))
        .filter((file) => specifiers(file).some((specifier) => /packages[\/\\]+lesson-shell[\/\\]+src(?:[\/\\]|$)/.test(specifier)))
        .map((file) => relative(repoRoot, file)),
    );
    expect(offenders).toEqual([]);
  });
});
