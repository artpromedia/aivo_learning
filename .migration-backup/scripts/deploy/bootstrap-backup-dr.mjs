#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { renderBackupDrCronJob } from "./render-backup-dr-cronjob.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const namespace = "aivo-system";

function execute(args, input) {
  const result = spawnSync("kubectl", ["--request-timeout=30s", "-n", namespace, ...args], {
    input, encoding: "utf8", timeout: 60000,
  });
  // API error bodies can echo submitted Secret data. Never forward them to CI.
  if (result.error || result.status !== 0) {
    throw new Error(`kubectl ${args[0]} ${args[1]} failed (exit ${result.status ?? "unavailable"}); inspect cluster access from a trusted terminal`);
  }
  return result.stdout;
}

export function bootstrapBackupDr({ manifest, sha, mode, hmacKey, sentinel, kubectl = execute }) {
  if (!["plan", "apply"].includes(mode)) throw new Error("mode must be plan or apply");
  if (!/^[0-9a-f]{40}$/.test(sha) || manifest.commit !== sha) {
    throw new Error("release SHA must be exact and match the verified manifest");
  }
  if (typeof hmacKey !== "string" || !/^[0-9a-f]{64}$/.test(hmacKey)) {
    throw new Error("BACKUP_DR_RECEIPT_HMAC_KEY must be an operator-provisioned 32-byte lowercase hex key");
  }
  if (typeof sentinel !== "string" || !sentinel.split(";").every((entry) =>
    /^[A-Za-z_][A-Za-z0-9_]*:[A-Za-z_][A-Za-z0-9_]*:[^\r\n]+$/.test(entry))) {
    throw new Error("BACKUP_DR_RESTORE_SENTINEL must contain nonempty table:column:value entries separated by semicolons");
  }
  const rendered = renderBackupDrCronJob({
    manifest,
    components: JSON.parse(readFileSync(resolve(root, "ci/components.json"), "utf8")),
    template: readFileSync(resolve(root, "infra/backup/restore-verify-cronjob.yaml"), "utf8"),
  });
  const get = (kind, name) => {
    const raw = kubectl(["get", kind, ...(name ? [name] : []), "--ignore-not-found", "-o", "json"]);
    if (!raw.trim()) return null;
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error(`Invalid JSON reading ${kind}/${name}; resource contents suppressed`);
    }
  };
  if (get("cronjob", "backup-restore-verify")) {
    throw new Error("Restore CronJob already exists; bootstrap refuses to replace it. Use the restore-drill workflow");
  }
  if (get("configmap", "backup-restore-receipt")) {
    throw new Error("An existing restore receipt requires operator investigation before bootstrap");
  }
  const backups = get("secret", "backup-dr-secrets");
  const template = rendered.yaml;
  const backupKeys = [...template.matchAll(/secretKeyRef: \{ name: backup-dr-secrets, key: ([A-Z0-9_]+) \}/g)].map((match) => match[1]);
  if (backupKeys.length === 0) throw new Error("Restore template has no backup Secret references");
  const missingBackupKeys = backupKeys.filter((key) => !backups?.data?.[key]);
  if (mode === "apply" && !backups) throw new Error("secret/backup-dr-secrets must be provisioned by the backup operator");
  if (mode === "apply" && missingBackupKeys.length > 0) {
    throw new Error("secret/backup-dr-secrets lacks nonempty keys required by the restore template");
  }
  const jobs = get("jobs", "");
  if (!Array.isArray(jobs?.items)) throw new Error("Cannot determine whether restore jobs are active");
  if (jobs.items.some((job) => {
    const isDrill = job.metadata?.labels?.["aivo.dev/component"] === "backup-dr" ||
      job.metadata?.name?.startsWith("restore-drill-") ||
      job.metadata?.ownerReferences?.some((owner) => owner.kind === "CronJob" && owner.name === "backup-restore-verify");
    const finished = job.status?.conditions?.some((condition) =>
      ["Complete", "Failed"].includes(condition.type) && condition.status === "True");
    return isDrill && !finished;
  })) throw new Error("An unfinished restore job exists; inspect it before bootstrap");

  const signing = get("secret", "backup-dr-receipt-signing");
  const config = get("configmap", "backup-dr-drill-config");
  const encodedKey = Buffer.from(hmacKey).toString("base64");
  if (signing && signing.data?.hmacKey !== encodedKey) {
    throw new Error("Existing receipt signing key does not match GitHub; refusing rotation");
  }
  if (config && config.data?.RESTORE_SENTINEL !== sentinel) {
    throw new Error("Existing restore sentinel does not match GitHub; refusing replacement");
  }
  const support = [
    ["serviceaccount", "backup-dr"], ["role", "backup-dr-receipt-publisher"],
    ["rolebinding", "backup-dr-receipt-publisher"], ["pvc", "backup-dr-receipts"],
  ];
  const resources = [
    { resource: "secret/backup-dr-secrets", present: Boolean(backups), action: missingBackupKeys.length ? "operator-provision" : "preserve" },
    { resource: "secret/backup-dr-receipt-signing", present: Boolean(signing), action: signing ? "preserve" : "create" },
    { resource: "configmap/backup-dr-drill-config", present: Boolean(config), action: config ? "preserve" : "create" },
    ...support.map(([kind, name]) => ({ resource: `${kind}/${name}`, present: Boolean(get(kind, name)), action: "apply" })),
    { resource: "cronjob/backup-restore-verify", present: false, action: "create-suspended" },
  ];
  // Installation must not start a scheduled recovery before the approved drill.
  const suspendedYaml = rendered.yaml.replace(/\nspec:\n  schedule:/, "\nspec:\n  suspend: true\n  schedule:");
  if (suspendedYaml === rendered.yaml) throw new Error("Cannot suspend the bootstrap CronJob template");
  const create = (kind, name, data) => kubectl(["create", "-f", "-"], JSON.stringify({
    apiVersion: "v1", kind, metadata: { name, namespace }, data,
  }));
  if (mode === "apply") {
    if (!signing) create("Secret", "backup-dr-receipt-signing", { hmacKey: encodedKey });
    if (!config) create("ConfigMap", "backup-dr-drill-config", { RESTORE_SENTINEL: sentinel });
    kubectl(["apply", "-f", resolve(root, "infra/backup/restore-verify-support.yaml")]);
    kubectl(["create", "-f", "-"], suspendedYaml);
    for (const [kind, name] of [
      ["serviceaccount", "backup-dr"], ["role", "backup-dr-receipt-publisher"],
      ["rolebinding", "backup-dr-receipt-publisher"], ["pvc", "backup-dr-receipts"],
      ["secret", "backup-dr-receipt-signing"], ["configmap", "backup-dr-drill-config"],
    ]) {
      if (!get(kind, name)) throw new Error(`Bootstrap readback missing ${kind}/${name}`);
    }
    const installed = get("cronjob", "backup-restore-verify");
    if (installed?.spec?.jobTemplate?.spec?.template?.spec?.containers?.[0]?.image !== `${rendered.repository}@${rendered.digest}`) {
      throw new Error("Installed restore image does not match the verified release digest");
    }
    if (installed.spec.suspend !== true) throw new Error("Installed bootstrap CronJob is not suspended");
    if (get("secret", "backup-dr-receipt-signing")?.data?.hmacKey !== encodedKey ||
        get("configmap", "backup-dr-drill-config")?.data?.RESTORE_SENTINEL !== sentinel) {
      throw new Error("Installed signing key or restore sentinel failed readback");
    }
  }
  return { mode, commit: sha, image: `${rendered.repository}@${rendered.digest}`, resources,
    missingResources: resources.filter((resource) => !resource.present).map((resource) => resource.resource),
    missingBackupKeys, readyToApply: missingBackupKeys.length === 0,
    scheduledDrillsEnabled: false, recoveryCertified: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const manifest = JSON.parse(readFileSync(process.argv[2], "utf8"));
    console.log(JSON.stringify(bootstrapBackupDr({
      manifest, sha: process.env.RELEASE_SHA, mode: process.env.BOOTSTRAP_MODE,
      hmacKey: process.env.BACKUP_DR_RECEIPT_HMAC_KEY,
      sentinel: process.env.BACKUP_DR_RESTORE_SENTINEL,
    })));
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  }
}
