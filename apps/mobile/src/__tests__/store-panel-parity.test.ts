import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const source = (file: string) => readFileSync(new URL(`../../store/${file}`, import.meta.url), "utf8");
const phone = source("appstore/AppStore-Phone.html");
const playPhone = source("playstore/PlayStore-Phone.html");
const tablet = source("appstore/AppStore-Tablet.html");
const playTablet = source("playstore/PlayStore-Tablet.html");

function panels(html: string, className: string) {
  const start = new RegExp(`<div class="${className}"[^>]*>`, "g");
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

test("all Play phone and tablet panels mirror their canonical Apple content", () => {
  const phones = panels(phone, "panel");
  const tablets = panels(tablet, "tpanel");
  assert.equal(phones.length, 8);
  assert.equal(tablets.length, 6);
  assert.deepEqual(panels(playPhone, "panel"), phones);
  assert.deepEqual(panels(playTablet, "tpanel"), tablets);
  for (const panel of [...phones, ...tablets]) {
    assert.doesNotMatch(panel, /focus|diagnos|kids app|parental control app|locks any device/i);
  }
});

test("canonical phone captions retain the approved text and order", () => {
  assert.deepEqual(captions(phone, "cap"), [
    "A tutor that learns how your child learns", "See every win, as it happens",
    "A Virtual Brain of how your child learns best", "Built for every way of learning",
    "Motivation that feels like play", "Calm, low-stimulation by design",
    "Your whole care team, in sync", "IEP goals, tracked with real evidence",
  ]);
  assert.deepEqual(captions(phone, "capsub"), [
    "14 AI tutors · adapts to every ability", "Live progress, goals & care team",
    "A governed learner profile your family reviews and controls",
    "Read aloud · reduced motion · adjustable support", "Stars, badges & gentle streaks",
    "Sensory-aware, never overwhelming", "Teachers, therapists & family",
    "Plain-language progress for families",
  ]);
});

test("canonical tablet captions retain the approved text and order", () => {
  assert.deepEqual(captions(tablet, "tcap"), [
    "One family workspace, every device", "14 AI tutors, one for every subject",
    "A tutor that adapts in real time", "IEP goals & growth, side by side",
    "For classrooms, not just homes", "Private & safe, by design",
  ]);
  assert.deepEqual(captions(tablet, "tcapsub"), [
    "Parent, learner, teacher & therapist — in sync", "A bigger canvas to explore & learn",
    "Cloud Coach + an interactive work surface", "Evidence-backed, plain-language progress",
    "Teachers track a whole roster & IEPs", "Consent-first · district-controlled · you stay in control",
  ]);
});

test("source panels use their export aspect ratios, with no other-store Apple copy", () => {
  for (const [html, ratio] of [[phone, "1290 / 2796"], [playPhone, "1080 / 1920"], [tablet, "2732 / 2048"], [playTablet, "2560 / 1600"]]) {
    assert.ok(html.includes(`aspect-ratio:${ratio}`));
  }
  for (const html of [phone, tablet]) assert.doesNotMatch(html, /android|google play/i);
  assert.equal((playPhone.match(/id="aivo-feature"/g) ?? []).length, 1);
  assert.ok(playPhone.includes("Calm, adaptive learning"));
});
