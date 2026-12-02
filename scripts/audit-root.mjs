/**
 * audit-root.mjs — which tree an auditor scans.
 *
 * An auditor scans the checkout it lives in. `--root <dir>` points it at
 * another tree instead. The mutation tests
 * (scripts/__tests__/auditor-mutation.test.mjs) use it: they plant a known
 * defect in a scratch directory and prove the auditor reports it. Before this
 * option the probes were written into the real source tree, where every other
 * test and auditor running at the same time could see them, a killed run left
 * them behind, and each probe run overwrote the real .sweep/ findings file
 * with the probe's findings.
 *
 * The option fails closed. A missing value or a path that is not a directory
 * exits 2, so a typo cannot turn a gate into a pass over an empty tree. When
 * the option is used, a line on stderr names the tree that was scanned.
 */
import fs from "node:fs";
import path from "node:path";

/**
 * @param {string} defaultRoot  the checkout the auditor lives in
 * @param {string[]} [argv]     arguments after the script name
 * @returns {string} absolute root to scan
 */
export function resolveAuditRoot(defaultRoot, argv = process.argv.slice(2)) {
  const at = argv.indexOf("--root");
  if (at === -1) return defaultRoot;
  const value = argv[at + 1];
  if (!value || value.startsWith("--")) {
    process.stderr.write("--root needs a directory\n");
    process.exit(2);
  }
  const root = path.resolve(value);
  let isDirectory = false;
  try {
    isDirectory = fs.statSync(root).isDirectory();
  } catch {
    isDirectory = false;
  }
  if (!isDirectory) {
    process.stderr.write(`--root ${value}: not a directory\n`);
    process.exit(2);
  }
  process.stderr.write(`scanning --root ${root} (not this checkout)\n`);
  return root;
}
