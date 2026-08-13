/**
 * Agent-action status language (design: AIVO Learner Shell spec §2 — typed
 * action states). Pins:
 *  - the status-key map is TOTAL over the closed 8-action vocabulary, in
 *    lockstep with @aivo/tutor-sdk AGENT_ACTION_KINDS (imported from the SDK
 *    source, since this package deliberately does not depend on the SDK);
 *  - the approved English copy verbatim (the catalog mirror is pinned on the
 *    apps/web side against messages/en.json);
 *  - `say` is the ONLY status-less action: its full utterance is the status.
 */
import { describe, expect, it } from "vitest";
import {
  AGENT_ACTION_STATUS_EN,
  AGENT_ACTION_STATUS_KEYS,
  AGENT_STATUS_ACTION_KINDS,
} from "../src/agent-status.js";
import { AGENT_ACTION_KINDS } from "../../tutor-sdk/src/agent-policy.js";

describe("agent-status action vocabulary", () => {
  it("stays in lockstep with @aivo/tutor-sdk AGENT_ACTION_KINDS (closed vocabulary)", () => {
    expect([...AGENT_STATUS_ACTION_KINDS]).toEqual([...AGENT_ACTION_KINDS]);
  });

  it("the status-key map is total over all 8 kinds — no extras, no gaps", () => {
    expect(Object.keys(AGENT_ACTION_STATUS_KEYS).sort()).toEqual([...AGENT_STATUS_ACTION_KINDS].sort());
    expect(Object.keys(AGENT_ACTION_STATUS_EN).sort()).toEqual([...AGENT_STATUS_ACTION_KINDS].sort());
  });

  it("say is the only status-less action (the utterance itself IS the status)", () => {
    expect(AGENT_ACTION_STATUS_KEYS.say).toBeNull();
    expect(AGENT_ACTION_STATUS_EN.say).toBeNull();
    for (const kind of AGENT_STATUS_ACTION_KINDS) {
      if (kind === "say") continue;
      expect(AGENT_ACTION_STATUS_KEYS[kind], kind).toEqual(expect.any(String));
      expect(AGENT_ACTION_STATUS_EN[kind], kind).toEqual(expect.any(String));
    }
  });

  it("pins the approved English status copy verbatim", () => {
    expect(AGENT_ACTION_STATUS_EN).toEqual({
      advance: "Preparing the next step",
      remediate: "Finding another way to explain it",
      switch_modality: "Switching to a more helpful activity",
      insert_scaffold: "Getting a helper ready",
      offer_break: "Want a quick break?",
      end_early: "Let's wrap up here — great work today",
      present_surface: "Setting up your workspace",
      say: null,
    });
  });

  it("pins the i18n key names under learner.lesson.agent.*", () => {
    expect(AGENT_ACTION_STATUS_KEYS).toEqual({
      advance: "statusAdvance",
      remediate: "statusRemediate",
      switch_modality: "statusSwitchModality",
      insert_scaffold: "statusInsertScaffold",
      offer_break: "breakOfferTitle",
      end_early: "statusEndEarly",
      present_surface: "statusPresentSurface",
      say: null,
    });
  });

  it("never leaks provider/model names into learner status copy", () => {
    const forbidden = /(gpt|claude|openai|anthropic|gemini|llama|model|provider|llm|ai\b)/i;
    for (const text of Object.values(AGENT_ACTION_STATUS_EN)) {
      if (text) expect(text).not.toMatch(forbidden);
    }
  });
});
