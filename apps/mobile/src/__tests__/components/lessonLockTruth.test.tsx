import fs from "node:fs";
import path from "node:path";
import { lessonLockPresentation } from "@mobile/lessonLock/LessonLockProvider";

describe("LessonLockProvider honest mode presentation (F14 / FD-04)", () => {
  it("renders nothing when idle", () => {
    expect(lessonLockPresentation("idle", null)).toBeNull();
  });

  it("claims Lesson Lock on ONLY for locked + lock_task", () => {
    expect(lessonLockPresentation("locked", "lock_task")).toEqual({
      pillKey: "pill",
      pillA11yKey: "pillA11y",
      modalBodyKey: "modalBody",
      icon: "🔒",
      allowOverride: true,
    });
  });

  it("shows screen pinning copy (never device lock) for pinned + screen_pinning", () => {
    expect(lessonLockPresentation("pinned", "screen_pinning")).toEqual({
      pillKey: "pinnedPill",
      pillA11yKey: "pinnedPillA11y",
      modalBodyKey: "pinnedModalBody",
      icon: null,
      allowOverride: true,
    });
  });

  it("never claims locked and disables override modal when unavailable", () => {
    expect(lessonLockPresentation("unavailable", "unavailable")).toEqual({
      pillKey: "unavailablePill",
      pillA11yKey: "unavailablePill",
      modalBodyKey: null,
      icon: null,
      allowOverride: false,
    });
    // Defense in depth: even a mismatched phase/mode never claims locked.
    expect(lessonLockPresentation("locked", "unavailable")?.pillKey).toBe("unavailablePill");
    expect(lessonLockPresentation("locked", "unavailable")?.allowOverride).toBe(false);
  });

  it("defines pinned and unavailable lessonLock keys in all 10 locales", () => {
    const locales = ["en", "es", "fr", "de", "pt", "zh", "ar", "hi", "ja", "ko"];
    const messagesDir = path.resolve(__dirname, "../../../../web/messages");
    for (const loc of locales) {
      const json = JSON.parse(fs.readFileSync(path.join(messagesDir, `${loc}.json`), "utf8")) as {
        learner?: { lessonLock?: Record<string, string> };
      };
      const block = json.learner?.lessonLock;
      expect(block?.pinnedPill).toBeTruthy();
      expect(block?.pinnedPillA11y).toBeTruthy();
      expect(block?.pinnedModalBody).toBeTruthy();
      expect(block?.unavailablePill).toBeTruthy();
    }
  });
});
