#!/usr/bin/env node
/**
 * check-play-manifest.mjs: decision D8 (2026-12-05). The Play Store build must
 * not carry the AIVO Pad Lesson Lock: no device-admin receiver, no
 * provisioning activity, no lock-task expiry receiver and no lockTaskMode on
 * MainActivity. Those only enter the merged manifest when the build sets
 * AIVO_LESSON_LOCK_ANDROID=1 (apps/mobile/plugins/withLessonLock.js), so this
 * check reads what was actually built, not the configuration.
 *
 *   node scripts/ci/check-play-manifest.mjs --apk app-release.apk
 *       dumps the APK's binary manifest with aapt2 (from $ANDROID_HOME)
 *   node scripts/ci/check-play-manifest.mjs --manifest AndroidManifest.xml
 *       reads a merged or prebuilt manifest as text
 *
 * Exit 1 on any finding, 2 on a usage or tooling error.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Markers that only the Lesson Lock module or its plugin put in a manifest. */
export const LESSON_LOCK_MARKERS = [
  { marker: "com.aivo.lessonlock.", what: "a Lesson Lock component (device-admin receiver, provisioning activity or expiry receiver)" },
  { marker: "lockTaskMode", what: "android:lockTaskMode on an activity" },
  { marker: "android.permission.BIND_DEVICE_ADMIN", what: "a component protected by BIND_DEVICE_ADMIN" },
  { marker: "android.app.action.GET_PROVISIONING_MODE", what: "the managed-provisioning handshake" },
];

/** Findings for a manifest's text (aapt2 xmltree dump or XML). */
export function manifestProblems(text) {
  return LESSON_LOCK_MARKERS.filter(({ marker }) => text.includes(marker)).map(
    ({ marker, what }) => `the manifest contains ${what} ("${marker}"); the Play build must not (decision D8)`,
  );
}

function aapt2() {
  const home = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (!home) throw new Error("ANDROID_HOME is not set, so aapt2 cannot be found");
  const toolsDir = path.join(home, "build-tools");
  const versions = fs.readdirSync(toolsDir).filter((v) => fs.existsSync(path.join(toolsDir, v, "aapt2")));
  if (versions.length === 0) throw new Error(`no aapt2 under ${toolsDir}`);
  versions.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return path.join(toolsDir, versions.at(-1), "aapt2");
}

export function main(argv = process.argv.slice(2)) {
  const flag = argv[0];
  const file = argv[1];
  if (!file || (flag !== "--apk" && flag !== "--manifest")) {
    console.error("usage: check-play-manifest.mjs --apk <file.apk> | --manifest <AndroidManifest.xml>");
    return 2;
  }
  let text;
  try {
    text = flag === "--apk"
      ? execFileSync(aapt2(), ["dump", "xmltree", "--file", "AndroidManifest.xml", file], { encoding: "utf8" })
      : fs.readFileSync(file, "utf8");
  } catch (error) {
    console.error(`::error title=Play manifest check::could not read ${file}: ${error.message}`);
    return 2;
  }
  const problems = manifestProblems(text);
  for (const problem of problems) console.error(`::error title=Lesson Lock in the Play build::${problem}`);
  if (problems.length === 0) console.log(`OK: ${file} has no Lesson Lock components or lockTaskMode.`);
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exit(main());
