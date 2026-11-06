import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Mobile agent experience, source contracts (Design: AIVO Learner Shell
 * spec §2, typed action states + confirm-first offers; §10 every actionable
 * control reachable). Same file-reading style-contract pattern as
 * lesson-chrome.test.ts: these pin the structural wiring a component test
 * can't cheaply reach, that TutorStage really consumes ALL FOUR agent hook
 * fields (an offer must never dangle into decline-by-silence again), that
 * the confirmed end-early lands the learner back home through the EXISTING
 * exit path, and the honesty/size floors on the new surfaces.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

test("TutorStage consumes all four agent hook fields — nothing dangles", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  for (const field of ["agentStatus", "agentSay", "agentBreakOffer", "agentEndEarlyOffer"]) {
    assert.match(stage, new RegExp(`session\\.${field}`), `TutorStage must consume session.${field}`);
  }
});

test("TutorStage wires all four offer answers to the hook's actions", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // Accept = the hook's EXISTING break flow; declines are the hook's honored
  // no-re-offer paths.
  assert.match(stage, /session\.acceptAgentBreak/);
  assert.match(stage, /session\.declineAgentBreak/);
  assert.match(stage, /session\.declineAgentEndEarly/);
  // End-early confirm runs the EXISTING save-and-exit path (exitAndSave →
  // home) in the SAME handler, the learner never stays on a stale stage.
  assert.match(stage, /session\.confirmAgentEndEarly\(\); exitAndSave\(\);/);
});

test("TutorStage renders the status line after the roadmap and keeps the say bubble in the stable main slot", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  // Status line sits in the chrome column right after the W2 roadmap row.
  const roadmapIdx = stage.indexOf('<StageRoadmap variant="top" stageIndex={session.stageIndex}');
  const statusIdx = stage.indexOf("<AgentStatusLine status={session.agentStatus} />");
  assert.ok(roadmapIdx > -1 && statusIdx > roadmapIdx, "AgentStatusLine must render after the roadmap row");
  // Say bubble: full utterance channel, read aloud through the
  // accommodation-aware path, mounted for every non-welcome step kind.
  assert.match(stage, /<AgentSayBubble text=\{session\.agentSay\} tutor=\{shellTutor\} onSpeak=\{\(line\) => session\.readAloud\(line\)\} \/>/);
  assert.match(stage, /const sayBubble = session\.step\.kind !== "welcome" \?/);
  // The main slot keeps the bubble before the responsive aside and overlays.
  const mainSlotIdx = stage.indexOf('<View key="main"');
  const sayBubbleIdx = stage.indexOf("{sayBubble}", mainSlotIdx);
  const asideSlotIdx = stage.indexOf('<View key="aside"', mainSlotIdx);
  const chatIdx = stage.indexOf("{chat}", asideSlotIdx);
  const offerSheetIdx = stage.indexOf("{offerSheet}", chatIdx);
  assert.ok(
    mainSlotIdx > -1 &&
      mainSlotIdx < sayBubbleIdx &&
      sayBubbleIdx < asideSlotIdx &&
      asideSlotIdx < chatIdx &&
      chatIdx < offerSheetIdx,
    "say bubble must stay in the main slot before the responsive aside and overlays",
  );
});

test("AgentOfferSheet: keep-going is the default — hardware back declines, never accepts", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.match(shell, /onRequestClose=\{onKeepGoing\}/);
  // The scrim (leave-without-choosing) declines too, and stays scannable.
  assert.match(shell, /<ScanTarget onActivate=\{onKeepGoing\} label=\{keepLabel\} radius=\{0\} style=\{\{ flex: 1 \}\}>/);
  // Platform a11y focus lands on "Keep going" on open (RecoveryCard pattern).
  assert.match(shell, /findNodeHandle\(keepRef\.current\)/);
  assert.match(shell, /setAccessibilityFocus\?\.\(node\)/);
});

test("AgentOfferSheet: 56px button floor, safe-area padding, reduced-motion fade, in-modal scan bar", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.match(shell, /offerAcceptBtn: \{ minHeight: 56/);
  assert.match(shell, /offerKeepBtn: \{ minHeight: 56/);
  // Safe-area padded bottom sheet (null-safe insets, the SupportFabSlot pattern).
  assert.match(shell, /paddingBottom: Math\.max\(insets\?\.bottom \?\? 0, 26\)/);
  // Reduced motion (render profile OR the OS signal): slide-up becomes fade.
  assert.match(shell, /animationType=\{fade \? "fade" : "slide"\}/);
  assert.match(shell, /const fade = Boolean\(reducedMotion\) \|\| osReduced;/);
  // The Modal window occludes the root scan bar, the sheet hosts its own.
  // lessonShell.tsx carries ONE in-modal hoist (the agent offer sheet);
  // lessonShellW2.tsx carries TWO (the W2 Support sheet and the D1
  // response-method sheet) and the chat sheet's lives in LessonChat.tsx.
  const hoists = shell.match(/<ScanControlBar inline \/>/g) ?? [];
  assert.equal(hoists.length, 1, "the agent offer sheet must host its own inline ScanControlBar");
  const shellW2 = read("apps/mobile/src/components/lessonShellW2.tsx");
  const w2Hoists = shellW2.match(/<ScanControlBar inline \/>/g) ?? [];
  assert.equal(w2Hoists.length, 2, "the Support sheet AND the response-method sheet must each host an inline ScanControlBar");
});

test("AgentStatusLine: approved sentences only, ~4s, single polite channel, never a spinner", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  // The status registry is the closed vocabulary from @aivo/lesson-shell
  // (its client entry since BK-F1), no local copy of provider text, no
  // renamed action kinds.
  assert.match(shell, /AGENT_ACTION_STATUS_KEYS, type AgentStatusActionKind \} from "@aivo\/lesson-shell\/client"/);
  assert.match(shell, /export const AGENT_STATUS_VISIBLE_MS = 4000;/);
  // One polite channel per platform: Android live region + the iOS announce
  // util (the RecoveryCard/StateKit pattern), no double announce.
  assert.match(shell, /accessibilityLiveRegion="polite" accessibilityRole="text" testID="agent-status-line"/);
  assert.match(shell, /Platform\.OS === "ios"\) AccessibilityInfo\.announceForAccessibility/);
  // Never a spinner anywhere in the shell renderers.
  assert.ok(!shell.includes("ActivityIndicator"), "lessonShell must not render spinners");
  // No provider/model names in learner copy (house law).
  for (const banned of ["OpenAI", "GPT", "Claude", "Anthropic", "Gemini"]) {
    assert.ok(!shell.includes(banned), `lessonShell must not name the provider "${banned}"`);
  }
});

test("AgentSayBubble: complete tutor-prefixed text, internal scroll, scan-reachable", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  // Complete text, no truncation on the utterance line.
  const bubble = shell.slice(shell.indexOf("export function AgentSayBubble"), shell.indexOf("export function AgentOfferSheet"));
  assert.ok(!bubble.includes("numberOfLines"), "the say utterance must never be truncated");
  // Long text scrolls INSIDE the bubble (~3 lines visible).
  assert.match(bubble, /<ScrollView style=\{s\.sayScroll\} nestedScrollEnabled>/);
  assert.match(shell, /sayScroll: \{ maxHeight: 62 \}/);
  // Reachable by the scan bar; activation reads the line aloud (a real
  // behavior, no dead control).
  assert.match(bubble, /<ScanTarget onActivate=\{sayAloud\}/);
});

test("offer copy comes from the SAME learner.lesson.agent.* catalog keys web reads (all 10 locales)", () => {
  const shell = read("apps/mobile/src/components/lessonShell.tsx");
  assert.match(shell, /useTranslations\("learner\.lesson\.agent"\)/);
  for (const key of ["breakOfferTitle", "breakOfferYes", "breakOfferKeep", "endEarlyTitle", "endEarlyBody", "endEarlyFinish", "endEarlyKeep", "sayPrefix"]) {
    assert.ok(shell.includes(`"${key}"`), `lessonShell must read the shared agent key ${key}`);
  }
  // And every locale catalog really carries the block (mobile reads the same
  // files as web, a missing translation would fall back silently).
  for (const locale of ["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt", "zh"]) {
    const catalog = JSON.parse(read(`apps/web/messages/${locale}.json`)) as {
      learner?: { lesson?: { agent?: Record<string, string> } };
    };
    const agent = catalog.learner?.lesson?.agent ?? {};
    for (const key of ["breakOfferTitle", "breakOfferYes", "breakOfferKeep", "endEarlyTitle", "endEarlyBody", "endEarlyFinish", "endEarlyKeep", "sayPrefix"]) {
      assert.ok(typeof agent[key] === "string" && agent[key].length > 0, `${locale}.json missing learner.lesson.agent.${key}`);
    }
  }
});
