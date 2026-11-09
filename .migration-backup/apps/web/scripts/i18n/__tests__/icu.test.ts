import { describe, it, expect } from "vitest";
import { extractIcuTokens, checkIcu } from "../icu";

describe("icu — token extraction", () => {
  it("collects simple placeholders", () => {
    expect(extractIcuTokens("Hi {name}, step {step} of {total}")).toEqual(new Set(["name", "step", "total"]));
  });

  it("collects the plural argument but not the literal sub-messages or #", () => {
    expect(extractIcuTokens("{count, plural, one {# day left} other {# days left}}")).toEqual(new Set(["count"]));
  });

  it("collects nested placeholders inside select options", () => {
    const msg = "{role, select, parent {Welcome {name}} other {Hello {name}}}";
    expect(extractIcuTokens(msg)).toEqual(new Set(["role", "name"]));
  });

  it("collects rich-text tag names", () => {
    expect(extractIcuTokens("Read <b>{title}</b> now")).toEqual(new Set(["<b>", "title"]));
  });

  it("returns an empty set for plain text", () => {
    expect(extractIcuTokens("Take a break")).toEqual(new Set());
  });
});

describe("icu — parity check", () => {
  it("passes when the same tokens survive translation", () => {
    expect(checkIcu("Step {step}/{total}", "Schritt {step}/{total}").ok).toBe(true);
  });

  it("fails and reports a dropped placeholder", () => {
    const r = checkIcu("Step {step}/{total}", "Schritt {step}");
    expect(r.ok).toBe(false);
    expect(r.missing).toEqual(["total"]);
  });

  it("fails and reports an invented placeholder", () => {
    const r = checkIcu("Hi {name}", "Hola {name} {extra}");
    expect(r.ok).toBe(false);
    expect(r.extra).toEqual(["extra"]);
  });

  it("rejects a translation that is not valid ICU", () => {
    const r = checkIcu("Hi {name}", "Hola {name");
    expect(r.ok).toBe(false);
    expect(r.invalid).toBe(true);
  });

  it("preserves plural structure across languages", () => {
    const en = "{count, plural, one {# item} other {# items}}";
    const de = "{count, plural, one {# Element} other {# Elemente}}";
    expect(checkIcu(en, de).ok).toBe(true);
  });
});
