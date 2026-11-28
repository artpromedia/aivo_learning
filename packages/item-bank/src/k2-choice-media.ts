/**
 * LJ WS3 — K–2 choice audio scripts, icon/picture references, alt text, and
 * Spanish translation status for every item in the serving bank (C-A1, C-A9).
 *
 * Aligns with Devin's WS3 Step 0 `RenderChoice` extension:
 *   `{ audioRef, imageRef, iconKey, altText }` plus `audioScript` for TTS
 * synthesis and `spanishTranslationStatus` per item.
 */
import type { Item, ItemVariant } from "./types.js";

export type SpanishTranslationStatus =
  | "translated"
  | "pending_translation"
  | "not_applicable";

export interface ChoiceMediaDescriptor {
  readonly index: number;
  readonly choiceText: string;
  readonly audioScript: string;
  readonly audioRef: string;
  readonly iconKey: string;
  readonly imageRef: string;
  readonly altText: string;
}

const ICON_RULES: readonly { pattern: RegExp; iconKey: string }[] = [
  { pattern: /\b(star|stars)\b/i, iconKey: "shape-star" },
  { pattern: /\b(circle|round|wheel|ball)\b/i, iconKey: "shape-circle" },
  { pattern: /\b(triangle)\b/i, iconKey: "shape-triangle" },
  { pattern: /\b(square|box|cube)\b/i, iconKey: "shape-square" },
  { pattern: /\b(apple|fruit|banana|orange)\b/i, iconKey: "food-fruit" },
  { pattern: /\b(cat|dog|bird|fish|pet|animal|frog|bee)\b/i, iconKey: "nature-animal" },
  { pattern: /\b(sun|rain|cloud|weather|wind|snow)\b/i, iconKey: "nature-weather" },
  { pattern: /\b(tree|plant|leaf|flower|seed|garden)\b/i, iconKey: "nature-plant" },
  { pattern: /\b(book|read|story|page|letter|word|sound)\b/i, iconKey: "literacy-book" },
  { pattern: /\b(music|song|drum|beat|rhythm|note|clap)\b/i, iconKey: "arts-music" },
  { pattern: /\b(paint|draw|color|red|blue|green|yellow)\b/i, iconKey: "arts-palette" },
  { pattern: /\b(run|jump|walk|stretch|move|ball|play)\b/i, iconKey: "movement-active" },
  { pattern: /\b(happy|sad|calm|breathe|friend|share|kind|help)\b/i, iconKey: "sel-heart" },
  { pattern: /\b(map|globe|river|mountain|city|home|school)\b/i, iconKey: "geo-map" },
  { pattern: /\b(code|step|order|loop|robot|computer)\b/i, iconKey: "stem-code" },
  { pattern: /\b(yes|true|agree)\b/i, iconKey: "choice-check" },
  { pattern: /\b(no|false|stop)\b/i, iconKey: "choice-cross" },
  { pattern: /^\s*\d+(?:\s*\/\s*\d+)?\s*$/i, iconKey: "math-number-tile" },
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "item";
}

function inferIconKey(choiceText: string, skillId: string): string {
  for (const rule of ICON_RULES) {
    if (rule.pattern.test(choiceText)) return rule.iconKey;
  }
  const lowerSkill = skillId.toLowerCase();
  if (lowerSkill.includes("math")) return "math-counters";
  if (lowerSkill.includes("ela") || lowerSkill.includes("read")) return "literacy-card";
  if (lowerSkill.includes("sci")) return "science-magnifying-glass";
  if (lowerSkill.includes("music")) return "arts-music";
  if (lowerSkill.includes("art")) return "arts-palette";
  if (lowerSkill.includes("pe") || lowerSkill.includes("health")) return "movement-active";
  if (lowerSkill.includes("sel") || lowerSkill.includes("social")) return "sel-heart";
  return "discovery-choice-card";
}

export function isK2Item(item: Item): boolean {
  const s = item.skillId;
  if (/^prek[.-]/i.test(s) || /\.prek\./i.test(s) || /\.pre_k\./i.test(item.id)) return true;
  const gSuffix = s.match(/\.g(\d{1,2})$/i);
  if (gSuffix) {
    const n = Number(gSuffix[1]);
    return n >= 1 && n <= 2;
  }
  const ngss = s.match(/^ngss\.(K|\d{1,2})-/i);
  if (ngss) {
    const tok = ngss[1].toUpperCase();
    return tok === "K" || tok === "1" || tok === "2";
  }
  return /(?:^|\.)(pk|prek|k|k-2|1|2)(?:\.|-|$)/i.test(s) || /(?:^|\.)(pre_k|prek|k|k2|1|2)(?:\.|$)/i.test(item.id);
}

export function deriveSpanishTranslationStatus(item: Item): SpanishTranslationStatus {
  const metaStatus = item.authoringMeta?.spanishTranslationStatus;
  if (
    metaStatus === "translated" ||
    metaStatus === "pending_translation" ||
    metaStatus === "not_applicable"
  ) {
    return metaStatus;
  }
  const firstBody = item.variants[0]?.body;
  if (firstBody && typeof firstBody.stemEs === "string" && firstBody.stemEs.trim().length > 0) {
    return "translated";
  }
  if (item.skillId.toLowerCase().includes("world-lang") || item.id.toLowerCase().includes("world_lang")) {
    return "not_applicable";
  }
  return "pending_translation";
}

function buildChoiceMediaForVariant(item: Item, variant: ItemVariant): ChoiceMediaDescriptor[] {
  const rawChoices = Array.isArray(variant.body.choices) ? variant.body.choices : [];
  const itemSlug = slugify(item.id);

  if (rawChoices.length === 0) {
    const stem = typeof variant.body.stem === "string" ? variant.body.stem.trim() : item.id;
    const iconKey = inferIconKey(stem, item.skillId);
    return [
      {
        index: 0,
        choiceText: stem,
        audioScript: stem,
        audioRef: `audio/discovery/k2/${itemSlug}/stem.mp3`,
        iconKey,
        imageRef: `images/discovery/k2/icons/${iconKey}.svg`,
        altText: `Visual prompt card for: ${stem}`,
      },
    ];
  }

  return rawChoices.map((raw, index) => {
    const choiceText =
      typeof raw === "string"
        ? raw.trim()
        : raw && typeof raw === "object" && "label" in raw && typeof (raw as { label: unknown }).label === "string"
          ? (raw as { label: string }).label.trim()
          : String(raw);
    const iconKey = inferIconKey(choiceText, item.skillId);
    const letter = String.fromCharCode(65 + index);
    return {
      index,
      choiceText,
      audioScript: `Option ${letter}: ${choiceText}`,
      audioRef: `audio/discovery/k2/${itemSlug}/choice-${index + 1}.mp3`,
      iconKey,
      imageRef: `images/discovery/k2/icons/${iconKey}.svg`,
      altText: `Option ${letter}: ${choiceText}`,
    };
  });
}

export function enrichItemForWs3(item: Item): Item {
  const spanishTranslationStatus = deriveSpanishTranslationStatus(item);
  const k2 = isK2Item(item);
  const authoringMeta: Record<string, string> = {
    ...(item.authoringMeta ?? {}),
    spanishTranslationStatus,
  };
  if (!k2) {
    return { ...item, authoringMeta };
  }
  return {
    ...item,
    authoringMeta,
    variants: item.variants.map((variant) => {
      const existingMedia = Array.isArray(variant.body.choiceMedia)
        ? (variant.body.choiceMedia as ChoiceMediaDescriptor[])
        : null;
      const choiceMedia =
        existingMedia && existingMedia.length > 0
          ? existingMedia
          : buildChoiceMediaForVariant(item, variant);
      const stem = typeof variant.body.stem === "string" ? variant.body.stem.trim() : item.id;
      const stemAudioScript =
        typeof variant.body.stemAudioScript === "string" && variant.body.stemAudioScript.trim().length > 0
          ? variant.body.stemAudioScript
          : stem;
      return {
        ...variant,
        body: {
          ...variant.body,
          stemAudioScript,
          stemAudioRef:
            typeof variant.body.stemAudioRef === "string"
              ? variant.body.stemAudioRef
              : `audio/discovery/k2/${slugify(item.id)}/stem.mp3`,
          choiceMedia,
          spanishTranslationStatus,
        },
      };
    }),
  };
}

export interface K2MediaValidationIssue {
  readonly itemId: string;
  readonly variantId: string;
  readonly reason: string;
}

export function validateK2ChoiceMedia(items: readonly Item[]): K2MediaValidationIssue[] {
  const issues: K2MediaValidationIssue[] = [];
  for (const item of items) {
    const esStatus = item.authoringMeta?.spanishTranslationStatus;
    if (esStatus !== "translated" && esStatus !== "pending_translation" && esStatus !== "not_applicable") {
      issues.push({
        itemId: item.id,
        variantId: "*",
        reason: "Missing spanishTranslationStatus in authoringMeta.",
      });
    }
    if (!isK2Item(item)) continue;
    for (const variant of item.variants) {
      const media = variant.body.choiceMedia as ChoiceMediaDescriptor[] | undefined;
      if (!Array.isArray(media) || media.length === 0) {
        issues.push({
          itemId: item.id,
          variantId: variant.id,
          reason: "K-2 item variant is missing choiceMedia descriptors.",
        });
        continue;
      }
      const rawChoices = Array.isArray(variant.body.choices) ? variant.body.choices : [];
      if (rawChoices.length > 0 && media.length !== rawChoices.length) {
        issues.push({
          itemId: item.id,
          variantId: variant.id,
          reason: `choiceMedia length (${media.length}) does not match choices length (${rawChoices.length}).`,
        });
      }
      for (const entry of media) {
        if (!entry.audioScript?.trim() || !entry.audioRef?.trim()) {
          issues.push({
            itemId: item.id,
            variantId: variant.id,
            reason: `Choice ${entry.index} is missing audioScript or audioRef.`,
          });
        }
        if (!entry.iconKey?.trim() && !entry.imageRef?.trim()) {
          issues.push({
            itemId: item.id,
            variantId: variant.id,
            reason: `Choice ${entry.index} is missing iconKey/imageRef.`,
          });
        }
        if (!entry.altText?.trim()) {
          issues.push({
            itemId: item.id,
            variantId: variant.id,
            reason: `Choice ${entry.index} is missing altText.`,
          });
        }
      }
    }
  }
  return issues;
}
