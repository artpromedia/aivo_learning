"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/** Dual-provisioning badge for therapist surfaces: district (teal) vs parent (amber). */
export function ProvisioningBadge({ value }: { value?: "district" | "parent" }) {
  const t = useTranslations("therapist.provisioning");
  if (!value) return null;
  return (
    <span
      className={cn(
        "shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold",
        value === "district" ? "bg-teal-50 text-teal-700" : "bg-amber-50 text-amber-700",
      )}
    >
      {t(value)}
    </span>
  );
}
