import type { ApprovedGeneratedClip, GeneratedClipCacheKey } from "@aivo/lesson-media";
import { serializeGeneratedClipCacheKey, type TenantBudgetReservation } from "../../src/generated-clips.js";

interface ReserveClipCacheRecord {
  cacheKeyString: string;
  clip: ApprovedGeneratedClip;
  cachedAt: string;
  reuseCount: number;
}

/**
 * In-memory test double for the cross-learner cache for ahead-of-time reserve clips.
 * Only admits clips with `containsPersonalData === false` and a passed gate receipt.
 */
export class ReserveGeneratedClipStore {
  private readonly entries = new Map<string, ReserveClipCacheRecord>();

  get(key: GeneratedClipCacheKey): ApprovedGeneratedClip | null {
    const k = serializeGeneratedClipCacheKey(key);
    const rec = this.entries.get(k);
    if (!rec) return null;
    if (rec.clip.spec.containsPersonalData !== false || !rec.clip.gateReceipt.passed) {
      this.entries.delete(k);
      return null;
    }
    rec.reuseCount += 1;
    return { ...rec.clip, fromCache: true };
  }

  put(clip: ApprovedGeneratedClip, now = new Date()): boolean {
    if (clip.spec.containsPersonalData !== false || !clip.gateReceipt.passed) {
      return false;
    }
    const k = serializeGeneratedClipCacheKey(clip.spec.cacheKey);
    this.entries.set(k, {
      cacheKeyString: k,
      clip: { ...clip, fromCache: false },
      cachedAt: now.toISOString(),
      reuseCount: 0,
    });
    return true;
  }

  stats(): { cachedClips: number; totalReuses: number } {
    let totalReuses = 0;
    for (const rec of this.entries.values()) totalReuses += rec.reuseCount;
    return { cachedClips: this.entries.size, totalReuses };
  }
}

/**
 * In-memory test double for the daily USD cap for generated video clips. When a tenant reaches
 * its daily cap, clip generation is denied and the pipeline falls back to
 * `deterministic_video` (slideshow-only).
 */
export class TenantVideoBudgetTracker {
  private readonly defaultDailyCapUsd: number;
  private readonly tenantCaps = new Map<string, number>();
  private readonly spendByTenantDay = new Map<string, number>();

  constructor(opts: { defaultDailyCapUsd?: number; tenantCaps?: Record<string, number> } = {}) {
    this.defaultDailyCapUsd = Math.max(0, opts.defaultDailyCapUsd ?? 5.0);
    if (opts.tenantCaps) {
      for (const [tenantId, cap] of Object.entries(opts.tenantCaps)) {
        this.tenantCaps.set(tenantId, Math.max(0, cap));
      }
    }
  }

  private key(tenantId: string, day: string): string {
    return `${tenantId}::${day}`;
  }

  getDailyCapUsd(tenantId: string): number {
    return this.tenantCaps.get(tenantId) ?? this.defaultDailyCapUsd;
  }

  getSpentUsd(tenantId: string, now = new Date()): number {
    const day = now.toISOString().slice(0, 10);
    return this.spendByTenantDay.get(this.key(tenantId, day)) ?? 0;
  }

  tryReserveBudget(args: { tenantId: string; estimatedCostUsd: number; now?: Date }): TenantBudgetReservation {
    const day = (args.now ?? new Date()).toISOString().slice(0, 10);
    const k = this.key(args.tenantId, day);
    const cap = this.getDailyCapUsd(args.tenantId);
    const current = this.spendByTenantDay.get(k) ?? 0;
    const cost = Math.max(0, args.estimatedCostUsd);

    if (current + cost > cap + 1e-9) {
      return {
        allowed: false,
        tenantId: args.tenantId,
        day,
        spentUsd: Number(current.toFixed(4)),
        dailyCapUsd: cap,
        remainingUsd: Number(Math.max(0, cap - current).toFixed(4)),
        fallbackMode: "deterministic_video",
        reason: "clip_budget_exceeded",
      };
    }

    const next = Number((current + cost).toFixed(4));
    this.spendByTenantDay.set(k, next);
    return {
      allowed: true,
      tenantId: args.tenantId,
      day,
      spentUsd: next,
      dailyCapUsd: cap,
      remainingUsd: Number(Math.max(0, cap - next).toFixed(4)),
      fallbackMode: "deterministic_plus_generated_clips",
    };
  }
}
