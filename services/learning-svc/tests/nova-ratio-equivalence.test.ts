/**
 * B12 — permitted equivalent rational/numeric forms score safely: 1/2, 2/4
 * and 0.5 are the same answer under the item's precision; nothing is eval'd;
 * unreadable text is incorrect, missing cells malformed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DOMAIN_SCORERS, parseRationalAnswer, ratioTolerance } from "../src/services/domain-scorers.js";

const s = DOMAIN_SCORERS["NOVA-RATIO@v1"];

test("parseRationalAnswer reads fractions, decimals, integers and mixed numbers without eval", () => {
  assert.equal(parseRationalAnswer("1/2"), 0.5);
  assert.equal(parseRationalAnswer("2/4"), 0.5);
  assert.equal(parseRationalAnswer("0.5"), 0.5);
  assert.equal(parseRationalAnswer(".5"), 0.5);
  assert.equal(parseRationalAnswer("-3/4"), -0.75);
  assert.equal(parseRationalAnswer("1 1/2"), 1.5);
  assert.equal(parseRationalAnswer(" 3 "), 3);
  assert.equal(parseRationalAnswer(0.25), 0.25);
  for (const bad of ["1/0", "1/2/3", "0.5.1", "half", "1e3", "Math.PI", "2+2", "0x10", "", "   ", {}, null, Infinity, NaN]) {
    assert.equal(parseRationalAnswer(bad), null, String(bad));
  }
});

test("item-defined precision drives the tolerance", () => {
  assert.equal(ratioTolerance({}), 1e-9);
  assert.equal(ratioTolerance({ precision: 2 }), 0.005);
  assert.equal(ratioTolerance({ tolerance: 0.1, precision: 0 }), 0.1);
  assert.equal(ratioTolerance({ precision: 99 }), 1e-9, "absurd precision is ignored");
});

test("1/2, 2/4, 0.5 and .5 all score correct against a numeric key; 0.51 does not", () => {
  const key = { cells: { a: 0.5 } };
  for (const form of ["1/2", "2/4", "0.5", ".5", 0.5, "4/8"]) {
    assert.equal(s({ cells: { a: form } }, key), "correct", String(form));
  }
  assert.equal(s({ cells: { a: "0.51" } }, key), "incorrect");
  assert.equal(s({ cells: { a: "1/3" } }, key), "incorrect");
  assert.equal(s({ cells: { a: "half" } }, key), "incorrect", "unreadable text is not a match");
  assert.equal(s({ cells: {} }, key), "malformed", "a missing cell is malformed, never silently wrong");
  assert.equal(s({ cells: { a: { value: 0.5 } } }, key), "malformed");
});

test("a keyed fraction string accepts equivalent forms; precision rounds decimals honestly", () => {
  assert.equal(s({ cells: { a: "0.5" } }, { cells: { a: "1/2" } }), "correct");
  assert.equal(s({ cells: { a: "3/6" } }, { cells: { a: "1/2" } }), "correct");
  assert.equal(s({ cells: { a: "0.33" } }, { cells: { a: "1/3" }, precision: 2 }), "correct");
  assert.equal(s({ cells: { a: "0.33" } }, { cells: { a: "1/3" } }), "incorrect", "no precision declared → exact");
  assert.equal(s({ cells: { a: "0.3" } }, { cells: { a: "1/3" }, precision: 2 }), "incorrect");
  // Non-numeric keyed strings still compare as labels.
  assert.equal(s({ cells: { a: "north" } }, { cells: { a: "north" } }), "correct");
  assert.equal(s({ cells: { a: "south" } }, { cells: { a: "north" } }), "incorrect");
});

test("locale context: a comma decimal reads in the lesson locale; a fraction is still a fraction", () => {
  const locale = { answerLocale: "de", responseLanguage: "de" } as never;
  assert.equal(s({ cells: { a: "0,5" } }, { cells: { a: 0.5 } }, locale), "correct");
  assert.equal(s({ cells: { a: "1/2" } }, { cells: { a: 0.5 } }, locale), "correct");
  assert.equal(s({ cells: { a: "0,51" } }, { cells: { a: 0.5 } }, locale), "incorrect");
});
