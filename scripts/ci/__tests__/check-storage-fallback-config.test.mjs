// A storage helper that falls back to a directory under the application must
// have durable storage in the deployed values.
//
// family-svc / identity-svc fall back to process.cwd()/../../data/syllabi
// (/data/syllabi from WORKDIR /app) on a read-only root filesystem when
// SYLLABUS_S3_BUCKET is unset; neither environment set it, and every teacher
// curriculum upload answered HTTP 500 (Mobile E2E run 43668927185).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ENFORCED_BUCKET_VARS,
  checkStorageFallbackConfig,
  findStorageHelpers,
  helperStatus,
  parseTopLevelVolumeMounts,
  resolveLayers,
  scanServiceHelpers,
} from "../check-storage-fallback-config.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CHART_VALUES = readFileSync(path.join(ROOT, "infra/helm/aivo-service/values.yaml"), "utf8");

const SYLLABUS_HELPER = {
  service: "family-svc",
  file: "services/family-svc/src/lib/curriculum-storage.ts",
  dirVar: "SYLLABUS_STORAGE_DIR",
  fallback: "../../data/syllabi",
  bucketVar: "SYLLABUS_S3_BUCKET",
};

const layers = (envText, serviceText) => [
  { file: "values.yaml", text: CHART_VALUES },
  { file: "values-staging.yaml", text: envText },
  ...(serviceText === undefined ? [] : [{ file: "values-staging-family-svc.yaml", text: serviceText }]),
];

test("the committed staging and production values give every SYLLABUS helper durable storage", () => {
  const { findings, report } = checkStorageFallbackConfig();
  assert.deepEqual(findings, [], JSON.stringify(findings, null, 2));
  const enforced = report.filter((r) => r.enforced && r.bucketVar === "SYLLABUS_S3_BUCKET");
  const files = [...new Set(enforced.map((r) => r.file))].sort();
  assert.deepEqual(files, [
    "services/family-svc/src/lib/curriculum-storage.ts",
    // family-svc's syllabus-storage.ts left with the deprecated teacher syllabus upload (bb83228d).
    "services/identity-svc/src/lib/curriculum-sync-storage.ts",
    "services/identity-svc/src/routes/district-curriculum-library.ts",
  ]);
  for (const r of enforced) {
    assert.equal(r.configured, true, `${r.service} ${r.environment}: ${r.via}`);
    assert.match(r.via, new RegExp(`^SYLLABUS_S3_BUCKET=aivo-${r.environment === "production" ? "prod" : "staging"}-curriculum-documents$`));
  }
});

test("the values as they stood at 0005a08a7 (no SYLLABUS_* anywhere) fail for both services in both environments", () => {
  const stripped = (env) =>
    readFileSync(path.join(ROOT, `infra/helm/aivo-service/values-${env}.yaml`), "utf8")
      .split("\n")
      .filter((l) => !/^\s+SYLLABUS_/.test(l))
      .join("\n");
  const { findings } = checkStorageFallbackConfig({
    layersFor: (environment, service) => {
      const svcFile = path.join(ROOT, `infra/helm/aivo-service/values-${environment}-${service}.yaml`);
      let svcText;
      try {
        svcText = readFileSync(svcFile, "utf8");
      } catch {
        svcText = undefined;
      }
      return [
        { file: "values.yaml", text: CHART_VALUES },
        { file: `values-${environment}.yaml`, text: stripped(environment) },
        ...(svcText === undefined ? [] : [{ file: `values-${environment}-${service}.yaml`, text: svcText }]),
      ];
    },
  });
  assert.equal(findings.length, 6, JSON.stringify(findings, null, 2)); // 3 helpers × 2 environments
  assert.ok(findings.every((f) => f.rule === "STORAGE-FALLBACK-UNCONFIGURED"));
  assert.ok(findings.some((f) => /family-svc staging: neither SYLLABUS_S3_BUCKET nor SYLLABUS_STORAGE_DIR is set/.test(f.message)));
  assert.ok(findings.some((f) => /identity-svc production:/.test(f.message)));
});

test("findStorageHelpers recognises the || and ?? fallbacks and pairs them with the file's bucket variable", () => {
  const src = [
    'const S3_BUCKET = process.env.SYLLABUS_S3_BUCKET || "";',
    'const LOCAL_DIR = process.env.SYLLABUS_STORAGE_DIR || path.resolve(process.cwd(), "../../data/syllabi");',
  ].join("\n");
  assert.deepEqual(findStorageHelpers(src), [
    { dirVar: "SYLLABUS_STORAGE_DIR", fallback: "../../data/syllabi", bucketVar: "SYLLABUS_S3_BUCKET" },
  ]);
  const iep = 'return process.env.IEP_DOCS_S3_BUCKET ? "s3" : "local";\nreturn process.env.IEP_DOCS_DATA_DIR ?? path.join(process.cwd(), ".data", "iep-documents");';
  assert.deepEqual(findStorageHelpers(iep), [
    { dirVar: "IEP_DOCS_DATA_DIR", fallback: ".data/iep-documents", bucketVar: "IEP_DOCS_S3_BUCKET" },
  ]);
  // A directory with no bucket alternative, or a bucket with no directory fallback, is not this shape.
  assert.deepEqual(findStorageHelpers('const D = process.env.JWT_KEY_DIR || path.resolve(process.cwd(), "..", ".local");'), []);
  assert.deepEqual(findStorageHelpers('const B = process.env.REPORTS_ARTIFACT_S3_BUCKET || "";'), []);
  // A tmpdir fallback is not under the application directory.
  assert.deepEqual(findStorageHelpers('process.env.X_S3_BUCKET; const d = process.env.X_DIR || path.join(os.tmpdir(), "x");'), []);
});

test("the on-disk scan sees every SYLLABUS helper (scanner rot fails, never passes)", () => {
  const helpers = scanServiceHelpers();
  for (const v of ENFORCED_BUCKET_VARS) assert.ok(helpers.some((h) => h.bucketVar === v), v);
  const { findings } = checkStorageFallbackConfig({ helpers: helpers.filter((h) => h.bucketVar !== "SYLLABUS_S3_BUCKET") });
  assert.deepEqual(findings.map((f) => f.rule), ["STORAGE-HELPER-NOT-FOUND"]);
});

test("a directory variable counts only inside a mounted volume", () => {
  const mounts = parseTopLevelVolumeMounts(CHART_VALUES);
  assert.deepEqual(mounts, ["/tmp", "/home/nodejs/.cache"]);
  const status = (envText) => helperStatus(SYLLABUS_HELPER, resolveLayers(layers(envText)));
  assert.equal(status('env:\n  SYLLABUS_STORAGE_DIR: "/tmp/syllabi"\n').configured, true);
  assert.equal(status('env:\n  SYLLABUS_STORAGE_DIR: "/tmp"\n').configured, true);
  const ro = status('env:\n  SYLLABUS_STORAGE_DIR: "/data/syllabi"\n');
  assert.equal(ro.configured, false);
  assert.match(ro.via, /\/data\/syllabi is not inside a mounted volume/);
  assert.equal(status('env:\n  SYLLABUS_STORAGE_DIR: "/tmpfoo"\n').configured, false, "a prefix that is not a path segment is not inside /tmp");
  assert.equal(status('env:\n  SYLLABUS_STORAGE_DIR: "relative/dir"\n').configured, false);
});

test("an empty value counts as unset and the service file wins over the environment file", () => {
  const status = (envText, svcText) => helperStatus(SYLLABUS_HELPER, resolveLayers(layers(envText, svcText)));
  assert.equal(status('env:\n  SYLLABUS_S3_BUCKET: ""\n').configured, false, "the chart skips empty env values");
  assert.equal(status('env:\n  SYLLABUS_S3_BUCKET: "aivo-staging-curriculum-documents"\n', 'env:\n  SYLLABUS_S3_BUCKET: ""\n').configured, false);
  const fromSvc = status("env:\n  NODE_ENV: staging\n", 'env:\n  SYLLABUS_S3_BUCKET: "b-1"\n');
  assert.equal(fromSvc.configured, true);
  assert.equal(fromSvc.source, "values-staging-family-svc.yaml");
  // A per-service volumeMounts list replaces the chart's (Helm replaces lists).
  const replaced = resolveLayers(layers("env: {}\n", 'volumeMounts:\n  - name: data\n    mountPath: /var/aivo\n'));
  assert.deepEqual(replaced.mounts, ["/var/aivo"]);
});

test("helpers outside the enforced set are reported, never failed", () => {
  const iep = { service: "assessment-svc", file: "services/assessment-svc/src/lib/iep-document-storage.ts", dirVar: "IEP_DOCS_DATA_DIR", fallback: ".data/iep-documents", bucketVar: "IEP_DOCS_S3_BUCKET" };
  const { findings, report } = checkStorageFallbackConfig({
    helpers: [SYLLABUS_HELPER, iep],
    enforced: ["SYLLABUS_S3_BUCKET"],
    layersFor: () => layers('env:\n  SYLLABUS_S3_BUCKET: "b-1"\n'),
  });
  assert.deepEqual(findings, []);
  const iepRows = report.filter((r) => r.bucketVar === "IEP_DOCS_S3_BUCKET");
  assert.equal(iepRows.length, 2);
  assert.ok(iepRows.every((r) => r.enforced === false && r.configured === false));
});

// INK-03: learning-svc scratch pad turn-in and tutor-svc homework ink / K
// photos fall back to ".data/scratch-pad" (relative to WORKDIR /app) on the
// read-only root filesystem when SCRATCH_PAD_S3_BUCKET is unset.
test("the committed values give the learning-svc and tutor-svc scratch pad stores a bucket", () => {
  const { findings, report } = checkStorageFallbackConfig();
  assert.deepEqual(findings, [], JSON.stringify(findings, null, 2));
  const rows = report.filter((r) => r.bucketVar === "SCRATCH_PAD_S3_BUCKET");
  assert.deepEqual([...new Set(rows.map((r) => r.file))].sort(), [
    "services/learning-svc/src/lib/scratch-pad-storage.ts",
    "services/tutor-svc/src/lib/k-artifact-storage.ts",
  ]);
  assert.equal(rows.length, 4);
  for (const r of rows) {
    assert.equal(r.enforced, true);
    assert.equal(r.configured, true, `${r.service} ${r.environment}: ${r.via}`);
    assert.match(r.via, new RegExp(`^SCRATCH_PAD_S3_BUCKET=aivo-${r.environment === "production" ? "prod" : "staging"}-scratch-pad$`));
    assert.equal(r.source, `infra/helm/aivo-service/values-${r.environment}-${r.service}.yaml`);
  }
});

test("without SCRATCH_PAD_* in the service values both scratch pad stores fail in both environments", () => {
  const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");
  const { findings } = checkStorageFallbackConfig({
    layersFor: (environment, service) => {
      const svcRel = `infra/helm/aivo-service/values-${environment}-${service}.yaml`;
      let svcText;
      try {
        svcText = read(svcRel)
          .split("\n")
          .filter((l) => !/^\s+SCRATCH_PAD_/.test(l))
          .join("\n");
      } catch {
        svcText = undefined;
      }
      return [
        { file: "values.yaml", text: CHART_VALUES },
        { file: `values-${environment}.yaml`, text: read(`infra/helm/aivo-service/values-${environment}.yaml`) },
        ...(svcText === undefined ? [] : [{ file: svcRel, text: svcText }]),
      ];
    },
  });
  assert.equal(findings.length, 4, JSON.stringify(findings, null, 2)); // 2 helpers x 2 environments
  assert.ok(findings.every((f) => f.rule === "STORAGE-FALLBACK-UNCONFIGURED"));
  assert.ok(findings.some((f) => /learning-svc production: neither SCRATCH_PAD_S3_BUCKET nor SCRATCH_PAD_LOCAL_DIR is set/.test(f.message)));
  assert.ok(findings.some((f) => /tutor-svc staging:/.test(f.message)));
});

test("findStorageHelpers recognises a relative string fallback and an injected env object", () => {
  const learning = [
    'const S3_BUCKET = process.env.SCRATCH_PAD_S3_BUCKET || "";',
    'const LOCAL_DIR = process.env.SCRATCH_PAD_LOCAL_DIR || ".data/scratch-pad";',
  ].join("\n");
  assert.deepEqual(findStorageHelpers(learning), [
    { dirVar: "SCRATCH_PAD_LOCAL_DIR", fallback: ".data/scratch-pad", bucketVar: "SCRATCH_PAD_S3_BUCKET" },
  ]);
  const tutor = [
    'const bucket = () => env.SCRATCH_PAD_S3_BUCKET || "";',
    'const localDir = () => resolve(env.SCRATCH_PAD_LOCAL_DIR || ".data/scratch-pad");',
  ].join("\n");
  assert.deepEqual(findStorageHelpers(tutor), [
    { dirVar: "SCRATCH_PAD_LOCAL_DIR", fallback: ".data/scratch-pad", bucketVar: "SCRATCH_PAD_S3_BUCKET" },
  ]);
  // An absolute literal is not under the application directory.
  assert.deepEqual(findStorageHelpers('process.env.X_S3_BUCKET; const d = process.env.X_DIR || "/var/lib/x";'), []);
  // A name that only ends in "env" is not an env object.
  assert.deepEqual(findStorageHelpers('myenv.X_S3_BUCKET; const d = myenv.X_DIR || ".data/x";'), []);
});
