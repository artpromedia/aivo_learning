import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import type { Tutor } from "@/lib/tutors";

/** Directory card linking to a tutor's sub-page. Accent colors are per-tutor (inline styles). */
export async function TutorCard({ tutor }: { tutor: Tutor }) {
  const tc = await getTranslations("marketing.common");
  return (
    <Link
      href={`/tutors/${tutor.slug}`}
      className="group flex flex-col rounded-[20px] border border-[#EFEAF8] bg-white p-[22px] shadow-card transition hover:-translate-y-0.5 hover:shadow-purple"
      style={{ ["--tc" as string]: tutor.color }}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-[46px] shrink-0 place-items-center rounded-[13px] text-2xl" style={{ background: tutor.bg }}>
          {tutor.emoji}
        </span>
        <div className="min-w-0">
          <div className="font-heading text-lg font-bold text-[#1C1733]">{tutor.name}</div>
          <div className="text-[12.5px] font-extrabold" style={{ color: tutor.color }}>{tutor.subject}</div>
        </div>
      </div>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-[#5B5470]">{tutor.tagline}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 text-[13.5px] font-extrabold transition group-hover:gap-2.5" style={{ color: tutor.color }}>
        {tc("meet", { name: tutor.name })} <ArrowRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}
