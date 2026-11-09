import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NAV_REGISTRY } from "../../../../packages/nav-registry/src/registry.ts";

/**
 * Badge wiring.
 *
 * The registry has always declared a `badgeSource` per destination and the
 * native shells rendered none of them; two of the five had no server counter
 * at all, so filling them would have meant deriving an "attention" or
 * "overdue" state on the device — the app asserting something the services
 * never said.
 *
 * Both halves are now real, and this pins the invariant so neither can rot:
 * every source the registry declares must be fetched by the provider, and any
 * source that genuinely has no counter must be listed in `UNSOURCED_BADGES`
 * rather than silently rendering nothing.
 */

const provider = readFileSync(new URL("../navigation/navBadges.tsx", import.meta.url), "utf8");

/** Sources the registry actually declares, deduped. */
const declared = [...new Set(NAV_REGISTRY.flatMap((d) => (d.badgeSource ? [d.badgeSource] : [])))].sort();

test("the registry declares the five known badge sources", () => {
  assert.deepEqual(declared, [
    "attention.count", "iep.tasks", "messages.unread", "notes.due", "notifications.unread",
  ]);
});

test("every declared source is either fetched or explicitly listed as unsourced", () => {
  // The provider's own declaration of what has no counter.
  const block = /UNSOURCED_BADGES: readonly BadgeSource\[\] = \[([^\]]*)\]/.exec(provider);
  assert.ok(block, "UNSOURCED_BADGES must remain declared, even when empty");
  const unsourced = [...block[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

  for (const source of declared) {
    const wired = provider.includes(`next["${source}"]`);
    const excused = unsourced.includes(source);
    assert.ok(
      wired || excused,
      `"${source}" is declared in the nav registry but is neither read by the badge ` +
        "provider nor listed in UNSOURCED_BADGES — it would render nothing with no record of why.",
    );
    assert.ok(!(wired && excused), `"${source}" is both wired and listed as unsourced`);
  }
});

test("the two counters that had no endpoint are now read from the server", () => {
  // The regression this guards: these were dark, and the tempting fix was to
  // count a list on the device. They must come from a service call.
  assert.match(provider, /api\.getTeacherAttentionCount\(\)/);
  assert.match(provider, /api\.getTherapistNotesDueCount\(\)/);
  assert.match(provider, /next\["attention\.count"\]/);
  assert.match(provider, /next\["notes\.due"\]/);
});

test("counter reads are scoped to the role that owns them", () => {
  // A parent has no attention count and a teacher has no brain-task inbox.
  // Firing them regardless would be a guaranteed 403 on every foreground.
  assert.match(provider, /authRole === "teacher" \? api\.getTeacherAttentionCount/);
  assert.match(provider, /authRole === "therapist" \? api\.getTherapistNotesDueCount/);
  assert.match(provider, /wantsTasks \? api\.listBrainTasks/);
});

test("a failed read leaves the badge absent rather than showing zero", () => {
  // Every assignment is guarded on the success envelope, and useNavBadge
  // returns null for anything non-positive — so a 500 shows no badge, never a
  // "0" that would state "nothing needs you".
  for (const guard of [
    /threads\?\.status === "success"/,
    /notifications\?\.status === "success"/,
    /tasks\?\.status === "success"/,
    /attention\?\.status === "success"/,
    /notesDue\?\.status === "success"/,
  ]) assert.match(provider, guard);
  assert.match(provider, /if \(typeof value !== "number" \|\| value <= 0\) return null;/);
});
