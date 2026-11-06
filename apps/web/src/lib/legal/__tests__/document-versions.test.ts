import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GUARDIAN_ATTESTATION_VERSION, TERMS_DOCUMENT_VERSION } from "../document-versions";

const WIRE = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}$/;

describe("welcome confirmation document versions", () => {
  it("match the published terms version", () => {
    const md = readFileSync(join(__dirname, "../../../content/legal/terms.md"), "utf8");
    const published = /\*\*Version:\*\*\s*([0-9.]+)/.exec(md)?.[1];
    expect(TERMS_DOCUMENT_VERSION).toBe(`terms-${published}`);
  });
  it("are valid on the wire", () => {
    expect(TERMS_DOCUMENT_VERSION).toMatch(WIRE);
    expect(GUARDIAN_ATTESTATION_VERSION).toMatch(WIRE);
  });
});
