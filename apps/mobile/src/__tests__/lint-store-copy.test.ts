import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
// @ts-expect-error — plain .mjs module, resolved at runtime by the node runner
import { checkStoreCopy, parseStoreCopy } from "../../scripts/lint-store-copy.mjs";

const description = "AIVO Pro (USD $119.00/learner/month) AIVO Premium (USD $149.99/learner/month) 30-day family trial renew automatically aivolearning.com/terms aivolearning.com/privacy";
const block = (text: string) => `\n\n\`\`\`\n${text}\n\`\`\`\n`;
const apple = (copy = "Calm lessons") => `# Listing\nGuardrails: Focus Android diagnostic kids app\n**Name (30 max):** AIVO\n**Subtitle (30 max):** Learning\n**Keywords (100 max):**${block("learning")}\n## Promotional text (170 max)${block(copy)}\n## Description (4,000 max)${block(description)}\n## What's New (current)${block("Updates")}\n## What's New (previous)${block("More updates")}`;
const play = (copy = "Calm lessons") => `# Listing\n**App name (30 characters max)**\n\nAIVO\n\n**Short description (80 characters max)**\n\n${copy}\n\n**Full description (4,000 characters max)**\n\nLessons\n\n## Listing fields\nFocus Android diagnostic kids app\n## Initial release notes\n\nUpdates\n\n## Release notes — resubmission\n\nMore updates`;

test("approved phrases and wrapped phrases pass; non-copy prose is ignored", () => {
  for (const phrase of ["never infers emotions or diagnoses", "never infers emotions\nor diagnoses", "anonymous crash diagnostics", "anonymous crash\ndiagnostics"]) {
    assert.equal(checkStoreCopy(apple(phrase), play(phrase)).passed, true, phrase);
  }
  assert.equal(checkStoreCopy(apple(), play("Android and Google Play")).passed, true);
});

test("forbidden substrings and whitespace-normalized phrases fail", () => {
  for (const phrase of ["diagnoses", "diagnoses ADHD", "diagnostic", "diagnostic tool", "crash diagnostics", "infers diagnoses", "Focus", "focus sessions", "Focus & devices", "Focus\n& devices", "kids app", "kids\napp", "parental control app", "locks any device"]) {
    assert.equal(checkStoreCopy(apple(phrase), play()).passed, false, phrase);
    assert.equal(checkStoreCopy(apple(), play(phrase)).passed, false, phrase);
  }
  for (const phrase of ["Android", "Google Play", "Google\nPlay"]) assert.equal(checkStoreCopy(apple(phrase), play()).passed, false, phrase);
});

test("each field accepts its exact code-point limit and rejects one extra", () => {
  const baseApple = apple();
  const basePlay = play();
  for (const field of parseStoreCopy(baseApple, basePlay)) {
    for (const extra of [0, 1]) {
      const prefix = field.field === "Description" ? `${description}\n` : "";
      const value = prefix + "😀".repeat(field.limit + extra - [...prefix].length);
      const a = field.store === "Apple" ? baseApple.replace(field.text, value) : baseApple;
      const p = field.store === "Play" ? basePlay.replace(field.text, value) : basePlay;
      assert.equal(checkStoreCopy(a, p).passed, extra === 0, `${field.store} ${field.field} +${extra}`);
    }
  }
});

test("missing fields, absent fences and required tokens fail closed", () => {
  assert.equal(checkStoreCopy("", "").passed, false);
  assert.equal(checkStoreCopy(apple().replace("**Subtitle (30 max):** Learning", ""), play()).passed, false);
  assert.equal(checkStoreCopy(apple().replace(block("learning"), "\nlearning\n"), play()).passed, false);
  for (const token of ["AIVO Pro (USD $119.00/learner/month)", "AIVO Premium (USD $149.99/learner/month)", "30-day family trial", "renew automatically", "aivolearning.com/terms", "aivolearning.com/privacy"]) {
    assert.equal(checkStoreCopy(apple().replace(token, ""), play()).passed, false, token);
  }
});

test("hard line wraps count and only boundary blank lines are trimmed", () => {
  const result = checkStoreCopy(apple("\n  a\nb  \n"), play());
  assert.equal(result.fields.find((f: { field: string }) => f.field === "Promotional text").text, "  a\nb  ");
});

test("real repository listing copy passes", () => {
  const result = checkStoreCopy(readFileSync(new URL("../../store/appstore/LISTING.md", import.meta.url), "utf8"), readFileSync(new URL("../../store/playstore/LISTING.md", import.meta.url), "utf8"));
  assert.equal(result.passed, true, result.lines.join("\n"));
});
