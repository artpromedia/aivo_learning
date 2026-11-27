/**
 * WS1.3 — Explicit grade-target fallback tests.
 * Verifies all three fallback paths emit typed fallbackReason,
 * levelMeasured: false, measurementNotice: "level_not_yet_measured",
 * and invoke onFallback for logging/metrics instead of silently using enrolled grade.
 */
import { describe, expect, it, vi } from "vitest";
import { resolveGradeTargets } from "../adaptive/grade-target.js";

describe("WS1.3: resolveGradeTargets explicit fallbacks", () => {
  it("returns explicit placement_deferred reason when alignment placement is deferred", () => {
    const onFallback = vi.fn();
    const res = resolveGradeTargets({
      alignment: {
        grade_band: "7",
        placement_deferral: { status: "deferred" },
        delivery_levels: { math: "4" },
      },
      learnerGradeLevel: "7",
      subject: "math",
      onFallback,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.levelMeasured).toBe(false);
    expect(res.fallbackReason).toBe("placement_deferred");
    expect(res.measurementNotice).toBe("level_not_yet_measured");
    expect(onFallback).toHaveBeenCalledWith({
      reason: "placement_deferred",
      gradeTarget: "7",
      deliveryLevel: "7",
      subject: "math",
    });
  });

  it("returns explicit alignment_without_placement reason when alignment has grade_band only", () => {
    const onFallback = vi.fn();
    const res = resolveGradeTargets({
      alignment: { grade_band: "7" },
      learnerGradeLevel: "7",
      subject: "math",
      onFallback,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.levelMeasured).toBe(false);
    expect(res.fallbackReason).toBe("alignment_without_placement");
    expect(res.measurementNotice).toBe("level_not_yet_measured");
    expect(onFallback).toHaveBeenCalledWith({
      reason: "alignment_without_placement",
      gradeTarget: "7",
      deliveryLevel: "7",
      subject: "math",
    });
  });

  it("returns explicit no_alignment reason when curriculum_alignment is empty", () => {
    const onFallback = vi.fn();
    const res = resolveGradeTargets({
      alignment: null,
      learnerGradeLevel: "7",
      subject: "math",
      onFallback,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.levelMeasured).toBe(false);
    expect(res.fallbackReason).toBe("no_alignment");
    expect(res.measurementNotice).toBe("level_not_yet_measured");
    expect(onFallback).toHaveBeenCalledWith({
      reason: "no_alignment",
      gradeTarget: "7",
      deliveryLevel: "7",
      subject: "math",
    });
  });

  it("marks measured subject placements with levelMeasured=true and no fallbackReason", () => {
    const onFallback = vi.fn();
    const res = resolveGradeTargets({
      alignment: {
        grade_band: "7",
        delivery_levels: { math: "4", reading: "7" },
        delivery_levels_status: { math: "sufficient", reading: "sufficient" },
      },
      learnerGradeLevel: "7",
      subject: "math",
      onFallback,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.gradeTarget).toBe("7");
    expect(res.deliveryLevel).toBe("4");
    expect(res.levelMeasured).toBe(true);
    expect(res.fallbackReason).toBeUndefined();
    expect(res.measurementNotice).toBeUndefined();
    expect(onFallback).not.toHaveBeenCalled();
  });
});
