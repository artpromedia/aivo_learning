"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Users, HeartHandshake, Brain, GraduationCap, ArrowUpCircle, RefreshCw, type LucideIcon } from "lucide-react";
import type { TeamEntitlements, RoleSeatEntitlement, CollaborationSeatRole } from "@/lib/contracts/types";
import { cn } from "@/lib/cn";

const ROLE_ORDER: CollaborationSeatRole[] = ["parent", "caregiver", "therapist", "teacher"];
const ROLE_ICON: Record<CollaborationSeatRole, LucideIcon> = {
  parent: Users,
  caregiver: HeartHandshake,
  therapist: Brain,
  teacher: GraduationCap,
};

function occupied(s: RoleSeatEntitlement): number {
  return s.activeCount + s.pendingReservedCount + s.suspendedCount;
}

/**
 * Per-role "X of Y" seat usage for a learner's care team, with deterministic
 * upgrade / replace hints. Reads the canonical entitlement snapshot from
 * family-svc (server-authoritative). Localized via the `team.seats` namespace;
 * counts use ICU plurals so "1 seat / 2 seats / No seats" render correctly per
 * locale (incl. RTL for Arabic, which inherits the surrounding `dir`).
 */
export function TeamSeatUsage({
  entitlements,
  onUpgrade,
}: {
  entitlements: TeamEntitlements | null | undefined;
  onUpgrade?: (recommendedPlanId: string | null, role: CollaborationSeatRole) => void;
}) {
  const t = useTranslations("team.seats");
  if (!entitlements) return null;

  return (
    <section aria-label={t("title")} className="rounded-[20px] border border-default bg-card p-5 shadow-card sm:p-6">
      <div className="font-heading text-[17px] font-bold text-ink">{t("title")}</div>
      <p className="mt-0.5 text-[13px] text-muted">{t("subtitle")}</p>

      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {ROLE_ORDER.map((role) => {
          const seat = entitlements.roles?.[role];
          if (!seat) return null;
          const Icon = ROLE_ICON[role];
          const used = occupied(seat);
          const unlimited = seat.limit === null;
          const full = !unlimited && (seat.availableCount ?? 0) <= 0;
          const roleWordSingular = t("roleLabel." + role, { count: 1 }).toLowerCase();
          const isEnterprise = entitlements.sponsorshipType === "enterprise";

          return (
            <li
              key={role}
              className={cn(
                "rounded-[14px] border p-3.5",
                full ? "border-amber-200 bg-amber-50/60" : "border-default bg-surface/40",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-[13.5px] font-extrabold text-ink">
                  <Icon className="size-[17px] text-muted-strong" aria-hidden />
                  {t("roleLabel." + role, { count: 2 })}
                </span>
                <span className={cn("text-[13px] font-bold tabular-nums", full ? "text-amber-700" : "text-muted-strong")}>
                  {unlimited ? t("usageUnlimited", { used }) : t("usage", { used, limit: seat.limit })}
                </span>
              </div>

              {/* segmented seat meter */}
              {!unlimited && seat.limit! > 0 && (
                <div className="mt-2 flex gap-1" aria-hidden>
                  {Array.from({ length: seat.limit! }).map((_, i) => (
                    <span
                      key={i}
                      className={cn(
                        "h-1.5 flex-1 rounded-full",
                        i < seat.activeCount
                          ? "bg-primary"
                          : i < seat.activeCount + seat.pendingReservedCount
                            ? "bg-primary/40"
                            : i < used
                              ? "bg-amber-400"
                              : "bg-default",
                      )}
                    />
                  ))}
                </div>
              )}

              <div className="mt-2 text-[12px] text-muted">
                {t("available", {
                  count: unlimited ? 99 : Math.max(0, seat.availableCount ?? 0),
                  role: roleWordSingular,
                })}
              </div>

              {/* full → upgrade or replace / enterprise → org admin */}
              {full && (
                <div className="mt-2">
                  {isEnterprise ? (
                    <p className="text-[12px] font-semibold text-amber-800">{t("enterprise.contactAdmin")}</p>
                  ) : seat.recommendedPlanId ? (
                    <button
                      type="button"
                      onClick={() => onUpgrade?.(seat.recommendedPlanId, role)}
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-primary/40 bg-primary/5 px-3 py-1.5 text-[12px] font-extrabold text-primary-dark hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <ArrowUpCircle className="size-3.5" aria-hidden />
                      {role === "parent" && seat.recommendedPlanId === "premium"
                        ? t("upgrade.secondParentPremium")
                        : seat.recommendedPlanId === "pro"
                          ? t("upgrade.toPro", { role: roleWordSingular })
                          : t("upgrade.toPremium", { role: roleWordSingular })}
                    </button>
                  ) : (
                    <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-amber-800">
                      <RefreshCw className="size-3.5" aria-hidden />
                      {t("full.replaceHint", { role: roleWordSingular })}
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
