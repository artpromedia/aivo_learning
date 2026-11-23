#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const normalize = (text) => text.replace(/\s+/gu, " ").trim().toLowerCase();
const trimBlankLines = (text) => text.replace(/^(?:[\t ]*\n)+|(?:\n[\t ]*)+$/g, "");
const required = [
  "AIVO Pro (USD $119.00/learner/month)", "AIVO Premium (USD $149.99/learner/month)",
  "30-day family trial", "renew automatically", "aivolearning.com/terms", "aivolearning.com/privacy",
];

export function parseStoreCopy(appstore, playstore) {
  const fields = [];
  const add = (store, field, limit, text) => fields.push({ store, field, limit, text: text == null ? null : trimBlankLines(text) });
  const apple = appstore.replace(/\r\n/g, "\n");
  const play = playstore.replace(/\r\n/g, "\n");
  for (const field of ["Name", "Subtitle"]) {
    add("Apple", field, 30, apple.match(new RegExp(`^\\*\\*${field} \\(30 max\\):\\*\\* (.*)$`, "m"))?.[1]);
  }
  const fenced = (text) => text?.match(/^```[^\n]*\n([\s\S]*?)^```[\t ]*$/m)?.[1];
  const sections = (text) => [...text.matchAll(/^## ([^\n]*)\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)];
  add("Apple", "Keywords", 100, fenced(apple.match(/^\*\*Keywords[^\n]*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m)?.[1]));
  const appleSections = sections(apple);
  for (const [field, limit] of [["Promotional text", 170], ["Description", 4000], ["What's New", 4000]]) {
    const matches = appleSections.filter((m) => m[1].toLowerCase().startsWith(field.toLowerCase()));
    if (!matches.length) add("Apple", field, limit, null);
    matches.forEach((m, i) => add("Apple", matches.length > 1 ? `${field} ${i + 1}` : field, limit, fenced(m[2])));
  }
  for (const [field, limit] of [["App name", 30], ["Short description", 80], ["Full description", 4000]]) {
    const match = play.match(new RegExp(`^\\*\\*${field}[^\\n]*\\*\\*\\n([\\s\\S]*?)(?=^\\*\\*|^## |$(?![\\s\\S]))`, "m"));
    add("Play", field, limit, match?.[1]);
  }
  const releases = sections(play).filter((m) => /release notes/i.test(m[1]));
  if (!releases.length) add("Play", "Release notes", 500, null);
  releases.forEach((m, i) => add("Play", `Release notes ${i + 1}`, 500, m[2]));
  return fields;
}

export function checkStoreCopy(appstore, playstore) {
  const fields = parseStoreCopy(appstore, playstore);
  const lines = [];
  let checks = 0;
  let passed = true;
  const record = (ok, message) => { checks++; passed &&= ok; lines.push(`${ok ? "PASS" : "FAIL"} ${message}`); };
  for (const { store, field, limit, text } of fields) {
    const len = text === null ? 0 : [...text].length;
    record(text !== null && len <= limit, `${store} ${field} ${len}/${limit}${text === null ? " missing field" : ""}`);
    if (text === null) continue;
    const normalized = normalize(text);
    const tokens = ["focus", "diagnos", "parental control app", "kids app", "locks any device", ...(store === "Apple" ? ["android", "google play"] : [])];
    for (const token of tokens) {
      const candidate = token === "diagnos" ? normalized.replaceAll("never infers emotions or diagnoses", "").replaceAll("anonymous crash diagnostics", "") : normalized;
      const ok = !candidate.includes(token);
      checks++;
      if (!ok) { passed = false; lines.push(`FAIL ${store} ${field} forbidden: ${token}`); }
    }
    if (store === "Apple" && field === "Description") {
      for (const token of required) record(normalized.includes(normalize(token)), `${store} ${field} required: ${token}`);
    }
  }
  lines.push(`lint:store-copy ${passed ? "PASS" : "FAIL"} (${checks} checks)`);
  return { passed, fields, lines, checks };
}

function main() {
  const args = process.argv.slice(2);
  const paths = { "--appstore": fileURLToPath(new URL("../store/appstore/LISTING.md", import.meta.url)), "--playstore": fileURLToPath(new URL("../store/playstore/LISTING.md", import.meta.url)) };
  try {
    for (let i = 0; i < args.length; i += 2) {
      if (!(args[i] in paths) || !args[i + 1]) throw new Error(`Invalid argument: ${args[i]}`);
      paths[args[i]] = args[i + 1];
    }
    const result = checkStoreCopy(readFileSync(paths["--appstore"], "utf8"), readFileSync(paths["--playstore"], "utf8"));
    console.log(result.lines.join("\n"));
    process.exitCode = result.passed ? 0 : 1;
  } catch (error) {
    console.error(`FAIL ${error.message}\nlint:store-copy FAIL (1 checks)`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
