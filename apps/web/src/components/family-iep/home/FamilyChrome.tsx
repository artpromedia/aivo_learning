"use client";

/**
 * Small shared chrome for the W5 family screens (home, goal explanation,
 * progress explanation, documents & history): warm card, kicker, back pill,
 * offline banner, and the shared loading skeleton. Palette per the W5
 * handoff with the contrast fixes documented in familyHomeState.ts.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Skeleton } from "@/components/states/Skeleton";
import { useOnline } from "./useOnline";
import { WARM } from "./familyHomeState";

export function WarmCard({
  children,
  highlighted = false,
  className,
  ...rest
}: { children: React.ReactNode; highlighted?: boolean; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={["rounded-[22px] bg-white p-5", className].filter(Boolean).join(" ")}
      style={{
        border: highlighted ? `1.5px solid ${WARM.purpleBorder}` : `1px solid ${WARM.cardBorder}`,
        boxShadow: highlighted ? "0 10px 28px rgb(var(--brand-600-rgb)/0.10)" : undefined,
      }}
      {...rest}
    >
      {children}
    </div>
  );
}

export function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="text-[12px] font-extrabold uppercase"
      style={{ color: WARM.tertiary, letterSpacing: "0.05em" }}
    >
      {children}
    </div>
  );
}

/** Warm back pill (§6.2/§6.3 "← …'s plan"). Always a real navigation. */
export function BackPill({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-[44px] items-center gap-1.5 self-start rounded-full bg-white px-4 text-[12.5px] font-extrabold"
      style={{ border: `1.5px solid ${WARM.controlBorder}`, color: WARM.secondary }}
    >
      <span aria-hidden>←</span> {label}
    </Link>
  );
}

/**
 * W5 §6.15 offline banner — informational, driven ONLY by the browser's own
 * connectivity signal. Reading stays available; nothing is disabled here
 * (writes fail honestly at the transport with their own errors).
 */
export function OfflineBanner() {
  const t = useTranslations("familyIep.home");
  const online = useOnline();
  if (online) return null;
  return (
    <div
      role="status"
      className="rounded-[14px] px-4 py-2.5 text-[13px] font-bold"
      style={{ background: WARM.amberBg, border: `1.5px solid ${WARM.amberBorder}`, color: WARM.amberText }}
    >
      {t("offlineBanner")}
    </div>
  );
}

/** W5 §6.14 loading skeleton: title bar, journey block, two cards, status line. */
export function FamilyLoadingSkeleton() {
  const t = useTranslations("familyIep.home");
  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-4 p-5 sm:p-6">
      <Skeleton className="h-8 w-[55%] rounded-[10px]" />
      <Skeleton className="h-[88px] w-full rounded-[22px]" />
      <Skeleton className="h-[130px] w-full rounded-[22px]" />
      <Skeleton className="h-[130px] w-full rounded-[22px]" />
      <p role="status" className="text-center text-[13px] font-bold" style={{ color: WARM.tertiary }}>
        {t("loading")}
      </p>
    </div>
  );
}
