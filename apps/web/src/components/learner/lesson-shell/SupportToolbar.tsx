"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Cloud, Hand, MessageCircle, RefreshCw, Volume2, type LucideIcon } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

export interface SupportToolbarProps {
  tutor: TutorShellIdentity;
  stars: number;
  variant: "rail" | "row";
  onStuck: () => void;
  onAnotherWay: () => void;
  onReadAloud: () => void;
  onBreak: () => void;
  onAskTutor: () => void;
}

/**
 * The five always-available supports in fixed order (specs/01 §2):
 * stuck → another way → read aloud → break → ask tutor. 56px min targets,
 * icon+word pairing everywhere.
 */
export function SupportToolbar({ tutor, stars, variant, onStuck, onAnotherWay, onReadAloud, onBreak, onAskTutor }: SupportToolbarProps) {
  const t = useTranslations("learner.lesson");
  const tools: Array<{ key: string; icon: LucideIcon; label: string; onClick: () => void }> = [
    { key: "stuck", icon: Hand, label: t("imStuck"), onClick: onStuck },
    { key: "another", icon: RefreshCw, label: t("supportAnotherWay"), onClick: onAnotherWay },
    { key: "read", icon: Volume2, label: t("supportReadAloud"), onClick: onReadAloud },
    { key: "break", icon: Cloud, label: t("takeBreak"), onClick: onBreak },
    { key: "ask", icon: MessageCircle, label: t("askTutor", { tutor: tutor.name }), onClick: onAskTutor },
  ];

  if (variant === "row") {
    return (
      <div className="flex items-stretch gap-2 overflow-x-auto py-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tools.map(({ key, icon: Icon, label, onClick }) => (
          <button
            key={key}
            type="button"
            onClick={onClick}
            aria-label={label}
            className={cn(
              "flex min-h-[56px] min-w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-[14px] border border-subtle bg-white px-2.5 py-1.5 text-[10.5px] font-extrabold text-ink shadow-card hover:bg-surface",
              FOCUS_RING,
            )}
            style={ringStyle(tutor.color)}
          >
            <Icon className="size-[18px]" style={{ color: tutor.color }} aria-hidden />
            <span className="max-w-[92px] truncate">{label}</span>
          </button>
        ))}
        <span className="inline-flex min-h-[56px] shrink-0 items-center gap-1.5 rounded-[14px] border border-subtle bg-white px-3 text-[11px] font-extrabold text-ink shadow-card">
          <span aria-hidden>⭐</span> {t("starsLabel", { count: stars })}
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {tools.map(({ key, icon: Icon, label, onClick }) => (
        <button
          key={key}
          type="button"
          onClick={onClick}
          className={cn(
            "flex min-h-[56px] w-full items-center gap-2.5 rounded-[16px] border border-subtle bg-white px-3 text-left text-[12.5px] font-extrabold text-ink shadow-card transition hover:bg-surface",
            FOCUS_RING,
          )}
          style={ringStyle(tutor.color)}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: tutor.tint, color: tutor.color }}>
            <Icon className="size-[18px]" aria-hidden />
          </span>
          {label}
        </button>
      ))}
      <div className="rounded-[16px] border border-subtle bg-white p-3.5 text-center shadow-card">
        <div className="text-[24px] leading-none" aria-hidden>
          ⭐
        </div>
        <div className="mt-1 text-[12.5px] font-extrabold text-ink">{t("starsLabel", { count: stars })}</div>
      </div>
    </div>
  );
}
