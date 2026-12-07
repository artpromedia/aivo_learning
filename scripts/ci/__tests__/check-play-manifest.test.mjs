import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { manifestProblems } from "../check-play-manifest.mjs";

const moduleManifest = fs.readFileSync(
  new URL("../../../apps/mobile/modules/lesson-lock/android/src/main/AndroidManifest.xml", import.meta.url),
  "utf8",
);

test("the Lesson Lock library manifest trips the check", () => {
  const problems = manifestProblems(moduleManifest);
  assert.ok(problems.some((p) => p.includes("com.aivo.lessonlock.")));
  assert.ok(problems.some((p) => p.includes("BIND_DEVICE_ADMIN")));
  assert.ok(problems.some((p) => p.includes("GET_PROVISIONING_MODE")));
});

test("lockTaskMode in an aapt2 dump trips the check", () => {
  const dump = [
    "E: activity (line=40)",
    '  A: http://schemas.android.com/apk/res/android:name(0x01010003)=".MainActivity" (Raw: ".MainActivity")',
    "  A: http://schemas.android.com/apk/res/android:lockTaskMode(0x010104b5)=1",
  ].join("\n");
  assert.deepEqual(manifestProblems(dump).length, 1);
});

test("a Play manifest with expo-audio and notifications services passes", () => {
  const play = `<manifest><application>
    <activity android:name=".MainActivity" android:launchMode="singleTask"/>
    <service android:name="expo.modules.audio.service.AudioControlsService" android:foregroundServiceType="mediaPlayback"/>
    <receiver android:name="expo.modules.notifications.service.NotificationsService" android:exported="false"/>
  </application></manifest>`;
  assert.deepEqual(manifestProblems(play), []);
});
