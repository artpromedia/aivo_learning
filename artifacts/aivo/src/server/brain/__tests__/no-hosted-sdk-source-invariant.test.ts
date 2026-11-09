/**
 * CC-06 — source invariant: the web Brain path carries NO hosted-provider SDK,
 * provider URL, provider credential, or model-runtime URL. A regression that
 * re-introduces `@anthropic-ai/sdk`, an OpenAI-compatible runtime call, or the
 * per-student adapter serving URL fails here (and in the repository-wide gate
 * scripts/check-no-hosted-sdk-imports.mjs).
 */
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const BRAIN_DIR = path.resolve(__dirname, "..");
const PERSONALIZATION = path.resolve(__dirname, "../../services/brain/personalization.ts");

const FORBIDDEN: { label: string; re: RegExp }[] = [
  { label: "hosted SDK import (@anthropic-ai/sdk)", re: /@anthropic-ai\/sdk/ },
  { label: "hosted SDK import (openai)", re: /from\s+["']openai["']|import\(\s*["']openai["']\s*\)|require\(\s*["']openai["']\s*\)/ },
  { label: "hosted SDK import (@google/generative-ai)", re: /@google\/generative-ai|@google\/genai/ },
  { label: "hosted runtime URL", re: /api\.anthropic\.com|api\.openai\.com|generativelanguage\.googleapis\.com/ },
  { label: "provider credential env", re: /ANTHROPIC_API_KEY|OPENAI_API_KEY|GEMINI_API_KEY/ },
  { label: "OpenAI-compatible model-runtime path", re: /\/v1\/chat\/completions|\/v1\/completions|\/v1\/embeddings/ },
  { label: "per-student adapter serving runtime", re: /LORA_SERVING_URL|LORA_SERVING_KEY/ },
];

function sourceFiles(): string[] {
  const out: string[] = [];
  for (const name of readdirSync(BRAIN_DIR)) {
    if (name.endsWith(".ts") && !name.endsWith(".test.ts")) out.push(path.join(BRAIN_DIR, name));
  }
  out.push(PERSONALIZATION);
  return out;
}

describe("web Brain path — no hosted SDK / provider URL / runtime URL", () => {
  it.each(sourceFiles().map((f) => [path.relative(process.cwd(), f), f]))("%s is clean", (_rel, abs) => {
    const src = readFileSync(abs, "utf8");
    for (const rule of FORBIDDEN) {
      // The rule label itself may legitimately appear inside THIS test's forbidden table only.
      expect(src, `${_rel} contains ${rule.label}`).not.toMatch(rule.re);
    }
  });

  it("llm.ts generates ONLY through the ai-svc client", () => {
    const src = readFileSync(path.join(BRAIN_DIR, "llm.ts"), "utf8");
    expect(src).toMatch(/from "\.\/aiSvcClient"/);
    expect(src).not.toMatch(/await import\(/);
    expect(src).not.toMatch(/ANTHROPIC_MODEL/);
  });

  it("personalization.ts no longer defines adapter serving resolution or a serving probe", () => {
    const src = readFileSync(PERSONALIZATION, "utf8");
    expect(src).not.toMatch(/export (async )?function (resolveAdapter|evaluateAdapterForServing)\b/);
    expect(src).not.toMatch(/export interface ResolvedAdapter\b/);
  });
});
