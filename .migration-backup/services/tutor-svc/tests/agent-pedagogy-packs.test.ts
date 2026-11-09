/**
 * Pedagogy pack registry certification (14-Tutor Agentic Completeness).
 *
 * Exactly 14 versioned packs — one per canonical tutor — each passing the
 * frozen contract validator against the tutor's DECLARED grade bands, so
 * "the register ladder teaches every band the catalog advertises" is a CI
 * invariant, not an aspiration. Domain hard gates (crisis path, physical
 * safety, clinical boundary, sandboxed runtime, supervision, reviewed
 * curriculum, anti-inference) must exist as hard-gated boundaries WITH an
 * escalation path on the tutors the program assigns them to.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { TUTOR_KEYS } from "@aivo/aivo-intelligence-contracts";
import { TUTOR_REGISTRY } from "../src/modes/registry.js";
import {
  TUTOR_PEDAGOGY_PACKS,
  getPedagogyPack,
  validateAllPedagogyPacks,
} from "../src/agent/pedagogy/registry.js";
import { renderPedagogyContext } from "../src/agent/pedagogy-context.js";

/** Tutors whose domain carries a hard gate (blocks all bands until green). */
const HARD_GATED_TUTORS = [
  "echo",
  "compass",
  "pixel",
  "spark",
  "harmony",
  "chrono",
  "vigor",
  "muse",
] as const;

describe("pedagogy pack registry", () => {
  it("carries exactly one contract-valid pack per canonical tutor", () => {
    assert.equal(Object.keys(TUTOR_PEDAGOGY_PACKS).length, TUTOR_KEYS.length);
    const issues = validateAllPedagogyPacks();
    assert.deepEqual(
      issues,
      [],
      `pedagogy packs failed validation:\n${issues
        .map((i) => `  ${i.tutorKey}: [${i.code}] ${i.detail}`)
        .join("\n")}`,
    );
  });

  for (const tutorKey of TUTOR_KEYS) {
    describe(tutorKey, () => {
      it("covers every declared band K-12 with a register", () => {
        const pack = getPedagogyPack(tutorKey)!;
        const def = TUTOR_REGISTRY[tutorKey];
        for (const band of def.gradeBands) {
          const register = pack.gradeBandLadder[band as never];
          assert.ok(register, `${tutorKey} ladder missing declared band ${band}`);
        }
      });

      it("stays age-respectful at secondary bands", () => {
        const pack = getPedagogyPack(tutorKey)!;
        for (const band of ["6", "7", "8", "9", "10", "11", "12"] as const) {
          const register = pack.gradeBandLadder[band];
          if (!register) continue; // registry validation already flags gaps
          assert.ok(
            register.ageRespectNote && register.ageRespectNote.length > 0,
            `${tutorKey} band ${band} needs an age-respect note`,
          );
        }
      });

      it("carries a structural misconception taxonomy in its own namespace", () => {
        const pack = getPedagogyPack(tutorKey)!;
        assert.ok(
          pack.misconceptionTaxonomy.length >= 6,
          `${tutorKey} taxonomy too small (${pack.misconceptionTaxonomy.length}) to diagnose its domain`,
        );
        for (const entry of pack.misconceptionTaxonomy) {
          assert.ok(entry.id.startsWith(`${tutorKey}.`), `${entry.id} outside namespace`);
          assert.ok(entry.signals.length >= 1, `${entry.id} has no observable signals`);
          assert.ok(
            entry.remediation.scaffold.length > 0,
            `${entry.id} remediation must be structural, not empty`,
          );
        }
      });

      it("renders a bounded turn-context block at every declared band", () => {
        const pack = getPedagogyPack(tutorKey)!;
        const def = TUTOR_REGISTRY[tutorKey];
        for (const band of def.gradeBands) {
          const block = renderPedagogyContext({ pack, gradeBand: band });
          assert.ok(block && block.length > 0, `${tutorKey} renders nothing at band ${band}`);
          assert.ok(block!.length <= 1_800, `${tutorKey} band ${band} block exceeds budget`);
        }
      });
    });
  }

  it("hard-gated domains declare their gate with an escalation path", () => {
    for (const tutorKey of HARD_GATED_TUTORS) {
      const pack = getPedagogyPack(tutorKey)!;
      const hardGates = pack.safetyBoundaries.filter((b) => b.hardGate);
      assert.ok(hardGates.length >= 1, `${tutorKey} must declare a hard-gated boundary`);
      for (const gate of hardGates) {
        assert.ok(
          gate.escalation && gate.escalation.length > 0,
          `${tutorKey} hard gate "${gate.id}" needs an escalation path`,
        );
      }
    }
  });
});
