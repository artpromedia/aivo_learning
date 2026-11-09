/**
 * SERVER-ONLY loader for the per-locale, per-subject certification registry
 * (K-T0). Reads `packages/content-pack/data/locale-certification/*.json`
 * (one file per locale, one record per canonical subject) with `node:fs`.
 *
 * Exported as `@aivo/content-pack/server/locale-certification` and never from
 * the package root, so a client bundle can import the pure types and the
 * decision (`@aivo/content-pack/locale-certification`) without pulling in
 * the file system or the data.
 *
 * The data directory ships with the package (`files` in package.json), so it
 * reaches every service bundle built with `pnpm deploy`.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildLocaleCertificationRegistry,
  type LocaleCertificationIssue,
  type LocaleCertificationRegistry,
} from "../locale-certification.js";

/**
 * `<package>/data/locale-certification`. This module sits one directory
 * below the package's source root in both layouts (`src/server/` under
 * tests, `dist/server/` when built), so the same relative path resolves.
 */
export const LOCALE_CERTIFICATION_DATA_DIR = fileURLToPath(
  new URL("../../data/locale-certification/", import.meta.url),
);

export class LocaleCertificationRegistryError extends Error {
  readonly code = "locale_certification_registry_invalid";

  constructor(readonly issues: readonly LocaleCertificationIssue[]) {
    super(
      `locale certification registry is invalid: ${issues
        .slice(0, 5)
        .map((i) => `${i.where}: ${i.message}`)
        .join("; ")}${issues.length > 5 ? ` (+${issues.length - 5} more)` : ""}`,
    );
    this.name = "LocaleCertificationRegistryError";
  }
}

/** Parse every `*.json` file in the directory, in file-name order. */
export function readLocaleCertificationFiles(dir: string = LOCALE_CERTIFICATION_DATA_DIR): unknown[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown);
}

/**
 * Read and validate the registry. Throws `LocaleCertificationRegistryError`
 * when any file breaks a rule, and the file system's own error when the
 * directory cannot be read; callers decide how to degrade (the services
 * serve English for everyone, said honestly).
 */
export function loadLocaleCertificationRegistry(
  dir: string = LOCALE_CERTIFICATION_DATA_DIR,
): LocaleCertificationRegistry {
  const { registry, issues } = buildLocaleCertificationRegistry(readLocaleCertificationFiles(dir));
  if (issues.length > 0) throw new LocaleCertificationRegistryError(issues);
  return registry;
}
