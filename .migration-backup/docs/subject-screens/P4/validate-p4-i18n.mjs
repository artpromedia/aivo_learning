import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const locales = ["en", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh", "ar"];
const bandDirectory = path.join(root, "apps/web/src/components/learner/stage/band");
const workbenchPath = path.join(bandDirectory, "P4ActivityWorkbench.tsx");
const galleryPath = path.join(root, "apps/web/src/app/design-system/learning-patterns/LearningPatternsGallery.tsx");
const scenePath = path.join(root, "packages/content-pack/src/scenes/p4-science.ts");
const workbench = fs.readFileSync(workbenchPath, "utf8");
const gallery = fs.readFileSync(galleryPath, "utf8");
const scenes = fs.readFileSync(scenePath, "utf8");
const wrapperNames = [
  "Atoms", "Circuit", "DesignLoop", "FairTestLab", "Forces", "LabelDiagram",
  "Lever", "LinkDiagram", "Observe", "Orbit", "Particles", "Punnett", "Wave",
];
const sources = [
  { path: workbenchPath, text: workbench, namespace: "learningPatterns.p4" },
  ...wrapperNames.map((name) => {
    const file = path.join(bandDirectory, `${name}.tsx`);
    return { path: file, text: fs.readFileSync(file, "utf8"), namespace: "learningPatterns.p4" };
  }),
  { path: galleryPath, text: gallery, namespace: "learningPatterns" },
];
const required = new Set();
let literalReferences = 0;
let templateReferences = 0;

function add(pathname) {
  required.add(pathname);
}

for (const source of sources) {
  for (const match of source.text.matchAll(/\b(?:translate|t)\(\s*(["'])([^"'`]+)\1/g)) {
    const key = match[2];
    if (source.namespace === "learningPatterns.p4" && /^(common|kinds)\./.test(key)) {
      add(`learningPatterns.p4.${key}`);
      literalReferences += 1;
    } else if (source.namespace === "learningPatterns" && key.startsWith("p4.")) {
      add(`learningPatterns.${key}`);
      literalReferences += 1;
    }
  }
  for (const match of source.text.matchAll(/\b(?:translate|t)\(\s*`([^`]+)`/g)) {
    const template = match[1];
    if (source.namespace === "learningPatterns.p4" && template.startsWith("kinds.${kind}.")) {
      add(`learningPatterns.p4.${template.replace("${kind}", "fairtest")}`);
      for (const kind of new Set([...scenes.matchAll(/activity:\s*\{\s*kind:\s*"([^"]+)"/g)].map((item) => item[1]))) {
        add(`learningPatterns.p4.${template.replace("${kind}", kind)}`);
      }
      templateReferences += 1;
    } else if (source.namespace === "learningPatterns.p4" && template.startsWith("common.fields.${")) {
      const fields = new Set([
        "fair", "claim", "temp", "state", "balanced", "totalAtomsLeft", "net", "dir", "accel",
        "amplitude", "wavelength", "closed", "lit", "sound", "tests", "meets", "improved", "best",
        "torque", "phase", "season", "eclipse", "filled", "dominantCount",
        "left", "right",
      ]);
      for (const field of fields) add(`learningPatterns.p4.common.fields.${field}`);
      for (const variable of listIds("variables")) add(`learningPatterns.p4.common.fields.${variable}`);
      for (const metric of listIds("metrics")) add(`learningPatterns.p4.common.fields.${metric}`);
      for (const match of scenes.matchAll(/\bmetric:\s*"([^"]+)"/g)) {
        add(`learningPatterns.p4.common.fields.${match[1]}`);
      }
      templateReferences += 1;
    } else if (source.namespace === "learningPatterns.p4" && template.includes("common.choices.")) {
      for (let choice = 0; choice < maxArrayLength("labels"); choice += 1) {
        add(`learningPatterns.p4.common.choices.${choice}`);
      }
      templateReferences += 1;
    } else if (source.namespace === "learningPatterns.p4" && template.includes("common.options.choice")) {
      for (let choice = 1; choice <= maxArrayLength("options"); choice += 1) {
        add(`learningPatterns.p4.common.options.choice${choice}`);
      }
      templateReferences += 1;
    } else if (source.namespace === "learningPatterns.p4" && template.includes("common.options.claim")) {
      for (let claim = 1; claim <= maxArrayLength("claims"); claim += 1) {
        add(`learningPatterns.p4.common.options.claim${claim}`);
      }
      templateReferences += 1;
    } else if (source.namespace === "learningPatterns.p4" && template.includes("common.nodes.")) {
      for (const node of listIds("nodes")) add(`learningPatterns.p4.common.nodes.${node}`);
      templateReferences += 1;
    } else if (source.namespace === "learningPatterns.p4" && template.includes("common.parts.")) {
      for (const part of listStrings("palette")) add(`learningPatterns.p4.common.parts.${part}`);
      templateReferences += 1;
    } else if (source.namespace === "learningPatterns" && template.startsWith("p4.kinds.")) {
      for (const kind of new Set([...scenes.matchAll(/activity:\s*\{\s*kind:\s*"([^"]+)"/g)].map((item) => item[1]))) {
        add(`learningPatterns.p4.kinds.${kind}.${template.endsWith(".title") ? "title" : "prompt"}`);
      }
      templateReferences += 1;
    }
  }
}

function arrayBodies(property) {
  const bodies = [];
  const pattern = new RegExp(`\\b${property}:\\s*\\[`, "g");
  for (const match of scenes.matchAll(pattern)) {
    const start = match.index + match[0].length;
    let depth = 1;
    let quote = "";
    let escaped = false;
    let end = start;
    for (; end < scenes.length && depth > 0; end += 1) {
      const char = scenes[end];
      if (quote) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === quote) quote = "";
      } else if (char === "\"" || char === "'") quote = char;
      else if (char === "[") depth += 1;
      else if (char === "]") depth -= 1;
    }
    bodies.push(scenes.slice(start, end - 1));
  }
  return bodies;
}

function listIds(property) {
  return new Set(arrayBodies(property).flatMap((body) =>
    [...body.matchAll(/\bid:\s*"([^"]+)"/g)].map((match) => match[1]),
  ));
}

function listStrings(property) {
  return new Set(arrayBodies(property).flatMap((body) =>
    [...body.matchAll(/"([^"]+)"/g)].map((match) => match[1]),
  ));
}

function maxArrayLength(property) {
  return Math.max(0, ...arrayBodies(property).map((body) => {
    if (!body.trim()) return 0;
    let count = 1;
    let square = 0;
    let curly = 0;
    let quote = "";
    let escaped = false;
    for (const char of body) {
      if (quote) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === quote) quote = "";
      } else if (char === "\"" || char === "'") quote = char;
      else if (char === "[") square += 1;
      else if (char === "]") square -= 1;
      else if (char === "{") curly += 1;
      else if (char === "}") curly -= 1;
      else if (char === "," && square === 0 && curly === 0) count += 1;
    }
    return count;
  }));
}

for (const field of ["left", "right", "amplitude", "wavelength"]) {
  add(`learningPatterns.p4.common.fields.${field}`);
}
for (const step of ["define", "sketch", "build", "test", "log", "improve"]) {
  add(`learningPatterns.p4.common.designSteps.${step}`);
}
for (const state of ["solid", "liquid", "gas"]) {
  add(`learningPatterns.p4.common.states.${state}`);
}
for (const season of ["winter", "spring", "summer", "autumn"]) {
  add(`learningPatterns.p4.common.seasons.${season}`);
}
for (const phase of [
  "new", "waxingCrescent", "firstQuarter", "waxingGibbous",
  "full", "waningGibbous", "lastQuarter", "waningCrescent",
]) {
  add(`learningPatterns.p4.common.phases.${phase}`);
}
for (const field of ["battery", "wire", "bulb", "gap", "switch", "buzzer"]) {
  add(`learningPatterns.p4.common.parts.${field}`);
}

function getPath(object, key) {
  return key.split(".").reduce((value, part) => value?.[part], object);
}

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

const missing = [];
const fragmentMismatches = [];
for (const locale of locales) {
  const catalog = JSON.parse(fs.readFileSync(path.join(root, `apps/web/messages/${locale}.json`), "utf8"));
  const fragment = JSON.parse(fs.readFileSync(path.join(root, `docs/subject-screens/P4/messages-fragments/${locale}.json`), "utf8"));
  for (const key of required) {
    if (typeof getPath(catalog, key) !== "string") missing.push(`${locale}: ${key}`);
  }
  if (!sameJson(catalog.learningPatterns?.p4, fragment.learningPatterns?.p4)) {
    fragmentMismatches.push(locale);
  }
}

if (missing.length || fragmentMismatches.length) {
  for (const item of missing) console.error(`Missing: ${item}`);
  for (const locale of fragmentMismatches) console.error(`Fragment differs from catalog: ${locale}`);
  process.exitCode = 1;
} else {
  const kindCount = new Set([...scenes.matchAll(/activity:\s*\{\s*kind:\s*"([^"]+)"/g)].map((item) => item[1])).size;
  console.log(`P4 i18n scan: ${sources.length} web files; ${literalReferences} literal and ${templateReferences} templated translation references; ${kindCount} kinds expanded to ${required.size} keys.`);
  console.log(`All ${locales.length} web catalogs contain every key; all ${locales.length} locale fragments exactly match the added P4 catalog subtree.`);
}
