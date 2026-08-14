/**
 * Ed-Fi SEDM 6.1 capability ladder — mirrors `instructional/capabilities.ts`:
 * a capability is only ever ACTIVE when the flag is on AND iep-svc actually
 * exposes a canonical read route for that surface. iep-svc now exposes a
 * learner-scoped read route for all five surfaces (IDEA_EVENTS and
 * SERVICE_DELIVERY joined STUDENT_IEP / STUDENT_IEP_GOALS /
 * SERVICE_PRESCRIPTIONS once `listIepLearnerIdeaEvents` /
 * `listIepLearnerServiceDeliveries` shipped), so every surface is ACTIVE
 * when the flag is on — `NOT_AVAILABLE_SOURCE` stays reachable in the type
 * for a future surface that genuinely has no route yet.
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

  it("flag on → every surface is ACTIVE, including IDEA_EVENTS and SERVICE_DELIVERY now that iep-svc sources them", () => {
    const states = resolveEdFiSedmCapabilities(true);
    const byName = Object.fromEntries(states.map((s) => [s.surface, s]));
    expect(byName.STUDENT_IEP.status).toBe("ACTIVE");
    expect(byName.STUDENT_IEP_GOALS.status).toBe("ACTIVE");
    expect(byName.SERVICE_PRESCRIPTIONS.status).toBe("ACTIVE");
    expect(byName.IDEA_EVENTS.status).toBe("ACTIVE");
    expect(byName.SERVICE_DELIVERY.status).toBe("ACTIVE");
    for (const s of states) {
      expect(s.reason).toBeUndefined();
    }
  });

  it("reports every surface usable once sourced and flag-enabled", () => {
    const states = resolveEdFiSedmCapabilities(true);
    expect(isEdFiSedmSurfaceActive(states, "IDEA_EVENTS")).toBe(true);
    expect(isEdFiSedmSurfaceActive(states, "SERVICE_DELIVERY")).toBe(true);
    expect(isEdFiSedmSurfaceActive(states, "STUDENT_IEP")).toBe(true);
  });

  it("never reports a surface ACTIVE while the flag is off, even a sourced one", () => {
    const states = resolveEdFiSedmCapabilities(false);
    expect(isEdFiSedmSurfaceActive(states, "IDEA_EVENTS")).toBe(false);
    expect(isEdFiSedmSurfaceActive(states, "SERVICE_DELIVERY")).toBe(false);
  });
});
