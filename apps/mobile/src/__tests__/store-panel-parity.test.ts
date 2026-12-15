import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (file: string) => readFileSync(new URL(`../../store/${file}`, import.meta.url), "utf8");
const phone = source("appstore/AppStore-Phone.html");
const playPhone = source("playstore/PlayStore-Phone.html");
const tablet = source("appstore/AppStore-Tablet.html");
const playTablet = source("playstore/PlayStore-Tablet.html");

function panels(html: string, className: string, attribute: "class" | "id" = "class") {
  const start = new RegExp(`<div ${attribute}="${className}"[^>]*>`, "g");
  const result: string[] = [];
  for (const match of html.matchAll(start)) {
    const tags = /<div\b[^>]*>|<\/div>/g;
    tags.lastIndex = match.index! + match[0].length;
    let depth = 1;
    let tag: RegExpExecArray | null;
    while ((tag = tags.exec(html)) && depth > 0) {
      depth += tag[0] === "</div>" ? -1 : 1;
      if (depth === 0) result.push(html.slice(match.index, tags.lastIndex));
    }
    assert.equal(depth, 0, "balanced panel divs");
  }
  return result;
}

const captions = (html: string, className: string) => [...html.matchAll(new RegExp(`<div class="${className}"[^>]*>([\\s\\S]*?)</div>`, "g"))]
  .map((m) => m[1].replace(/<br\s*\/?\s*>/g, " ").replace(/<[^>]*>/g, "").replaceAll("&amp;", "&").replace(/\s+/g, " ").trim());

// Gate S1. A capture must stay paired with its approved headline, supporting line and pose.
const stories = [
  ["01-lesson", "Learn with Cloud Coach", "Ask for a hint as you work through a lesson.", "wave"],
  ["02-progress", "See what your child practiced", "Follow progress from one lesson to the next.", "reading"],
  ["03-accessibility", "Choose a calmer setup", "Hear text read aloud, reduce motion or adjust support.", "quiet"],
  ["04-iep-goals", "Follow each IEP goal", "Review work samples linked to each goal.", "presenting"],
  ["05-care-team", "Meet your care team", "See family, teachers and therapists in one place.", "listening"],
  ["06-homework", "Homework help step by step", "Ask the AI tutor for a hint on a tricky problem.", "hint"],
  ["07-motivation", "Celebrate small steps", "Collect stars and badges. Build a streak at your own pace.", "well-done"],
] as const;

function checkArtwork(panel: string, pose: string, hasCapture = true) {
  const images = panel.match(/<img\b[^>]*>/g) ?? [];
  assert.equal(images.length, hasCapture ? 3 : 2);
  const sources = images.flatMap((image) => [...image.matchAll(/\ssrc="([^"]*)"/g)].map((m) => m[1]));
  assert.deepEqual(sources.sort(), [
    "../../assets/aivo-logo-purple.png",
    `../../../../design/samples/2026-12-clean/cloud-coach/${pose}.svg`,
  ].sort());
  const captures = images.filter((image) => image.includes('class="capture"'));
  assert.equal(captures.length, hasCapture ? 1 : 0);
  if (hasCapture) assert.doesNotMatch(captures[0], /\s(?:src|srcset)\s*=/i, "only the exporter supplies the capture");
  assert.doesNotMatch(panel, /<(?:svg|canvas|iframe|video|picture)\b|data:image|background-image/i);
}

test("all Play phone and tablet panels mirror their canonical Apple content", () => {
  const phones = panels(phone, "panel");
  const tablets = panels(tablet, "tpanel");
  assert.equal(phones.length, 7);
  assert.equal(tablets.length, 6);
  assert.deepEqual(panels(playPhone, "panel"), phones);
  assert.deepEqual(panels(playTablet, "tpanel"), tablets);
  for (const html of [phone, tablet, playPhone, playTablet]) {
    assert.doesNotMatch(html, /focus|diagnos|kids app|parental control app|locks any device/i);
  }
});

test("the overdue profile claim stays out of the export", () => {
  for (const html of [phone, playPhone]) {
    assert.equal((html.match(/<meta name="held-slot" content="08"\s*\/?>/g) ?? []).length, 1);
  }
  for (const html of [phone, tablet, playPhone, playTablet]) {
    assert.doesNotMatch(html, /data-story="08|virtual brain|learner profile|14 AI tutors/i);
  }
});

function checkStories(html: string, kind: "panel" | "tpanel") {
  const cap = kind === "panel" ? "cap" : "tcap";
  const expected = kind === "panel" ? stories : stories.slice(0, 6);
  const frames = panels(html, kind);
  assert.equal(frames.length, expected.length);
  expected.forEach(([id, title, support, pose], index) => {
    const frame = frames[index];
    assert.equal(frame.match(/^<div [^>]*data-story="([^"]+)"/)?.[1], id);
    assert.deepEqual(captions(frame, cap), [title]);
    assert.deepEqual(captions(frame, cap + "sub"), [support]);
    checkArtwork(frame, pose);
  });
}

test("canonical phone captions retain the approved text and order", () => {
  checkStories(phone, "panel");
});

test("canonical tablet captions retain the approved text and order", () => {
  checkStories(tablet, "tpanel");
});

test("the mirrored lesson is a separate Arabic proof on iPhone only", () => {
  const proofs = panels(phone, "proof");
  assert.equal(proofs.length, 1);
  for (const html of [tablet, playPhone, playTablet]) assert.equal(panels(html, "proof").length, 0);
  const [proof] = proofs;
  assert.match(proof, /^<div class="proof" data-story="01-lesson" lang="ar" dir="rtl"/);
  assert.deepEqual(captions(proof, "arcap"), ["تعلّم مع المدرّب السحابي"]);
  assert.deepEqual(captions(proof, "arcapsub"), ["اطلب تلميحًا وأنت تتقدّم في الدرس."]);
  checkArtwork(proof, "wave");
});

test("source panels use their export aspect ratios, with no other-store Apple copy", () => {
  for (const [html, ratio] of [[phone, "1290 / 2796"], [playPhone, "1080 / 1920"], [tablet, "2732 / 2048"], [playTablet, "2560 / 1440"]]) {
    assert.ok(html.includes(`aspect-ratio:${ratio}`));
  }
  for (const html of [phone, tablet]) assert.doesNotMatch(html, /android|google play/i);
  assert.equal((playPhone.match(/id="aivo-feature"/g) ?? []).length, 1);
  const graphics = panels(playPhone, "aivo-feature", "id");
  assert.equal(graphics.length, 1);
  assert.match(graphics[0], /Learn with <span>Cloud Coach<\/span>/);
  checkArtwork(graphics[0], "presenting", false);
});
