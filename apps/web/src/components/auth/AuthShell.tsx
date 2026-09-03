import * as React from "react";
import { ShieldCheck } from "lucide-react";
import { cn } from "@/lib/cn";

/** Two-column auth layout: form card (left) + mascot aside (right). */
export function AuthShell({
  children,
  aside,
  className,
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-[1040px] flex-col items-center gap-9 lg:flex-row",
        className,
      )}
    >
      <div className="w-full max-w-[520px] rounded-[30px] border border-white bg-card p-8 shadow-auth sm:p-10">
        {children}
      </div>
      {aside && <aside className="hidden flex-1 lg:block">{aside}</aside>}
    </div>
  );
}

export function AuthAside({
  heading,
  body,
  trust,
  mascot = "/assets/cloud-coach.png",
}: {
  heading: string;
  body: string;
  trust?: string;
  mascot?: string;
}) {
  return (
    <div className="flex flex-col justify-center px-2">
      <div className="mb-1 flex justify-center">
        <img
          src={mascot}
          alt=""
          aria-hidden
          className="ph-mask h-auto w-[290px] animate-floaty"
        />
      </div>
      <h2 className="font-heading text-3xl font-bold leading-tight text-ink">{heading}</h2>
      <p className="mt-3.5 max-w-sm text-base leading-relaxed text-muted-strong">{body}</p>
      {trust && (
        <div className="mt-5 flex max-w-sm items-center gap-3 rounded-input border border-teal-100 bg-teal-50 px-4 py-3.5">
          <ShieldCheck className="size-6 shrink-0 text-teal-600" aria-hidden />
          <span className="text-[13px] leading-snug text-slate-600">{trust}</span>
        </div>
      )}
    </div>
  );
}
