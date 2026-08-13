/**
 * Ed-Fi SEDM 6.1 capability ladder — mirrors `instructional/capabilities.ts`:
 * a capability is only ever ACTIVE when the flag is on AND iep-svc actually
 * exposes a canonical read route for that surface. IDEA_EVENTS and
 * SERVICE_DELIVERY must NEVER report ACTIVE — no source route exists.
 */
import { describe, expect, it } from "vitest";
import { resolveEdFiSedmCapabilities, isEdFiSedmSurfaceActive } from "../connectors/edfi_sedm/capabilities.js";
import { EDFI_SEDM_SURFACES } from "../connectors/edfi_sedm/types.js";

describe("resolveEdFiSedmCapabilities", () => {
  it("flag off → every surface is DISABLED_BY_POLICY", () => {
    const states = resolveEdFiSedmCapabilities(false);
    expect(states).toHaveLength(EDFI_SEDM_SURFACES.length);
    for (const s of states) {
      expect(s.status).toBe("DISABLED_BY_POLICY");
      expect(s.reason).toBe("feature_flag_off");
    }
  });

  it("flag on → sourced surfaces are ACTIVE; IDEA_EVENTS and SERVICE_DELIVERY are honestly NOT_AVAILABLE_SOURCE", () => {
    const states = resolveEdFiSedmCapabilities(true);
    const byName = Object.fromEntries(states.map((s) => [s.surface, s]));
    expect(byName.STUDENT_IEP.status).toBe("ACTIVE");
    expect(byName.STUDENT_IEP_GOALS.status).toBe("ACTIVE");
    expect(byName.SERVICE_PRESCRIPTIONS.status).toBe("ACTIVE");
    expect(byName.IDEA_EVENTS.status).toBe("NOT_AVAILABLE_SOURCE");
    expect(byName.IDEA_EVENTS.reason).toBe("no_iep_svc_canonical_read_route");
    expect(byName.SERVICE_DELIVERY.status).toBe("NOT_AVAILABLE_SOURCE");
    expect(byName.SERVICE_DELIVERY.reason).toBe("no_iep_svc_canonical_read_route");
  });

  it("never claims an unsourced surface is usable, even when asked", () => {
    const states = resolveEdFiSedmCapabilities(true);
    expect(isEdFiSedmSurfaceActive(states, "IDEA_EVENTS")).toBe(false);
    expect(isEdFiSedmSurfaceActive(states, "SERVICE_DELIVERY")).toBe(false);
    expect(isEdFiSedmSurfaceActive(states, "STUDENT_IEP")).toBe(true);
  });
});
