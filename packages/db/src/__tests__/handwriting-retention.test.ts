import { describe, expect, it, vi } from "vitest";
import {
  HANDWRITING_DATA_CLASSES,
  HANDWRITING_RETENTION_MAX_MONTHS,
  handwritingRetentionMonths,
  loadTenantHandwritingRetention,
} from "../handwriting-retention.js";

describe("handwriting retention policy", () => {
  it("defaults invalid and missing month settings to the owner maximum", () => {
    expect(HANDWRITING_RETENTION_MAX_MONTHS).toBe(12);
    for (const value of [undefined, "", "invalid", "0", "-1", "1.5"]) {
      expect(handwritingRetentionMonths({ HANDWRITING_RETENTION_MONTHS: value })).toBe(12);
    }
  });

  it("uses valid month settings and clamps above twelve", () => {
    expect(handwritingRetentionMonths({ HANDWRITING_RETENTION_MONTHS: "1" })).toBe(1);
    expect(handwritingRetentionMonths({ HANDWRITING_RETENTION_MONTHS: "8" })).toBe(8);
    expect(handwritingRetentionMonths({ HANDWRITING_RETENTION_MONTHS: "12" })).toBe(12);
    expect(handwritingRetentionMonths({ HANDWRITING_RETENTION_MONTHS: "13" })).toBe(12);
    expect(handwritingRetentionMonths({ HANDWRITING_RETENTION_MONTHS: "999" })).toBe(12);
  });

  it("loads shorter tenant periods capped at 365 days and tenant holds", async () => {
    const rows = [
      { tenantId: "tenant-short", retentionDays: 30, legalHold: false },
      { tenantId: "tenant-long", retentionDays: 400, legalHold: false },
      { tenantId: "tenant-held", retentionDays: 90, legalHold: true },
      { tenantId: null, retentionDays: 15, legalHold: false },
    ];
    const where = vi.fn().mockResolvedValue(rows);
    const from = vi.fn(() => ({ where }));
    const db = { select: vi.fn(() => ({ from })) };

    const result = await loadTenantHandwritingRetention(db, HANDWRITING_DATA_CLASSES.turnedInWork);

    expect(db.select).toHaveBeenCalledOnce();
    expect(result.shorterDays).toEqual(new Map([["tenant-short", 30], ["tenant-long", 365]]));
    expect(result.heldTenants).toEqual(new Set(["tenant-held"]));
  });
});
