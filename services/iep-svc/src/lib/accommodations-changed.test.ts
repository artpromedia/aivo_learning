/**
 * DV2-2 (SE-05): Producer tests for `iep.plan.accommodations_changed` on
 * initial activation and amendment.
 */
import { describe, expect, it } from "vitest";
import {
  buildAccommodationsChangedPayload,
  mapAccommodationNameToSupportToken,
} from "./accommodations-changed.js";

describe("DV2-2: iep.plan.accommodations_changed producer", () => {
  it("maps known IEP accommodation labels to canonical AIVO support tokens and counts unmapped ones without leaking text", () => {
    expect(mapAccommodationNameToSupportToken("Read Aloud")).toBe("read_aloud");
    expect(mapAccommodationNameToSupportToken("Extended Time (1.5x)")).toBeNull();
    expect(mapAccommodationNameToSupportToken("Time and a half")).toBe("extended_time");
    expect(mapAccommodationNameToSupportToken("Chunked tasks")).toBe("chunking");
    expect(mapAccommodationNameToSupportToken("Preferential seating near door")).toBeNull();
  });

  it("emits activated with added tokens and unmappedCount on initial activation", () => {
    const { payload, shouldEmit } = buildAccommodationsChangedPayload({
      tenantId: "t1",
      learnerId: "l1",
      planId: "p1",
      planVersionId: "v1",
      change: "activated",
      currentAccommodations: [
        { name: "Read aloud" },
        { name: "Extended time" },
        { name: "Preferential seating near front" },
      ],
      priorAccommodations: [],
      occurredAt: "2026-12-14T12:00:00.000Z",
    });

    expect(shouldEmit).toBe(true);
    expect(payload).toEqual({
      tenantId: "t1",
      learnerId: "l1",
      planId: "p1",
      planVersionId: "v1",
      planType: "iep",
      change: "activated",
      added: ["extended_time", "read_aloud"],
      removed: [],
      unmappedCount: 1,
      occurredAt: "2026-12-14T12:00:00.000Z",
    });
    expect(JSON.stringify(payload)).not.toContain("Preferential seating");
  });

  it("emits amended with exact added and removed tokens when an amendment changes accommodations", () => {
    const { payload, shouldEmit } = buildAccommodationsChangedPayload({
      tenantId: "t1",
      learnerId: "l1",
      planId: "p1",
      planVersionId: "v2",
      change: "amended",
      currentAccommodations: [{ name: "Read aloud" }, { name: "Graphic organizer" }],
      priorAccommodations: [{ name: "Read aloud" }, { name: "Extended time" }],
      occurredAt: "2026-12-14T13:00:00.000Z",
    });

    expect(shouldEmit).toBe(true);
    expect(payload.change).toBe("amended");
    expect(payload.added).toEqual(["graphic_organizer"]);
    expect(payload.removed).toEqual(["extended_time"]);
  });

  it("does not emit when an amendment leaves accommodations unchanged", () => {
    const { shouldEmit } = buildAccommodationsChangedPayload({
      tenantId: "t1",
      learnerId: "l1",
      planId: "p1",
      planVersionId: "v3",
      change: "amended",
      currentAccommodations: [{ name: "Read aloud" }],
      priorAccommodations: [{ name: "Text to speech" }],
      occurredAt: "2026-12-14T14:00:00.000Z",
    });

    expect(shouldEmit).toBe(false);
  });
});
