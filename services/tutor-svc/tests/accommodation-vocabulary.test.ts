/**
 * D-I: the access-barrier recommendation proposes the accommodation token
 * `response_mode_flexibility`. Once approved it must keep its instructional
 * meaning in the tutor's canonical vocabulary ("Other ways to answer"),
 * never fall through to unmapped free text.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveAccommodations } from "../src/agent/adaptive-state.js";

describe("tutor accommodation vocabulary — response_mode_flexibility (D-I)", () => {
  it("maps the recommendation token and its free-text forms to alternative_response", () => {
    for (const raw of ["response_mode_flexibility", "Response mode flexibility", "Flexible response options"]) {
      const out = resolveAccommodations([raw]);
      assert.deepEqual(
        out.entries.map((e) => e.code),
        ["alternative_response"],
        `${raw} → alternative_response`,
      );
      assert.equal(out.entries[0]!.label, "Other ways to answer");
      assert.deepEqual(out.freeText, []);
      assert.deepEqual(out.unresolved, []);
    }
  });
});

describe("tutor accommodation vocabulary — AAC through the shared @aivo/pedagogy support catalogue", () => {
  const aacCodes = (raw: string) => resolveAccommodations([raw]).entries.map((e) => e.code);

  it("recognises the AAC labels evidence uses (shared normalization + synonyms)", () => {
    for (const raw of [
      "Augmentative communication",
      "Augmentative and alternative communication",
      "AAC device",
      "speech generating device",
      "Speech-generating device (SGD)",
    ]) {
      const out = resolveAccommodations([raw]);
      assert.deepEqual(out.entries.map((e) => e.code), ["aac_access"], `${raw} → aac_access`);
      assert.equal(out.entries[0]!.label, "Communication device");
      assert.deepEqual(out.freeText, [], `${raw} is not left as free text`);
      assert.deepEqual(out.unresolved, []);
    }
  });

  it("keeps every AAC case the private pattern recognised", () => {
    for (const raw of [
      "aac",
      "AAC",
      "aac_device",
      "aac-device",
      "Communication device",
      "communication board",
      "Communication support",
      "core board",
      "Uses AAC at school",
    ]) {
      assert.deepEqual(aacCodes(raw), ["aac_access"], `${raw} → aac_access`);
    }
  });

  it("extracts the support from a phrase with diagnostic words, never carrying them forward", () => {
    const out = resolveAccommodations(["Augmentative communication for autism"]);
    assert.deepEqual(out.entries.map((e) => e.code), ["aac_access"]);
    assert.deepEqual(out.unresolved, []);
    assert.deepEqual(out.freeText, []);
  });

  it("an earlier, more specific support still wins in phrase order; unrelated words are not AAC", () => {
    assert.deepEqual(aacCodes("text to speech"), ["read_aloud"]);
    assert.deepEqual(aacCodes("speech to text"), ["speech_to_text"]);
    assert.deepEqual(aacCodes("communication skills practice"), []);
    assert.deepEqual(aacCodes("generating ideas"), []);
  });
});
