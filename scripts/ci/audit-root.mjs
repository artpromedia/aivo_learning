/**
 * audit-root.mjs
 *
 * `--repo <dir>` for the source auditors: audit that tree in place of the
 * checkout the script lives in. Every path the auditor scans and the
 * `.sweep/findings-*.json` it writes then sit under <dir>.
 *
 * The mutation suites use it to plant a defect in a temporary copy of the
 * slice an auditor reads, so a probe never exists in the real working tree
 * where the other scanners would see it (and see it vanish).
 *
 * The flag is strict. An auditor pointed at a directory that does not exist
 * would scan nothing and report PASS, and one that quietly fell back to the
 * real checkout would audit the wrong tree. Both are usage errors: exit 2,
 * which no auditor uses for findings (those exit 1).
 */
import fs from "node:fs";
import path from "node:path";

export const AUDIT_ROOT_USAGE_EXIT = 2;

/**
 * The root to audit: the directory after `--repo` when the flag is present,
 * else `defaultRoot`. `fail` receives the usage message and must not return;
 * the default prints it and exits AUDIT_ROOT_USAGE_EXIT.
 */
export function auditRoot(argv, defaultRoot, fail = exitWithUsage) {
  const at = argv.indexOf("--repo");
  if (at === -1) return defaultRoot;
  const value = argv[at + 1];
  if (!value || value.startsWith("--")) {
    return fail("--repo needs a directory: --repo <dir>");
  }
  const root = path.resolve(value);
  if (!fs.statSync(root, { throwIfNoEntry: false })?.isDirectory()) {
    return fail(`--repo ${value}: not a directory`);
  }
  return root;
}

function exitWithUsage(message) {
  console.error(message);
  process.exit(AUDIT_ROOT_USAGE_EXIT);
}
