#!/usr/bin/env node
/**
 * Classifies all 1,689 distinct Kindergarten / K12-7 `step.supports` strings
 * documented in `docs/curriculum/k12-7/k-unimplemented-supports.md` into
 * bounded canonical client controls, instructional directions, adult
 * facilitation actions, physical/tactile materials, and evidence/construct
 * impact classes.
 *
 * Output:
 *   docs/curriculum/grade-level-teaching-2026-11/k-supports-classification.json
 *
 * Usage:
 *   node scripts/curriculum/classify-k-supports.mjs          # write
 *   node scripts/curriculum/classify-k-supports.mjs --check  # fail on drift
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const SOURCE_PATH = path.join(REPO_ROOT, "docs/curriculum/k12-7/k-unimplemented-supports.md");
const OUT_PATH = path.join(
  REPO_ROOT,
  "docs/curriculum/grade-level-teaching-2026-11/k-supports-classification.json",
);

/**
 * Ordered classification rules mapping phrasing variants down to a bounded
 * canonical control/action vocabulary for frontend (web/iOS/Android),
 * backend evidence classification, and adult facilitation.
 */
const RULES = [
  {
    canonicalControlKey: "read_aloud_or_audio_playback",
    deliveryTarget: "audio_read_aloud_control",
    constructImpact: "change_evidence_when_decoding_or_target",
    clientControlSpec: "Repeatable TTS / prerecorded audio trigger with scope tag (directions_only vs stimulus_or_choice) wired into audioExposedItemIds.",
    test: (s) =>
      /\b(spoken|read aloud|read-aloud|hear|audio|sound|voice|tts|replay|pronounc|chime|rhythm clip|tempo|volume|melody|tone|clap|beat|listen|speaker|narrat|say the|says the|whisper|sing|hiss)\b/i.test(
        s,
      ),
  },
  {
    canonicalControlKey: "aac_switch_or_gaze_response",
    deliveryTarget: "client_ui_control",
    constructImpact: "preserve_construct",
    clientControlSpec: "Keyboard, switch-scanning, gaze-target, AAC symbol board, or yes/no card input preserving identical item semantics.",
    test: (s) =>
      /\b(aac|switch|eye[- ]?gaze|gaze|word card to tap|picture card to tap|communication board|yes\/no|two[- ]?choice|tap or hand over|point at|pointing|gesture|sign|thumbs|nod)\b/i.test(
        s,
      ),
  },
  {
    canonicalControlKey: "adult_guided_facilitation_or_scribe",
    deliveryTarget: "adult_facilitation_action",
    constructImpact: "change_evidence_when_decoding_or_target",
    clientControlSpec: "Adult-facing facilitation card (outside learner DOM) distinguishing adult model, adult scribe, and prompted observation.",
    test: (s) =>
      /\b(adult|parent|caregiver|teacher|partner|helper|co-learn|scribe|hand-over-hand|hand over hand|placed by the adult|with an adult|model first|models)\b/i.test(
        s,
      ),
  },
  {
    canonicalControlKey: "scoring_tolerance_or_credit_rule",
    deliveryTarget: "instructional_direction",
    constructImpact: "alternate_measurement_needed",
    clientControlSpec: "Server-side scoring accommodation or rubric tolerance rule (approximation accepted, untimed, partial credit, or observational record).",
    test: (s) =>
      /\b(accepted|full credit|approximation|untimed|no timer|no speed|own pace|counts as|credit|retry|retries|try again|bounce back|shake and stay|gentle|errorless)\b/i.test(
        s,
      ),
  },
  {
    canonicalControlKey: "physical_tactile_or_classroom_material",
    deliveryTarget: "physical_tactile_material",
    constructImpact: "preserve_construct",
    clientControlSpec: "Off-screen manipulative / sensory kit notice for adult preparation alongside equivalent on-screen accessible alternative.",
    test: (s) =>
      /\b(paper|pencil|crayon|marker|chalk|clay|dough|yarn|pipe[- ]?cleaner|foam|cloth|toy|block|counter|cup|spoon|tray|cardboard|sticker|scissors|tape|mirror|bean|cube|bead|index card|card strip|flap|table|floor|mat|ball|scarf|bucket|box|kit|real[- ]?object|tactile|textured|braille|sandpaper|raised[- ]?line|magnet)\b/i.test(
        s,
      ),
  },
  {
    canonicalControlKey: "worked_example_or_model_replay",
    deliveryTarget: "client_ui_control",
    constructImpact: "change_evidence_when_decoding_or_target",
    clientControlSpec: "Worked-example toggle / model replay button; viewing during an independent check marks item exposed and routes to reserve form.",
    test: (s) => /\b(worked example|example shown|demo|demonstrat|model|re-?watch|preview|step-by-step|guided first)\b/i.test(s),
  },
  {
    canonicalControlKey: "visual_zoom_contrast_or_layout_cue",
    deliveryTarget: "client_ui_control",
    constructImpact: "preserve_construct",
    clientControlSpec: "Zoomable media/map viewport, large-print/high-contrast toggle, line-focus mask, highlight pulse, or reduced visual clutter.",
    test: (s) =>
      /\b(zoom|large[- ]?print|enlarg|big|contrast|highlight|pulse|glow|arrow|color[- ]?cod|colour[- ]?cod|badge|icon|picture|photo|visual|diagram|map|timeline|grid|line under|cover card|focus|one at a time|chunk|card|frame|strip|dot|bar|number line|ten[- ]?frame|chart|label)\b/i.test(
        s,
      ),
  },
  {
    canonicalControlKey: "pacing_break_and_routine_cue",
    deliveryTarget: "client_ui_control",
    constructImpact: "preserve_construct",
    clientControlSpec: "Pause/break control, visual turn/finished routine indicator, and chunked step progress bar with durable resume.",
    test: (s) => /\b(routine|finished|break|pause|calm|breath|wait|your[- ]?turn|turn[- ]?taking|first|next|then|step|order|sequence|timer[- ]?free|check[- ]?in)\b/i.test(s),
  },
  {
    canonicalControlKey: "verbal_or_symbolic_scaffold_prompt",
    deliveryTarget: "instructional_direction",
    constructImpact: "preserve_construct",
    clientControlSpec: "Answer-neutral instructional cue, glossary/word-bank reminder, or strategy prompt stripped of answer keys on checks.",
    test: () => true,
  },
];

export function parseUnimplementedSupportsMarkdown(markdown) {
  const rows = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.startsWith("| ")) continue;
    if (line.startsWith("| Support string |")) continue;
    // Split on " | " expecting exactly two columns (escaped pipes handled cleanly)
    const trimmed = line.slice(2, line.endsWith(" |") ? -2 : undefined);
    const sep = trimmed.lastIndexOf(" | ");
    if (sep < 0) continue;
    const supportString = trimmed.slice(0, sep).trim();
    const packsRaw = trimmed.slice(sep + 3).trim();
    const packs = [...packsRaw.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    rows.push({ supportString, packs });
  }
  return rows;
}

export function classifySupportString(supportString, packs) {
  const matched = RULES.find((r) => r.test(supportString));
  const implementedInCurrentKClient =
    /\bhear\b/i.test(supportString) && /\blabel\b/i.test(supportString)
      ? true
      : /\badult says (the )?sounds?\b/i.test(supportString);
  const readingOrDecodingPack = packs.some((p) => /^(ela|reading|speech)-/i.test(p));
  let constructImpact = matched.constructImpact;
  if (constructImpact === "change_evidence_when_decoding_or_target" && !readingOrDecodingPack && matched.canonicalControlKey === "read_aloud_or_audio_playback") {
    constructImpact = "preserve_construct";
  }
  return {
    supportString,
    packs,
    packCount: packs.length,
    canonicalControlKey: matched.canonicalControlKey,
    deliveryTarget: matched.deliveryTarget,
    constructImpact,
    implementedInCurrentKClient,
  };
}

export function buildKSupportsClassification(repoRoot = REPO_ROOT) {
  const srcPath = path.join(repoRoot, "docs/curriculum/k12-7/k-unimplemented-supports.md");
  const raw = readFileSync(srcPath, "utf8");
  const sourceSha256 = createHash("sha256").update(raw).digest("hex");
  const parsed = parseUnimplementedSupportsMarkdown(raw);
  const items = parsed.map(({ supportString, packs }) => classifySupportString(supportString, packs));

  const byCanonicalControl = {};
  const byDeliveryTarget = {};
  const byConstructImpact = {};
  const uniquePacks = new Set();
  for (const item of items) {
    byCanonicalControl[item.canonicalControlKey] = (byCanonicalControl[item.canonicalControlKey] ?? 0) + 1;
    byDeliveryTarget[item.deliveryTarget] = (byDeliveryTarget[item.deliveryTarget] ?? 0) + 1;
    byConstructImpact[item.constructImpact] = (byConstructImpact[item.constructImpact] ?? 0) + 1;
    for (const p of item.packs) uniquePacks.add(p);
  }

  return {
    schema: "aivo.k-supports-classification/1",
    sourceFile: "docs/curriculum/k12-7/k-unimplemented-supports.md",
    sourceSha256,
    totals: {
      distinctSupportStrings: items.length,
      distinctPacks: uniquePacks.size,
      canonicalControlBuckets: Object.keys(byCanonicalControl).length,
      currentlyImplementedInKClient: items.filter((i) => i.implementedInCurrentKClient).length,
      awaitingClientOrAdultWiring: items.filter((i) => !i.implementedInCurrentKClient).length,
    },
    byDeliveryTarget,
    byConstructImpact,
    byCanonicalControl,
    canonicalControlSpecs: RULES.map((r) => ({
      canonicalControlKey: r.canonicalControlKey,
      deliveryTarget: r.deliveryTarget,
      defaultConstructImpact: r.constructImpact,
      clientControlSpec: r.clientControlSpec,
    })),
    entries: items,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = buildKSupportsClassification(REPO_ROOT);
  const serialized = `${JSON.stringify(report, null, 2)}\n`;
  if (process.argv.includes("--check")) {
    const existing = readFileSync(OUT_PATH, "utf8");
    if (existing !== serialized) {
      console.error("k-supports-classification.json is out of date. Run: node scripts/curriculum/classify-k-supports.mjs");
      process.exit(1);
    }
    console.log(
      `k-supports-classification.json fresh (${report.totals.distinctSupportStrings} strings across ${report.totals.distinctPacks} packs -> ${report.totals.canonicalControlBuckets} canonical controls).`,
    );
  } else {
    mkdirSync(path.dirname(OUT_PATH), { recursive: true });
    writeFileSync(OUT_PATH, serialized, "utf8");
    console.log(
      `Wrote ${OUT_PATH} (${report.totals.distinctSupportStrings} strings across ${report.totals.distinctPacks} packs -> ${report.totals.canonicalControlBuckets} canonical controls).`,
    );
  }
}
