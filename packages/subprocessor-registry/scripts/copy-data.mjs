// Stage registry.json next to the compiled index.js (tsc does not copy JSON).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
fs.mkdirSync(path.join(root, "dist"), { recursive: true });
fs.copyFileSync(path.join(root, "src", "registry.json"), path.join(root, "dist", "registry.json"));
