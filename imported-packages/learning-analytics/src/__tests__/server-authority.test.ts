import { describe, it, expect } from "vitest";
import {
  SERVER_AUTHORITATIVE_OUTCOMES,
  isServerAuthoritativeOutcome,
  mayCountAsOutcome,
} from "../events.js";

describe("server authority boundary", () => {
  it("a client event may never be counted as a server-owned outcome", () => {
    for (const o of SERVER_AUTHORITATIVE_OUTCOMES) {
      expect(mayCountAsOutcome(o, "client_event")).toBe(false);
      expect(mayCountAsOutcome(o, "server_outbox")).toBe(true);
    }
  });

  it("lesson completion, verified release, submission and saved preference are all server-authoritative", () => {
    expect(isServerAuthoritativeOutcome("lesson_completed")).toBe(true);
    expect(isServerAuthoritativeOutcome("focus_release_verified")).toBe(true);
    expect(isServerAuthoritativeOutcome("assessment_submitted")).toBe(true);
    expect(isServerAuthoritativeOutcome("preference_saved")).toBe(true);
    expect(isServerAuthoritativeOutcome("baseline_finalized")).toBe(true);
  });

  it("a made-up outcome name is not authoritative", () => {
    expect(isServerAuthoritativeOutcome("mission_completed")).toBe(false);
    expect(mayCountAsOutcome("lesson_completed", "server_outbox")).toBe(true);
  });
});
