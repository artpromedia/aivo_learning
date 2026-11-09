// tsc does not copy JSON modules referenced with resolveJsonModule into dist,
// so the build stages records.json next to the compiled index.js.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
fs.mkdirSync(path.join(root, "dist"), { recursive: true });
fs.copyFileSync(path.join(root, "src", "records.json"), path.join(root, "dist", "records.json"));
