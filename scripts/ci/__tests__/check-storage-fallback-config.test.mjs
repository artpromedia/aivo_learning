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
  const enforced = report.filter((r) => r.enforced);
  const files = [...new Set(enforced.map((r) => r.file))].sort();
  assert.deepEqual(files, [
    "services/family-svc/src/lib/curriculum-storage.ts",
    "services/family-svc/src/lib/syllabus-storage.ts",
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
  assert.equal(findings.length, 8, JSON.stringify(findings, null, 2)); // 4 helpers × 2 environments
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
    layersFor: () => layers('env:\n  SYLLABUS_S3_BUCKET: "b-1"\n'),
  });
  assert.deepEqual(findings, []);
  const iepRows = report.filter((r) => r.bucketVar === "IEP_DOCS_S3_BUCKET");
  assert.equal(iepRows.length, 2);
  assert.ok(iepRows.every((r) => r.enforced === false && r.configured === false));
});
