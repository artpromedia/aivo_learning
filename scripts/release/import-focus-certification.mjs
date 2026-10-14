import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function importFocusCertification({
  evidence,
  sha,
  manifestSha256,
  root = resolve(fileURLToPath(new URL("../../", import.meta.url))),
}) {
  if (
    !/^[0-9a-f]{40}$/.test(sha ?? "") ||
    !/^[0-9a-f]{64}$/.test(manifestSha256 ?? "")
  )
    throw new Error(
      "Focus importer requires candidate SHA and manifest SHA-256",
    );
  const bytes = readFileSync(evidence);
  const result = spawnSync(
    process.execPath,
    [
      resolve(root, "scripts/focus/check-certification-evidence.mjs"),
      "--evidence",
      resolve(evidence),
      "--sha",
      sha,
      "--manifest-sha256",
      manifestSha256,
    ],
    { cwd: root, encoding: "utf8" },
  );
  return {
    validator: "scripts/focus/check-certification-evidence.mjs",
    args: { sha, manifestSha256 },
    exitCode: result.status ?? 1,
    evidenceSha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
