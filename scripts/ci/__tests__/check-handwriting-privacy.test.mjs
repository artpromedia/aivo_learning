// HW-L1-3: children's handwriting stays inside Aivo (LJ-D6,
// docs/privacy/handwriting.md). These tests pin the rules of
// check-handwriting-privacy.mjs and run it against the repository.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  READER_BOOT_FILE,
  READER_FILE,
  ROOT,
  blankStrings,
  checkHostedService,
  checkManifest,
  checkReader,
  checkTutorModelPath,
  findStrokeSinks,
  handwritingSourceFiles,
  isInClusterUrl,
  scanRepository,
  selfTest,
  stripComments,
} from "../check-handwriting-privacy.mjs";

const codes = (findings) => findings.map((f) => f.code);
const realReader = fs.readFileSync(path.join(ROOT, READER_FILE), "utf8");
const realBoot = fs.readFileSync(path.join(ROOT, READER_BOOT_FILE), "utf8");

test("the repository has no handwriting privacy findings", () => {
  assert.deepEqual(scanRepository(ROOT), []);
});

test("the built-in self-test passes", () => {
  assert.deepEqual(selfTest(), []);
});

test("the scan covers the server turn-in, the reader slot and both clients", () => {
  const files = handwritingSourceFiles(ROOT);
  for (const f of [
    "services/learning-svc/src/routes/scratch-pad.ts",
    "services/learning-svc/src/services/scratch-pad-recognizer.ts",
    READER_FILE,
    "packages/learner-ui/src/CanvasInk.tsx",
    "apps/mobile/src/components/ScratchPadCanvasNative.tsx",
    "apps/web/src/server/services/scratch-pad/service.ts",
    "services/tutor-svc/src/lib/homework-ink.ts",
    "services/tutor-svc/src/routes/homework-work.ts",
  ]) {
    assert.ok(files.includes(f), `${f} is scanned`);
  }
  assert.ok(!files.some((f) => /\.test\.|__tests__/.test(f)), "tests are not scanned");
  assert.ok(
    !files.some((f) => f.startsWith("services/learning-svc/src/lib/") && !f.includes("scratch-pad")),
    "only the scratch-pad files of learning-svc/lib are scanned",
  );
});

test("the real reader slot passes, and each guard removed from it is caught", () => {
  assert.deepEqual(checkReader(realReader, realBoot), []);
  for (const token of ["checkInClusterModelEndpoint(", 'redirect: "error"', "needsConfirmation: true", "usableForScoring: false"]) {
    const without = realReader.split(token).join("REMOVED");
    assert.ok(codes(checkReader(without, realBoot)).includes("reader-guard-missing"), `removing ${token} is caught`);
  }
  const bootWithout = realBoot.split("handwritingBootProblems()").join("[]");
  assert.deepEqual(codes(checkReader(realReader, bootWithout)), ["reader-guard-missing"]);
  assert.deepEqual(codes(checkReader(null, realBoot)), ["reader-guard-missing"]);
});

test("a widened reader request is caught, in either property form", () => {
  const add = (line) => realReader.replace(/(strokes: [^,\n]+,)/, `$1\n          ${line}`);
  for (const line of ["learnerId: input.learnerId,", "tenantId,", "prompt: input.prompt,", "hint: input.expectedAnswer,", "deviceModel: input.device,"]) {
    const widened = add(line);
    assert.notEqual(widened, realReader, "the fixture changed the request");
    assert.ok(codes(checkReader(widened, realBoot)).includes("reader-request-widened"), `${line} is caught`);
  }
});

test("a reader request the gate cannot find fails closed", () => {
  const hidden = realReader.split("body: JSON.stringify(").join("body: encode(");
  assert.deepEqual(codes(checkReader(hidden, realBoot)), ["reader-request-widened"]);
});

test("stroke data passed to a log, error report or analytics call is caught", () => {
  for (const code of [
    "request.log.info({ strokes: body.strokes }, 'autosave');",
    "logger.error({ err, payload_json: row.payload_json });",
    "console.debug(stroke.points);",
    "Sentry.addBreadcrumb({ data: { strokes } });",
    "track('scratch_submit', { strokes: page.strokes });",
    "analytics.capture('x', { strokesJson });",
    "console.warn(`page ${JSON.stringify(page.strokes)}`);",
  ]) {
    assert.deepEqual(codes(findStrokeSinks("f.ts", code)), ["stroke-data-in-sink"], code);
  }
});

test("counts, field names, message text and sanitised payloads are allowed", () => {
  for (const code of [
    "logger.info({ strokes: strokes.length, points: points.length });",
    "request.log.warn({ strokeCount: page.strokes.length }, 'too many strokes');",
    "console.log('saved strokes and points');",
    "track('scratch_submit', sanitizeAnalyticsPayload({ strokes: page.strokes }));",
    "logger.debug(describeSnapshot(snapshot));",
    "const strokes = page.strokes; logger.info({ pageId });",
  ]) {
    assert.deepEqual(findStrokeSinks("f.ts", code), [], code);
  }
});

test("sink findings carry the line of the call", () => {
  const [finding] = findStrokeSinks("f.ts", "const a = 1;\n\nconsole.log(\n  page.strokes,\n);");
  assert.equal(finding.line, 3);
});

test("string blanking keeps code and template expressions", () => {
  assert.equal(blankStrings("f('ab', x)"), "f('  ', x)");
  assert.match(blankStrings("`a ${page.strokes} b`"), /\$\{page\.strokes\}/);
  assert.doesNotMatch(blankStrings('"strokes"'), /strokes/);
});

test("in-cluster model URLs", () => {
  for (const ok of ["http://hw-reader:8080/read", "http://hw-reader.aivo.svc:8080", "https://hw-reader.aivo.svc.cluster.local/read"]) {
    assert.equal(isInClusterUrl(ok), true, ok);
  }
  for (const bad of [
    "https://api.example.com/read",
    "http://localhost:8080",
    "http://10.0.0.5:8080",
    "http://[::1]:8080",
    "http://user:pw@hw-reader:8080",
    "ftp://hw-reader/read",
    "hw-reader:8080",
    "http://hw-reader.svc.cluster.local.example.com",
  ]) {
    assert.equal(isInClusterUrl(bad), false, bad);
  }
});

test("manifests: reader off passes, an unsafe reader is caught", () => {
  assert.deepEqual(checkManifest("v.yaml", 'env:\n  AIVO_HANDWRITING_PROVIDER: "none"\n'), []);
  assert.deepEqual(checkManifest("v.yaml", "env:\n  OTHER: x\n"), []);
  assert.deepEqual(
    checkManifest(
      "v.yaml",
      'env:\n  AIVO_HANDWRITING_PROVIDER: "owned"\n  AIVO_HANDWRITING_MODEL_URL: "http://hw-reader.aivo.svc.cluster.local:8080/read"\n  AIVO_HANDWRITING_QUALIFICATION_ID: "hw-ink-eval-v2-0001"\n',
    ),
    [],
  );
  const unsafe = [
    'env:\n  AIVO_HANDWRITING_PROVIDER: "owned"\n',
    'env:\n  AIVO_HANDWRITING_PROVIDER: "owned"\n  AIVO_HANDWRITING_MODEL_URL: "http://hw-reader:8080"\n  AIVO_HANDWRITING_QUALIFICATION_ID: "<set-me>"\n',
    'env:\n  AIVO_HANDWRITING_PROVIDER: "hosted"\n',
    'env:\n  AIVO_HANDWRITING_PROVIDER: "none"\n  AIVO_HANDWRITING_MODEL_URL: "https://api.example.com/read"\n',
    "spec:\n  containers:\n    - env:\n        - name: AIVO_HANDWRITING_MODEL_URL\n          value: https://203.0.113.9/read\n",
  ];
  for (const text of unsafe) {
    assert.ok(codes(checkManifest("v.yaml", text)).includes("handwriting-config-unsafe"), text);
  }
});

test("ai-svc must not handle strokes", () => {
  assert.deepEqual(checkHostedService("a.py", "def read_image(img):\n    return img\n"), []);
  assert.deepEqual(codes(checkHostedService("a.py", "x = 1\nbody = {'strokes': strokes}\n")), ["hosted-path-touches-strokes"]);
  assert.equal(checkHostedService("a.py", "x = 1\nbody = {'strokes': strokes}\n")[0].line, 2);
});

test("tutor-svc: files that call ai-svc never read ink or handle strokes", () => {
  const caller = "services/tutor-svc/src/routes/homework.ts";
  const ai = 'import { callAi } from "../lib/aiSvc.js";\n';
  assert.deepEqual(checkTutorModelPath(caller, `${ai}// strokes never come here\n/* nor strokes */\n`), []);
  assert.deepEqual(codes(checkTutorModelPath(caller, `${ai}import { readInk } from "../lib/homework-ink.js";\n`)), ["hosted-path-imports-ink"]);
  assert.deepEqual(codes(checkTutorModelPath(caller, `${ai}import { scratchPadKArtifactStore } from "../lib/k-artifact-storage.js";\n`)), ["hosted-path-imports-ink"]);
  assert.deepEqual(codes(checkTutorModelPath(caller, `${ai}const rows = await db.select().from(homeworkWorkInks);\n`)), ["hosted-path-imports-ink"]);
  assert.deepEqual(codes(checkTutorModelPath(caller, "const u = env.AI_SVC_URL;\nsend(u, { strokes: ink.strokes });\n")), ["hosted-path-touches-strokes"]);
  assert.deepEqual(codes(checkTutorModelPath("services/tutor-svc/src/lib/rai-gateway.ts", "export const k = 'strokes';\n")), ["hosted-path-touches-strokes"]);
  // The composition root wires both stores; it is held to the strokes rule only.
  const root = "services/tutor-svc/src/index.ts";
  assert.deepEqual(checkTutorModelPath(root, `${ai}import { x } from "./lib/k-artifact-storage.js";\n`), []);
  assert.deepEqual(codes(checkTutorModelPath(root, `${ai}log(page.strokes);\n`)), ["hosted-path-touches-strokes"]);
  // An ink route that calls no model is not this rule's business.
  assert.deepEqual(checkTutorModelPath("services/tutor-svc/src/routes/homework-work.ts", 'import { saveInk } from "../lib/homework-ink.js";\nsaveInk({ strokes });\n'), []);
});

test("comment stripping keeps strings and line numbers", () => {
  const out = stripComments('const u = "http://x"; // strokes\n/* a\nb */ y;\n');
  assert.match(out, /"http:\/\/x"/);
  assert.doesNotMatch(out, /strokes/);
  assert.equal(out.split("\n").length, 'const u = "http://x"; // strokes\n/* a\nb */ y;\n'.split("\n").length);
});

test("a planted repository is scanned end to end", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hw-privacy-"));
  try {
    const put = (rel, text) => {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), text);
    };
    put(READER_FILE, realReader);
    put(READER_BOOT_FILE, realBoot);
    put("services/learning-svc/src/routes/scratch-pad.ts", "request.log.info({ strokes: body.strokes });\n");
    put("services/learning-svc/src/routes/scratch-pad.test.ts", "console.log(page.strokes);\n");
    put("services/learning-svc/src/lib/other.ts", "console.log(page.strokes);\n");
    put("infra/helm/aivo-service/values-production-math-recognizer-svc.yaml", 'env:\n  AIVO_HANDWRITING_PROVIDER: "owned"\n');
    put("services/ai-svc/src/vision.py", "strokes = request['strokes']\n");
    put("services/tutor-svc/src/routes/chat.ts", 'import { askAi } from "../lib/aiSvc.js";\nimport { readInk } from "../lib/homework-ink.js";\n');
    const found = scanRepository(dir);
    assert.deepEqual(
      found.map((f) => `${f.code} ${f.file}`).sort(),
      [
        "handwriting-config-unsafe infra/helm/aivo-service/values-production-math-recognizer-svc.yaml",
        "handwriting-config-unsafe infra/helm/aivo-service/values-production-math-recognizer-svc.yaml",
        "hosted-path-imports-ink services/tutor-svc/src/routes/chat.ts",
        "hosted-path-touches-strokes services/ai-svc/src/vision.py",
        "stroke-data-in-sink services/learning-svc/src/routes/scratch-pad.ts",
      ],
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
