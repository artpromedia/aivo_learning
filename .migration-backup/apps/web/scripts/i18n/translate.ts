import Anthropic from "@anthropic-ai/sdk";
import { DO_NOT_TRANSLATE, PROPER_NOUNS } from "./glossary";
import { LOCALE_ENGLISH_NAMES, LOCALE_ENDONYMS } from "./config";

/**
 * The only impure module: it calls Claude. Prompt building and response parsing are pure
 * and unit-tested; the network call is a thin wrapper so the rest of the pipeline (delta,
 * validation, merge) is fully testable offline.
 */
export type Entry = { key: string; source: string };

export function buildSystemPrompt(locale: string): string {
  const name = LOCALE_ENGLISH_NAMES[locale] ?? locale;
  const endonym = LOCALE_ENDONYMS[locale] ?? locale;
  return [
    `You are an expert software localizer for AIVO Learning, an AI tutoring product for`,
    `neurodiverse K-12 learners and their families. Translate UI strings from English into`,
    `${name} (${endonym}).`,
    ``,
    `RULES — follow every one exactly:`,
    `1. Return ONLY a JSON object mapping each input key to its translated string. No prose, no code fences.`,
    `2. Translate the VALUES only — never translate or alter the keys.`,
    `3. Preserve ICU MessageFormat EXACTLY. Placeholders such as {name}, {role}, {step}, {total},`,
    `   {ref}, {tutor}, {count}, and plural/select blocks like {count, plural, one {…} other {…}}`,
    `   must keep their variable names and ICU keywords (plural, select, one, other, #) verbatim.`,
    `   Translate only the human-readable text inside them. Keep any <tags> intact.`,
    `4. Keep these terms verbatim — do NOT translate: ${DO_NOT_TRANSLATE.join(", ")}.`,
    `5. Keep these product/character names as-is when they appear as names: ${PROPER_NOUNS.join(", ")}.`,
    `6. Preserve emoji, punctuation, and any leading/trailing whitespace.`,
    `7. Register by namespace: "learner.*" keys are read by children — warm, simple, encouraging,`,
    `   low reading level. "parent.*"/"teacher.*"/"therapist.*"/"caregiver.*" address adults — clear and respectful.`,
    `8. Use natural, idiomatic ${name}; match the length and tone of the source.`,
  ].join("\n");
}

export function buildUserPayload(entries: Entry[]): string {
  const obj: Record<string, string> = {};
  for (const e of entries) obj[e.key] = e.source;
  return [
    `Translate the values of this JSON object. Return a JSON object with the SAME keys:`,
    ``,
    JSON.stringify(obj, null, 2),
  ].join("\n");
}

/** Tolerant extraction — strips accidental code fences / surrounding prose. */
export function parseModelJson(text: string): Record<string, string> {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) throw new Error("no JSON object in model response");
  const parsed = JSON.parse(t.slice(start, end + 1)) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsed)) if (typeof v === "string") out[k] = v;
  return out;
}

export type TranslateDeps = { client: Anthropic; model: string };

/** Translate one chunk of entries. Returns key → candidate (unvalidated). */
export async function translateChunk(
  deps: TranslateDeps,
  locale: string,
  entries: Entry[],
): Promise<Record<string, string>> {
  const message = await deps.client.messages.create({
    model: deps.model,
    max_tokens: 8192,
    system: buildSystemPrompt(locale),
    messages: [{ role: "user", content: buildUserPayload(entries) }],
  });
  const text = message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
  return parseModelJson(text);
}

export function makeClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set — required to run machine translation.");
  return new Anthropic({ apiKey });
}
