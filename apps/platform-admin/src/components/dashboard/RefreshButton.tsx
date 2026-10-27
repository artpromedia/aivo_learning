"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { RotateCw } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Manual refresh — the ONLY auto-nothing control: it re-runs the server
 * readers via a full RSC refresh and announces the outcome politely. There is
 * no auto-refresh (no backing for one), so none is rendered.
 */
export function RefreshButton({ snapshotLabel }: { snapshotLabel: string }) {
  const t = useTranslations("platformOverview");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [announce, setAnnounce] = useState("");

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setAnnounce("");
          startTransition(() => {
            router.refresh();
            setAnnounce(t("refreshed", { label: snapshotLabel }));
          });
        }}
        disabled={pending}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-full border border-ws-border bg-white px-3.5 text-[12.5px] font-extrabold text-slate-700 transition motion-reduce:transition-none",
          "hover:bg-ws-pill-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
          "disabled:cursor-not-allowed disabled:opacity-60",
        )}
      >
        <RotateCw aria-hidden className={cn("h-3.5 w-3.5", pending ? "animate-spin motion-reduce:animate-none" : "")} />
        {pending ? t("refreshing") : t("refresh")}
      </button>
      <span aria-live="polite" className="sr-only">
        {announce}
      </span>
    </>
  );
}
