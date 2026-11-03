import * as React from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight } from "lucide-react";
import { TutorAvatar } from "@/components/brand/TutorAvatar";
import type { Tutor } from "@/lib/tutors";

/** Directory card linking to a tutor's sub-page. Accent colors are per-tutor (inline styles). */
export async function TutorCard({ tutor }: { tutor: Tutor }) {
  const tc = await getTranslations("marketing.common");
  return (
    <Link
      href={`/tutors/${tutor.slug}`}
      className="group flex flex-col rounded-card border border-default bg-card p-5 transition hover:bg-surface-hover motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      style={{ ["--tc" as string]: tutor.color }}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-[46px] shrink-0 place-items-center rounded-lg text-2xl" style={{ background: tutor.bg }}>
          <TutorAvatar slug={tutor.slug} size={44} />
        </span>
        <div className="min-w-0">
          <div className="font-heading text-lg font-bold text-ink">{tutor.name}</div>
          <div className="text-xs font-extrabold" style={{ color: tutor.color }}>{tutor.subject}</div>
        </div>
      </div>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-muted">{tutor.tagline}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-extrabold transition group-hover:gap-2.5" style={{ color: tutor.color }}>
        {tc("meet", { name: tutor.name })} <ArrowRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}
