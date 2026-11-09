import { describe, expect, it } from "vitest";
import { settingsReadState } from "../read-state";

describe("settings list read states", () => {
  it.each(["sessions", "keys", "webhooks", "notifications"])(
    "keeps failed %s reads unavailable instead of showing an empty state",
    () => {
      expect(settingsReadState(true, 0)).toBe("unavailable");
    },
  );

  it.each(["sessions", "keys", "webhooks", "notifications"])(
    "shows the true empty state for successful empty %s reads",
    () => {
      expect(settingsReadState(false, 0)).toBe("empty");
    },
  );
});
