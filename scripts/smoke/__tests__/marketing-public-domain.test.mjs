import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HEADLINE,
  checkHomepage,
  checkPricing,
  checkWwwRedirect,
  visibleText,
} from "../marketing-public-domain.mjs";

const SIGNUP = "https://app.aivolearning.com/signup";
const page = (body) =>
  `<html><head><style>.wedge{}</style></head><body>${body}<script>self.__next_f.push(["first week, wedge, Brain Clone"])</script></body></html>`;
const goodHome = page(
  `<h1>${HEADLINE.replace("Every lesson", "Every&nbsp;lesson")}</h1><a href="${SIGNUP}">Start</a><a href="/institutions">For schools</a>`,
);

test("visible text ignores scripts/styles and decodes entities", () => {
  assert.equal(visibleText(page("<p>A&amp;B&#39;s</p>")), "A&B's");
});

test("current homepage passes; retired names only in the RSC payload are ignored", () => {
  assert.deepEqual(checkHomepage(goodHome, { signupUrl: SIGNUP }), []);
});

test("retired first-week / wedge sections in visible HTML fail", () => {
  const html = page(`<h1>${HEADLINE}</h1><a href="${SIGNUP}">x</a><h2>Start with the wedge.</h2><p>Judge us by your learner's first week</p>`);
  const f = checkHomepage(html, { signupUrl: SIGNUP });
  assert.ok(f.some((x) => x.includes('"wedge"')));
  assert.ok(f.some((x) => x.includes('"first week"')));
});

test("wrong headline, missing or off-host signup fail", () => {
  assert.match(checkHomepage(page(`<h1>Other</h1><a href="${SIGNUP}">x</a>`), { signupUrl: SIGNUP })[0], /unexpected H1/);
  assert.ok(checkHomepage(page(`<h1>${HEADLINE}</h1><a href="/signup">x</a>`), { signupUrl: SIGNUP }).length === 2);
  assert.match(checkHomepage(page(`<h1>A</h1><h1>B</h1><a href="${SIGNUP}?plan=pro">x</a>`), { signupUrl: SIGNUP })[0], /exactly one/);
});

test("pricing: no-card trial passes, card-required wording fails", () => {
  assert.deepEqual(checkPricing(page("<p>14-day free trial — no card required.</p>")), []);
  assert.deepEqual(checkPricing(page("<p>14-day free trial, no credit card required.</p>")), []);
  assert.match(checkPricing(page("<p>14-day free trial — no card to start. A card is required up front.</p>"))[0], /contradicts/);
  assert.equal(checkPricing(page("<p>Free plan.</p>")).length, 2);
});

test("www must redirect permanently to the apex", () => {
  assert.deepEqual(checkWwwRedirect(308, "https://aivolearning.com/", "https://aivolearning.com"), []);
  assert.equal(checkWwwRedirect(200, null, "https://aivolearning.com").length, 1);
  assert.equal(checkWwwRedirect(302, "https://aivolearning.com/", "https://aivolearning.com").length, 1);
  assert.equal(checkWwwRedirect(308, "https://www.aivolearning.com/", "https://aivolearning.com").length, 1);
});
