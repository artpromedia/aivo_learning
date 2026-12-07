import * as fs from "fs";
import * as path from "path";
import { androidWithoutLessonLock } from "@mobile/lessonLock/LessonLockProvider";

// Decision D8: the Play Store build has no Lesson Lock module. The providers must treat that as "not a Pad"
// rather than enrolling or reconciling native state that cannot exist.
describe("Lesson Lock providers without the native module", () => {
  it("only an Android binary without the module is treated as a non-Pad build", () => {
    expect(androidWithoutLessonLock("android", false)).toBe(true);
    expect(androidWithoutLessonLock("android", true)).toBe(false);
    expect(androidWithoutLessonLock("ios", false)).toBe(false);
    expect(androidWithoutLessonLock("web", false)).toBe(false);
  });

  it("LessonLockProvider skips enrollment, sync and the watchdog in that build", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../lessonLock/LessonLockProvider.tsx"), "utf8");
    expect(src.match(/if \(androidWithoutLessonLock\(\)\) return;/g)).toHaveLength(2);
  });

  it("FocusDeviceAgentProvider neither reconciles nor auto-enrolls through an absent module", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../focus/FocusDeviceAgentProvider.tsx"), "utf8");
    expect(src).toMatch(/Platform\.OS === "android" && isLessonLockNativeAvailable\(\)\) \{\s*await reconcileNativeSession/);
    expect(src).toMatch(/canAutoEnroll && await autoEnroll\(\)/);
  });
});
