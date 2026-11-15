// =============================================================================
// render-backup-dr-cronjob.test.mjs
// -----------------------------------------------------------------------------
// The deploy-side half of C08: the backup-restore-verify CronJob is never
// deployable as committed — its image pin and RECOVERY_IMAGE_DIGEST are bound
// from the release manifest, and absent / zero / mismatched pins are refused.
//
// Covered:
//   renderer  : the REAL template renders from a manifest pin; both pins and
//               the commit annotation carry the manifest values; no token
//               survives; absent / zero / malformed / mismatched repository /
//               wrong tag / template-repo mismatch / leftover token → refused;
//               CLI --out + --apply (kubectl shim) never applies a template
//   deploy    : scripts/deploy/deploy-from-manifest.sh --only ops-image with
//               shims: dry-run renders + prints; missing prerequisites HOLD
//               (no kubectl apply); with prerequisites the rendered object
//               (real digest) is applied to the component's fixed namespace;
//               an --only ops-image against a manifest without opsImages fails
//   seams     : ci/components.json backup-dr entry (kind, deploy, namespace,
//               template + dockerfile exist, prerequisites + runbooks),
//               schema enums, build-artifacts matrix includes ops-image,
//               deploy-production.yml wiring (verify-restore-drill job,
//               promotion-ready needs it, deploy-backend only includes
//               ops-image, fetch + verify with --require-restore-signature,
//               waiver input with mandatory reason), CronJob template
//               hardening (no envFrom, no STAGING_DB_*, receipts PVC, fsGroup,
//               derived scratch root), support objects, Dockerfile bakes the
//               script, all edited YAML parses
//
// Run: node --test scripts/deploy/__tests__/render-backup-dr-cronjob.test.mjs
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderBackupDrCronJob, DIGEST_TOKEN, COMMIT_TOKEN } from "../render-backup-dr-cronjob.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..", "..");
const RENDERER = join(ROOT, "scripts", "deploy", "render-backup-dr-cronjob.mjs");
const DEPLOY = join(ROOT, "scripts", "deploy", "deploy-from-manifest.sh");
const TEMPLATE_PATH = join(ROOT, "infra", "backup", "restore-verify-cronjob.yaml");
const TEMPLATE = readFileSync(TEMPLATE_PATH, "utf8");
const REAL_COMPONENTS = JSON.parse(readFileSync(join(ROOT, "ci", "components.json"), "utf8"));
const PYTHON = process.platform === "win32" ? "python" : "python3";

const COMMIT = "cd".repeat(20);
const DIGEST = `sha256:${"7".repeat(64)}`;
const ZERO = `sha256:${"0".repeat(64)}`;

function manifest(over = {}) {
  return {
    schemaVersion: 1,
    commit: COMMIT,
    images: { "plain-svc": { repository: "ghcr.io/artpromedia/aivo-plain-svc", tag: `sha-${COMMIT}`, digest: `sha256:${"1".repeat(64)}`, kind: "node-service" } },
    opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-pgbackrest", tag: `sha-${COMMIT}`, digest: DIGEST, kind: "ops-image" } },
    ...over,
  };
}

function yamlParses(text) {
  const res = spawnSync(PYTHON, ["-c", "import sys,yaml;list(yaml.safe_load_all(sys.stdin))"], { input: text, encoding: "utf8" });
  return res.status === 0 ? null : res.stderr;
}

// ── renderer ─────────────────────────────────────────────────────────────────

test("renderer binds the REAL template to the manifest pin (image, RECOVERY_IMAGE_DIGEST, commit) with no token left", () => {
  const out = renderBackupDrCronJob({ manifest: manifest(), components: REAL_COMPONENTS, template: TEMPLATE });
  assert.equal(out.digest, DIGEST);
  assert.equal(out.namespace, "aivo-system");
  assert.ok(!/__RELEASE_MANIFEST_[A-Z0-9_]+__/.test(out.yaml), "no token survives the render");
  assert.match(out.yaml, new RegExp(`image: ghcr.io/artpromedia/aivo-pgbackrest@${DIGEST}\\n`));
  assert.match(out.yaml, new RegExp(`name: RECOVERY_IMAGE_DIGEST, value: "${DIGEST}"`));
  assert.match(out.yaml, new RegExp(`name: AIVO_RELEASE_COMMIT, value: "${COMMIT}"`));
  assert.match(out.yaml, new RegExp(`aivo.dev/release-commit: "${COMMIT}"`));
  assert.equal(yamlParses(out.yaml), null, "rendered CronJob is valid YAML");
  // the committed template itself is NOT deployable: an invalid image reference
  assert.match(TEMPLATE, new RegExp(`image: ghcr.io/artpromedia/aivo-pgbackrest@${DIGEST_TOKEN}`));
  assert.ok(TEMPLATE.includes(COMMIT_TOKEN));
});

test("renderer refuses absent / zero / malformed / mismatched pins and leftover tokens", () => {
  const cases = [
    ["absent opsImages", manifest({ opsImages: undefined }), REAL_COMPONENTS, TEMPLATE, /absent pin/],
    ["absent component pin", manifest({ opsImages: {} }), REAL_COMPONENTS, TEMPLATE, /absent pin/],
    ["zero digest", manifest({ opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-pgbackrest", tag: `sha-${COMMIT}`, digest: ZERO, kind: "ops-image" } } }), REAL_COMPONENTS, TEMPLATE, /zero pin/],
    ["malformed digest", manifest({ opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-pgbackrest", tag: `sha-${COMMIT}`, digest: "sha256:REPLACED_AT_RELEASE", kind: "ops-image" } } }), REAL_COMPONENTS, TEMPLATE, /not a sha256 digest/],
    ["repository mismatch", manifest({ opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-other", tag: `sha-${COMMIT}`, digest: DIGEST, kind: "ops-image" } } }), REAL_COMPONENTS, TEMPLATE, /mismatched pin/],
    ["tag mismatch", manifest({ opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-pgbackrest", tag: "latest", digest: DIGEST, kind: "ops-image" } } }), REAL_COMPONENTS, TEMPLATE, /tag "latest" != sha-/],
    ["template repository mismatch", manifest(), REAL_COMPONENTS, TEMPLATE.replace("aivo-pgbackrest@", "aivo-pgbackrest-old@"), /template repository does not match the manifest component \(mismatched pin\)/],
    ["template without env pin", manifest(), REAL_COMPONENTS, TEMPLATE.replace(`value: "${DIGEST_TOKEN}"`, 'value: "sha256:REPLACED_AT_RELEASE"'), /does not carry RECOVERY_IMAGE_DIGEST value/],
    ["leftover token", manifest(), REAL_COMPONENTS, `${TEMPLATE}\n# __RELEASE_MANIFEST_SOMETHING_ELSE__\n`, /unrendered token/],
    ["not an ops-image component", manifest(), { ...REAL_COMPONENTS, components: REAL_COMPONENTS.components.map((c) => (c.name === "backup-dr" ? { ...c, kind: "node-service" } : c)) }, TEMPLATE, /expected "ops-image"/],
    ["bad commit", manifest({ commit: "main" }), REAL_COMPONENTS, TEMPLATE, /not a full git sha/],
  ];
  for (const [label, m, comps, tpl, re] of cases) {
    assert.throws(() => renderBackupDrCronJob({ manifest: m, components: comps, template: tpl }), re, label);
  }
});

const KUBECTL_SHIM = `#!/usr/bin/env bash
set -u
printf 'kubectl %s\\n' "$*" >> "$SHIM_LOG"
has() { local n="$1"; shift; for x in $*; do [ "$x" = "$n" ] && return 0; done; return 1; }
args=("$@"); verb=""; ns=""
i=0
while [ $i -lt $# ]; do
  a="\${args[$i]}"
  case "$a" in
    -n) ns="\${args[$((i+1))]}"; i=$((i+2)); continue;;
    get|apply|rollout) verb="$a"; i=$((i+1)); continue;;
  esac
  i=$((i+1))
done
case "$verb" in
  get)
    kind=""; name=""
    for ((j=0; j<$#; j++)); do if [ "\${args[$j]}" = "get" ]; then kind="\${args[$((j+1))]}"; name="\${args[$((j+2))]}"; fi; done
    has "$kind/$name" "\${SHIM_OBJECTS:-}" && exit 0 || exit 1;;
  apply)
    f=""
    for ((j=0; j<$#; j++)); do if [ "\${args[$j]}" = "-f" ]; then f="\${args[$((j+1))]}"; fi; done
    if [ -n "$f" ] && [ "$f" != "-" ]; then cp "$f" "$SHIM_LOG.applied-$ns-$(basename "$f")"; cat "$f" >> "$SHIM_LOG.applied"; fi
    exit 0;;
  rollout) exit 0;;
esac
exit 0
`;
const HELM_SHIM = `#!/usr/bin/env bash
printf 'helm %s\\n' "$*" >> "$SHIM_LOG"
case "$1" in status|history) exit 1;; esac
exit 0
`;

function shimEnv(dir, extra = {}) {
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  writeFileSync(join(bin, "kubectl"), KUBECTL_SHIM);
  writeFileSync(join(bin, "helm"), HELM_SHIM);
  writeFileSync(join(bin, "kustomize"), "#!/usr/bin/env bash\nexit 0\n");
  for (const f of ["kubectl", "helm", "kustomize"]) chmodSync(join(bin, f), 0o755);
  return { ...process.env, PATH: `${bin}:${process.env.PATH}`, SHIM_LOG: join(dir, "shim.log"), ...extra };
}

test("renderer CLI writes the rendered object and --apply hands ONLY the rendered file to kubectl (namespace from components.json)", () => {
  const dir = mkdtempSync(join(tmpdir(), "render-dr-"));
  try {
    const mp = join(dir, "manifest.json");
    writeFileSync(mp, JSON.stringify(manifest()));
    const out = join(dir, "rendered", "cronjob.yaml");
    let r = spawnSync("node", [RENDERER, "--manifest", mp, "--out", out], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(readFileSync(out, "utf8").includes(`@${DIGEST}`));
    const env = shimEnv(dir);
    r = spawnSync("node", [RENDERER, "--manifest", mp, "--out", out, "--apply"], { encoding: "utf8", env });
    assert.equal(r.status, 0, r.stderr);
    const log = readFileSync(join(dir, "shim.log"), "utf8");
    assert.match(log, new RegExp(`^kubectl apply -n aivo-system -f ${out.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
    assert.ok(readFileSync(`${join(dir, "shim.log")}.applied`, "utf8").includes(`@${DIGEST}`));
    // a zero pin never reaches kubectl
    writeFileSync(mp, JSON.stringify(manifest({ opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-pgbackrest", tag: `sha-${COMMIT}`, digest: ZERO, kind: "ops-image" } } })));
    rmSync(join(dir, "shim.log"));
    r = spawnSync("node", [RENDERER, "--manifest", mp, "--out", out, "--apply"], { encoding: "utf8", env });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /zero pin/);
    assert.ok(!existsSync(join(dir, "shim.log")), "kubectl never invoked");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── deploy-from-manifest.sh ops-image path ───────────────────────────────────

const TEST_COMPONENTS = {
  registry: "ghcr.io",
  owner: "artpromedia",
  imagePrefix: "ghcr.io/artpromedia",
  environments: { staging: { namespace: "ns-staging" }, production: { namespace: "ns-prod" } },
  hostRouting: {},
  components: [
    { name: "plain-svc", kind: "node-service", required: true, image: "aivo-plain-svc", source: "services/plain-svc", workspace: "@aivo/plain-svc", dockerfile: "docker/Dockerfile.service", port: 3000, health: "/health", deploy: "helm", helmChart: "infra/helm/aivo-service", k8sDeployment: "plain-svc", ingressHost: null },
    REAL_COMPONENTS.components.find((c) => c.name === "backup-dr"),
  ],
};

function deployRun(dir, args, extraEnv = {}) {
  const componentsPath = join(dir, "components.json");
  writeFileSync(componentsPath, JSON.stringify(TEST_COMPONENTS));
  const env = shimEnv(dir, { COMPONENTS_JSON: componentsPath, ...extraEnv });
  const r = spawnSync("bash", [DEPLOY, ...args], { encoding: "utf8", env });
  const log = existsSync(join(dir, "shim.log")) ? readFileSync(join(dir, "shim.log"), "utf8") : "";
  return { ...r, log };
}

test("deploy-from-manifest --only ops-image: dry-run renders, missing prerequisites HOLD, provisioned prerequisites apply the digest-pinned CronJob to aivo-system", () => {
  const dir = mkdtempSync(join(tmpdir(), "deploy-dr-"));
  try {
    const mp = join(dir, "manifest.json");
    writeFileSync(mp, JSON.stringify(manifest()));
    // dry-run: render only, no cluster
    let r = deployRun(dir, ["--manifest", mp, "--env", "production", "--only", "ops-image", "--dry-run"]);
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, new RegExp(`DRY-RUN \\[cronjob-manifest\\] backup-dr -> ${DIGEST} \\(namespace aivo-system\\)`));
    assert.match(r.stdout, /DRY-RUN \[prerequisites\] backup-dr requires: secret\/backup-dr-secrets secret\/backup-dr-receipt-signing configmap\/backup-dr-drill-config/);
    assert.match(r.stdout, /DRY-RUN \[support-manifests\] backup-dr applies first: infra\/backup\/restore-verify-support\.yaml/);
    assert.equal(r.log, "", "dry-run never calls kubectl");
    // held: prerequisites absent → no apply, ::warning, exit 0 — the services
    // still deploy (the pipeline passes only: node-service,python-service,ops-image)
    r = deployRun(dir, ["--manifest", mp, "--env", "production", "--only", "node-service,ops-image"], { SHIM_OBJECTS: "secret/backup-dr-secrets" });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /deployed: plain-svc/);
    assert.match(r.stdout, /HELD backup-dr: prerequisite\(s\) not provisioned in aivo-system: secret\/backup-dr-receipt-signing configmap\/backup-dr-drill-config/);
    assert.match(r.stdout, /::warning title=Deploy held — backup-dr::/);
    assert.ok(!/kubectl apply -n aivo-system/.test(r.log), r.log);
    assert.match(r.stdout, /held:\s+backup-dr \(missing/);
    // provisioned → rendered object applied to the FIXED namespace with the real digest
    rmSync(join(dir, "shim.log"), { force: true });
    r = deployRun(dir, ["--manifest", mp, "--env", "production", "--only", "ops-image"], { SHIM_OBJECTS: "secret/backup-dr-secrets secret/backup-dr-receipt-signing configmap/backup-dr-drill-config" });
    assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
    assert.match(r.log, /^kubectl apply -n aivo-system -f \S+$/m);
    // the COMMITTED support objects (SA, Role, RoleBinding, receipts PVC) are
    // applied to the same namespace BEFORE the CronJob — a Job can never wedge
    // on a missing ServiceAccount or an unbound PVC
    const applies = r.log.split("\n").filter((l) => /^kubectl apply -n aivo-system -f /.test(l));
    assert.equal(applies.length, 2, r.log);
    assert.match(applies[0], /-f \S+\/infra\/backup\/restore-verify-support\.yaml$/);
    assert.ok(!/restore-verify-support/.test(applies[1]), "the CronJob apply comes second");
    const supportApplied = readFileSync(`${join(dir, "shim.log")}.applied-aivo-system-restore-verify-support.yaml`, "utf8");
    assert.match(supportApplied, /kind: ServiceAccount\nmetadata:\n  name: backup-dr/);
    assert.match(supportApplied, /kind: PersistentVolumeClaim\nmetadata:\n  name: backup-dr-receipts/);
    const applied = readFileSync(`${join(dir, "shim.log")}.applied`, "utf8");
    assert.ok(applied.includes(`image: ghcr.io/artpromedia/aivo-pgbackrest@${DIGEST}`));
    assert.ok(applied.includes(`name: RECOVERY_IMAGE_DIGEST, value: "${DIGEST}"`));
    assert.ok(!/__RELEASE_MANIFEST_[A-Z0-9_]+__/.test(applied), "no unrendered token reaches the cluster");
    assert.match(r.stdout, /deployed: backup-dr/);
    assert.ok(!/helm upgrade/.test(r.log), "--only ops-image never touches the service rollouts");
    // a manifest without the pin: --only ops-image is a hard failure, never a silent skip
    writeFileSync(mp, JSON.stringify(manifest({ opsImages: undefined })));
    r = deployRun(dir, ["--manifest", mp, "--env", "production", "--only", "ops-image", "--dry-run"]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /ops-image: requested via --only but absent from manifest/);
    // a zero pin in the manifest fails the component (renderer refusal) and the deploy
    writeFileSync(mp, JSON.stringify(manifest({ opsImages: { "backup-dr": { repository: "ghcr.io/artpromedia/aivo-pgbackrest", tag: `sha-${COMMIT}`, digest: ZERO, kind: "ops-image" } } })));
    r = deployRun(dir, ["--manifest", mp, "--env", "production", "--only", "ops-image", "--dry-run"]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /backup-dr: render from manifest FAILED \(absent\/zero\/mismatched image pin\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ── contract seams ───────────────────────────────────────────────────────────

test("seam: ci/components.json declares backup-dr as a REQUIRED ops-image with existing template, Dockerfile and runbooks; the schema knows the kinds", () => {
  const c = REAL_COMPONENTS.components.find((x) => x.name === "backup-dr");
  assert.ok(c, "backup-dr component present");
  assert.equal(c.kind, "ops-image");
  assert.equal(c.required, true, "a release without the restore-drill image is not a release");
  assert.equal(c.deploy, "cronjob-manifest");
  assert.equal(c.namespace, "aivo-system");
  assert.equal(c.image, "aivo-pgbackrest");
  assert.ok(existsSync(join(ROOT, c.cronjobManifest)), c.cronjobManifest);
  assert.ok(existsSync(join(ROOT, c.dockerfile)), c.dockerfile);
  assert.deepEqual(c.deployPrerequisites.map((p) => `${p.kind}/${p.name}`), ["secret/backup-dr-secrets", "secret/backup-dr-receipt-signing", "configmap/backup-dr-drill-config"]);
  for (const p of c.deployPrerequisites) assert.ok(existsSync(join(ROOT, p.runbook.split(" §")[0])), p.runbook);
  const schema = JSON.parse(readFileSync(join(ROOT, "ci", "components.schema.json"), "utf8"));
  assert.ok(schema.$defs.component.properties.kind.enum.includes("ops-image"));
  assert.ok(schema.$defs.component.properties.deploy.enum.includes("cronjob-manifest"));
  assert.ok(schema.$defs.component.properties.cronjobManifest);
  assert.ok(schema.$defs.component.properties.namespace);
  const dockerfile = readFileSync(join(ROOT, c.dockerfile), "utf8");
  assert.match(dockerfile, /COPY infra\/backup\/verify-restore\.sh .* \/opt\/aivo\/backup\//);
  assert.match(dockerfile, /pgbackrest/);
  assert.match(dockerfile, /USER 1000:1000/);
});

test("seam: build-artifacts.yml builds ops-image components so the manifest carries a real backup-dr digest", () => {
  const wf = readFileSync(join(ROOT, ".github", "workflows", "build-artifacts.yml"), "utf8");
  assert.match(wf, /\.kind == "node-service" or \.kind == "python-service" or \.kind == "webapp" or \.kind == "ops-image"/);
});

test("seam: deploy-production.yml wires verify-restore-drill into the promotion barrier and deploys the ops image", () => {
  const wf = readFileSync(join(ROOT, ".github", "workflows", "deploy-production.yml"), "utf8").replaceAll("\r\n", "\n");
  assert.ok(/\n  verify-restore-drill:\n/.test(wf), "job exists");
  const promotion = wf.match(/\n  promotion-ready:\n\s+needs:\n((?:\s+- [\w-]+\n)+)/)?.[1] ?? "";
  assert.match(promotion, /- verify-restore-drill\n/, "promotion-ready needs verify-restore-drill");
  const job = wf.slice(wf.indexOf("\n  verify-restore-drill:\n"), wf.indexOf("\n  deploy-backend:\n"));
  assert.match(job, /environment: production/);
  assert.match(job, /needs: verify-manifest/);
  assert.match(job, /bash scripts\/ci\/fetch-restore-receipt\.sh --namespace aivo-system/);
  assert.match(job, /--require-restore-drill/);
  assert.match(job, /--require-restore-signature/);
  assert.match(job, /--max-restore-age-hours 48/);
  assert.match(job, /--max-restore-recovery-lag-hours 26/, "RPO bound enforced at promotion");
  // the gate pins the recovered database and the required-table set to the
  // CronJob template's OWN contract (RECOVERY_DB / REQUIRED_TABLES), so a
  // manual Job overriding either publishes a receipt the gate refuses — and
  // the two files can never drift apart
  const gateDb = job.match(/--restore-db (\S+)/)?.[1];
  const gateTables = job.match(/--restore-required-tables (["']?)([\w,]+)\1\)?\n/)?.[2];
  assert.equal(gateDb, "aivo", "verify-restore-drill pins --restore-db");
  assert.equal(gateTables, "tenants,learners,iep_profiles,audit_events", "verify-restore-drill pins --restore-required-tables");
  const template = readFileSync(join(ROOT, "infra", "backup", "restore-verify-cronjob.yaml"), "utf8");
  assert.equal(template.match(/\{ name: RECOVERY_DB, value: "([^"]+)" \}/)?.[1], gateDb, "CronJob RECOVERY_DB == gate --restore-db");
  assert.deepEqual(template.match(/\{ name: REQUIRED_TABLES, value: "([^"]+)" \}/)?.[1]?.split(/\s+/), gateTables.split(","), "CronJob REQUIRED_TABLES == gate --restore-required-tables");
  assert.match(job, /RESTORE_RECEIPT_HMAC_KEY: \$\{\{ secrets\.BACKUP_DR_RECEIPT_HMAC_KEY \}\}/);
  assert.match(job, /node --test scripts\/ci\/__tests__\/restore-drill-gate\.test\.mjs/);
  assert.ok(!/continue-on-error/.test(job), "no tolerated failure");
  // P7: audit content verification at promotion is an explicit operator
  // switch (a repository variable, unset by default), turned on only after
  // the P5 dry run passed on restored production data.
  assert.match(job, /REQUIRE_RESTORE_AUDIT_CONTENT_VERIFICATION: \$\{\{ vars\.AIVO_REQUIRE_RESTORE_AUDIT_CONTENT_VERIFICATION \}\}/);
  assert.match(job, /if \[ "\$\{REQUIRE_RESTORE_AUDIT_CONTENT_VERIFICATION:-\}" = "true" \]; then\n\s+args\+=\(--require-restore-audit-content-verification\)/);
  assert.equal((job.match(/--require-restore-audit-content-verification/g) ?? []).length, 1, "the flag is added only inside the switch");
  // waiver: explicit input, mandatory reason, recorded — never silent
  assert.match(wf, /require_restore_drill:\n\s+description:[^\n]*\n\s+required: false\n\s+type: boolean\n\s+default: true/);
  assert.match(job, /restore_drill_waiver_reason/);
  assert.match(job, /A silent restore-drill bypass is not allowed/);
  // the backend deploy applies the ops image alongside the services
  const backend = wf.slice(wf.indexOf("\n  deploy-backend:\n"), wf.indexOf("\n  smoke-backend:\n"));
  assert.match(backend, /only: node-service,python-service,ops-image/);
  for (const name of ["deploy-production.yml", "build-artifacts.yml", "ci.yml"]) {
    const err = yamlParses(readFileSync(join(ROOT, ".github", "workflows", name), "utf8"));
    assert.equal(err, null, `${name} parses: ${err}`);
  }
  const ci = readFileSync(join(ROOT, ".github", "workflows", "ci.yml"), "utf8");
  assert.match(ci, /run: pnpm backup:restore:test/);
  // the real drills are REQUIRED in CI (a missing binary is a failure, never
  // a silent skip) and pgbackrest is installed for the CronJob's real path
  const gateStep = ci.slice(ci.indexOf("Install PostgreSQL 15 and pgBackRest for the real restore drill"), ci.indexOf("run: pnpm backup:restore:test"));
  assert.match(gateStep, /sudo \/usr\/share\/postgresql-common\/pgdg\/apt\.postgresql\.org\.sh -y/);
  assert.match(gateStep, /apt-get install -y -qq pgbackrest postgresql-15/);
  assert.match(gateStep, /AIVO_REQUIRE_RESTORE_DRILL_TESTS: "1"/);
  assert.match(gateStep, /AIVO_RESTORE_DRILL_PG_BIN: \/usr\/lib\/postgresql\/15\/bin/);
  const dockerfile = readFileSync(join(ROOT, "docker", "Dockerfile.pgbackrest"), "utf8");
  assert.match(dockerfile, /^FROM postgres:15-alpine$/m, "physical restore must match production PostgreSQL 15");
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  for (const t of ["verify-restore-fake.test.mjs", "verify-restore-c08-probe.test.mjs", "verify-restore-c08-verify1-probe.test.mjs", "verify-restore-c08-verify2-probe.test.mjs", "verify-restore-c08-verify3-probe.test.mjs", "verify-restore-c08-verify4-probe.test.mjs", "verify-restore-c08-verify5-probe.test.mjs", "restore-drill-gate.test.mjs", "render-backup-dr-cronjob.test.mjs", "verify-restore-real-postgres.test.mjs", "verify-restore-pgbackrest-c08-probe.test.mjs"]) {
    assert.ok(pkg.scripts["backup:restore:test"].includes(t), t);
  }
});

test("seam: the CronJob template + support objects are hardened (no envFrom, no source credentials, receipts outside scratch, derived scratch root)", () => {
  assert.ok(!/^\s*envFrom:/m.test(TEMPLATE), "explicit secret keys only — never the whole secret (STAGING_DB_* would leak in)");
  assert.ok(!/(name|key): (STAGING_DB|DATABASE_URL|PGPASSWORD)/.test(TEMPLATE), "no source-credential env is wired in");
  assert.ok(!/name: (RECOVERY_PGDATA|RECOVERY_SOCKET_DIR|RECOVERY_LOG)/.test(TEMPLATE), "derived paths are not configurable");
  assert.match(TEMPLATE, /name: RESTORE_SCRATCH_ROOT, value: "\/var\/lib\/aivo-restore\/scratch"/);
  assert.match(TEMPLATE, /name: RESTORE_RECEIPT_DIR, value: "\/var\/lib\/aivo-restore-receipts"/);
  assert.match(TEMPLATE, /claimName: backup-dr-receipts/);
  assert.match(TEMPLATE, /name: RESTORE_RECEIPT_CONFIGMAP, value: "backup-restore-receipt"/);
  assert.match(TEMPLATE, /secretKeyRef: \{ name: backup-dr-receipt-signing, key: hmacKey \}/);
  assert.match(TEMPLATE, /configMapKeyRef: \{ name: backup-dr-drill-config, key: RESTORE_SENTINEL \}/);
  assert.match(TEMPLATE, /fsGroup: 1000/);
  assert.match(TEMPLATE, /runAsNonRoot: true/);
  assert.match(TEMPLATE, /backoffLimit: 0/);
  // replay budget decoupled from the start wait and inside activeDeadlineSeconds
  const start = Number(TEMPLATE.match(/name: RECOVERY_START_TIMEOUT, value: "(\d+)"/)[1]);
  const replay = Number(TEMPLATE.match(/name: RECOVERY_REPLAY_TIMEOUT, value: "(\d+)"/)[1]);
  const deadline = Number(TEMPLATE.match(/activeDeadlineSeconds: (\d+)/)[1]);
  assert.ok(start > 300 && replay > 300 && start + replay < deadline, `start ${start} + replay ${replay} < deadline ${deadline}`);
  // RPO time bound for the daily latest drill: 26h
  assert.match(TEMPLATE, /name: RESTORE_MAX_RECOVERY_LAG_SECONDS, value: "93600"/);
  assert.match(TEMPLATE, /command: \["\/bin\/bash", "\/opt\/aivo\/backup\/verify-restore.sh"\]/, "script baked into the pinned image, not a mutable ConfigMap");
  for (const key of ["PGBACKREST_REPO1_S3_KEY", "PGBACKREST_REPO1_S3_KEY_SECRET", "PGBACKREST_REPO1_CIPHER_PASS", "PGBACKREST_REPO1_S3_BUCKET"]) {
    assert.match(TEMPLATE, new RegExp(`secretKeyRef: \\{ name: backup-dr-secrets, key: ${key} \\}`), key);
  }
  const support = readFileSync(join(ROOT, "infra", "backup", "restore-verify-support.yaml"), "utf8");
  assert.equal(yamlParses(support), null);
  assert.match(support, /kind: ServiceAccount\nmetadata:\n  name: backup-dr/);
  assert.match(support, /resourceNames: \["backup-restore-receipt"\]/);
  assert.ok(!/secrets/.test(support.split("kind: Role\n")[1].split("---")[0]), "the drill's Role grants no Secret access");
  assert.match(support, /kind: PersistentVolumeClaim\nmetadata:\n  name: backup-dr-receipts/);
  // and the deploy path applies exactly that file before the CronJob
  const c = REAL_COMPONENTS.components.find((x) => x.name === "backup-dr");
  assert.deepEqual(c.supportManifests, ["infra/backup/restore-verify-support.yaml"]);
  assert.ok(existsSync(join(ROOT, c.supportManifests[0])));
});
