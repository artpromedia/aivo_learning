// Regenerates docs/compliance/acr-draft-internal.md from the governed evidence
// store. Run via `pnpm --filter @aivo/accessibility-evidence acr:draft` (builds
// dist first). The committed draft is pinned to this render by
// src/acr-draft.test.ts, so a stale file fails the build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderAcrDraftMarkdown } from "../dist/index.js";

const packageRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const repoRoot = path.dirname(path.dirname(packageRoot));
const target = path.join(repoRoot, "docs", "compliance", "acr-draft-internal.md");

fs.writeFileSync(target, renderAcrDraftMarkdown());
console.log(`wrote ${path.relative(repoRoot, target)}`);
