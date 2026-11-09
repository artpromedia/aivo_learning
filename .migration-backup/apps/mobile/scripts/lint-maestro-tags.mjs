#!/usr/bin/env node
/**
 * Transport-tag lint for Maestro deeplink flows (handoff §07/§08).
 *
 * Untagged flows are how blanket platform exclusions grow back: the iOS plan used to
 * drop the entire `deeplink` tag because there was no way to say WHICH transport a flow
 * needed. Every deeplink-tagged flow must therefore declare exactly one transport:
 *
 *   custom-scheme  — aivo:// only (runs on every platform incl. iOS simulator)
 *   universal-link — https app links (needs verified domains → Android CI + device lab)
 *   real-device    — hardware-bound (AASA verification, biometrics, store sheets)
 *
 * It also enforces that the links a flow actually opens match its declared transport,
 * so a flow cannot claim custom-scheme and then open an https link.
 *
 * Usage: node scripts/lint-maestro-tags.mjs   (wired into `npm run audit:e2e`)
 * Exit 1 on any violation, with a GitHub annotation per problem.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// Resolved from this script's own location so the lint runs identically from
// the repo root and from apps/mobile (where `npm run audit:e2e` executes).
const FLOW_DIR = join(fileURLToPath(new URL("..", import.meta.url)), ".maestro", "flows");
const TRANSPORTS = ["custom-scheme", "universal-link", "real-device"];

let failed = false;
const annotate = (file, msg) => {
  failed = true;
  console.log(`::error file=${file}::${msg}`);
};

for (const name of readdirSync(FLOW_DIR).filter((f) => f.endsWith(".yaml")).sort()) {
  const file = join(FLOW_DIR, name);
  const src = readFileSync(file, "utf8");
  const header = src.split(/^---\s*$/m)[0] ?? "";
  const body = src.slice(header.length);
  const tags = [...header.matchAll(/^\s*-\s*([a-z0-9-]+)\s*$/gim)].map((m) => m[1]);

  if (!tags.includes("deeplink")) continue;

  const declared = TRANSPORTS.filter((t) => tags.includes(t));
  if (declared.length === 0) {
    annotate(file, `deeplink flow declares no transport tag. Add exactly one of: ${TRANSPORTS.join(", ")}.`);
    continue;
  }
  if (declared.length > 1) {
    annotate(file, `deeplink flow declares ${declared.length} transport tags (${declared.join(", ")}). Split it into one flow per transport.`);
    continue;
  }

  const opensHttps = /openLink[\s\S]{0,80}?https:\/\//.test(body);
  const opensScheme = /openLink[\s\S]{0,80}?aivo:\/\//.test(body);
  const transport = declared[0];

  if (transport === "custom-scheme" && opensHttps) {
    annotate(file, "tagged custom-scheme but opens an https link — https needs verified app links (universal-link).");
  }
  if (transport === "universal-link" && !opensHttps && !tags.includes("push-routing")) {
    annotate(file, "tagged universal-link but never opens an https link — retag custom-scheme.");
  }
  if (transport === "universal-link" && opensScheme && !opensHttps) {
    annotate(file, "tagged universal-link but only opens aivo:// links — retag custom-scheme so iOS can run it.");
  }
}

if (failed) {
  console.log("::error title=Maestro transport tags::Fix the flows above. Tags decide which platform runs a flow; an untagged flow silently loses coverage.");
  process.exit(1);
}
console.log("Maestro transport tags OK.");
