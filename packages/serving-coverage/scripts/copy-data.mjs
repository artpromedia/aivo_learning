// Copies the data JSON beside the compiled index so `import ... with { type: "json" }`
// resolves identically from dist/ and src/.
import { copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
mkdirSync(join(root, "dist", "data"), { recursive: true });
for (const f of ["supported-matrix.json", "model-program-truth.json", "release-evidence.adaptive-promise.json"]) {
  copyFileSync(join(root, "data", f), join(root, "dist", "data", f));
}
