/**
 * B05 (G-096) — a template whose CTA URL is missing omits the CTA instead of
 * rendering a dead `href="#"`, and logs `template_missing_cta_url` with the
 * template name only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { AVAILABLE_TEMPLATES, renderKnownTemplate, renderTemplate } from "../src/lib/templates.js";

const DEAD_LINK = /href=["']#["']|href=["']\s*["']/;

test("welcome without dashboardUrl renders no href=\"#\" and no dashboard button", () => {
  const r = renderTemplate("welcome", { name: "Ada" });
  assert.ok(!DEAD_LINK.test(r.html), "no dead link");
  assert.ok(!r.html.includes("Go to Dashboard"), "CTA omitted");
  assert.ok(r.html.includes("Welcome to AIVO, Ada!"), "the rest of the email still renders");
});

test("welcome with dashboardUrl keeps its CTA", () => {
  const r = renderTemplate("welcome", { name: "Ada", dashboardUrl: "https://app.example.test/parent" });
  assert.ok(r.html.includes('href="https://app.example.test/parent"'));
  assert.ok(r.html.includes("Go to Dashboard"));
});

test("no known template renders a dead link with empty data, or with the old '#' placeholder", () => {
  const ids = AVAILABLE_TEMPLATES.map((t) => t.id).concat(["curriculum_update"]);
  const placeholderData: Record<string, unknown> = {};
  for (const k of [
    "dashboardUrl", "acceptUrl", "actionUrl", "resetUrl", "verifyUrl", "sessionUrl", "iepUrl", "reviewUrl",
    "inviteUrl", "renewalUrl", "manageBillingLink", "upgradeLink", "contributeUrl", "loginUrl", "url",
    "contributionsUrl", "unsubscribeUrl", "hostedInvoiceUrl",
  ]) {
    placeholderData[k] = "#";
  }
  for (const id of ids) {
    for (const data of [{}, placeholderData]) {
      const r = renderKnownTemplate(id, data);
      assert.ok(r, `${id} is a known template`);
      assert.ok(!DEAD_LINK.test(r!.html), `${id} renders a dead link`);
      assert.ok(!/: #(\s|$|\.)/.test(r!.text), `${id} text part points at "#"`);
    }
  }
});

test("a missing CTA logs template_missing_cta_url with the template name and no recipient", () => {
  const here = fileURLToPath(new URL("..", import.meta.url));
  const script = `
    const { renderTemplate } = await import("./src/lib/templates.ts");
    renderTemplate("password_reset", { email: "someone@example.test" });
  `;
  const out = execFileSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], {
    cwd: here,
    encoding: "utf8",
    env: { ...process.env, LOG_LEVEL: "warn" },
  });
  const line = out.split("\n").find((l) => l.includes("template_missing_cta_url"));
  assert.ok(line, out);
  const entry = JSON.parse(line!);
  assert.equal(entry.template, "password_reset");
  assert.equal(entry.level, "warn");
  assert.ok(!line!.includes("someone@example.test"));
});
