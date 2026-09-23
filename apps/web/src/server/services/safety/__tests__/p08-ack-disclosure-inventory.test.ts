/**
 * P08 — the inventory of every path that discloses a safety notice to its
 * recipient or changes its acknowledgement, kept honest.
 *
 * P08 closed the revocation window by making each of those paths decide on a
 * current canonical answer (authority.ts, NO PROCESS CACHE). That guarantee
 * is only as good as the list of paths it covers, so this suite fails when
 * the list changes without review:
 *   - exactly ONE statement in the web app writes a safety_notifications
 *     acknowledgement, inside acknowledgeSafetyNoticeForRecipient, and only
 *     after that function has resolved the caller's current authority (the
 *     unguarded system-side `acknowledgeSafetyNotification(db, tenantId, id)`
 *     is gone and must stay gone);
 *   - the notice loader is used by the notice page only, and the recipient
 *     acknowledge by the ack route only — no server action, BFF handler or
 *     other route reaches either;
 *   - the authority module holds no module-level mutable state (no process
 *     cache can come back unnoticed).
 * The behaviour of those paths across two replicas is pinned by
 * app/safety/notice/[reviewId]/__tests__/p08-revocation-two-replicas.test.tsx.
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const WEB_SRC = path.join(process.cwd(), "src");
const rel = (abs: string) => path.relative(process.cwd(), abs).split(path.sep).join("/");

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "node_modules") continue;
      sourceFiles(abs, out);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      out.push(abs);
    }
  }
  return out;
}

const files = sourceFiles(WEB_SRC).map((abs) => ({ file: rel(abs), text: fs.readFileSync(abs, "utf8") }));
const DELIVERY = "src/server/services/safety/delivery.ts";
const AUTHORITY = "src/server/services/safety/authority.ts";

describe("P08 inventory — acknowledgement writers", () => {
  it("exactly one statement writes a safety acknowledgement, and it runs after a current-authority decision in the recipient's own acknowledge", () => {
    const writers: Array<{ file: string; index: number }> = [];
    for (const { file, text } of files) {
      if (!/safetyNotifications|safety_notifications/.test(text)) continue;
      for (const m of text.matchAll(/\.set\(\{[\s\S]*?\}\)/g)) {
        if (/status:\s*"acknowledged"|acknowledgedAt:/.test(m[0])) writers.push({ file, index: m.index ?? -1 });
      }
    }
    expect(writers.map((w) => w.file)).toEqual([DELIVERY]);

    const delivery = files.find((f) => f.file === DELIVERY)!.text;
    const start = delivery.indexOf("export async function acknowledgeSafetyNoticeForRecipient(");
    expect(start).toBeGreaterThan(-1);
    const end = delivery.indexOf("\nexport ", start + 1);
    const body = delivery.slice(start, end === -1 ? undefined : end);
    const [writer] = writers;
    expect(writer.index).toBeGreaterThan(start);
    expect(end === -1 || writer.index < end).toBe(true);
    // Inside that function the authority decision comes first and a refusal returns before the write.
    const decide = body.indexOf("await resolveSafetyAuthority(");
    const refuse = body.indexOf("if (!authority.authorized)");
    const write = body.indexOf(".set({");
    expect(decide).toBeGreaterThan(-1);
    expect(refuse).toBeGreaterThan(decide);
    expect(write).toBeGreaterThan(refuse);
  });

  it("the delivery module exports no acknowledge that skips the authority decision", async () => {
    const delivery: Record<string, unknown> = await import("../delivery");
    expect(Object.keys(delivery).filter((k) => /^acknowledge/i.test(k) && typeof delivery[k] === "function").sort()).toEqual([
      "acknowledgeSafetyNoticeForRecipient",
      "acknowledgeSafetyNotificationsForRecipient",
    ]);
  });
});

describe("P08 inventory — disclosure and mutation surfaces", () => {
  /** Files that import any of `names` from a module whose specifier matches `from`, statically or dynamically. */
  function importersOf(from: RegExp, names: RegExp): string[] {
    const out: string[] = [];
    for (const { file, text } of files) {
      let hit = false;
      for (const m of text.matchAll(/import\s*(type\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
        if (!m[1] && from.test(m[3]) && names.test(m[2])) hit = true;
      }
      for (const m of text.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) {
        if (from.test(m[1]) && names.test(text)) hit = true;
      }
      if (hit) out.push(file);
    }
    return out.sort();
  }

  it("the notice loader is reached from the notice page only", () => {
    expect(importersOf(/(safety\/notice\/\[reviewId\]\/load|^\.\/load)$/, /\bloadSafetyNotice(View)?\b/)).toEqual(["src/app/safety/notice/[reviewId]/page.tsx"]);
  });

  it("the recipient acknowledge is reached from POST /api/safety/notice/:reviewId/ack only", () => {
    expect(importersOf(/(services\/safety\/delivery|^\.\.?\/delivery)$/, /\backnowledgeSafetyNot\w*ForRecipient\b/)).toEqual([
      "src/app/api/safety/notice/[reviewId]/ack/route.ts",
    ]);
  });

  it("no server action touches the safety notice or its acknowledgement", () => {
    const actions = files.filter(({ text }) => /^\s*["']use server["']/m.test(text));
    const offenders = actions.filter(({ text }) => /services\/safety\/|safety\/notice/.test(text)).map((f) => f.file);
    expect(offenders).toEqual([]);
  });
});

describe("P08 inventory — the authority module keeps no process state", () => {
  it("authority.ts declares no module-level mutable state (no cache, no in-flight map, no counters)", () => {
    const text = files.find((f) => f.file === AUTHORITY)!.text;
    expect(text).not.toMatch(/^(let|var)\s/m);
    expect(text).not.toMatch(/^(export\s+)?const\s+\w+\s*(:[^=]+)?=\s*new\s+(Map|Set|WeakMap|WeakRef)\b/m);
  });
});
