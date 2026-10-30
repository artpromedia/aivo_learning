"use client";

/**
 * Specifications (#specs): six confirmed key-spec chips plus a toggleable full
 * table of group cards. Confirmed-only contract: rows come from i18n copy that
 * carries no numbers; the Performance & connectivity group renders a
 * to-be-announced note instead of rows, and the footnote explains that figures
 * land before launch. Never render an unconfirmed value.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { trackPadEvent } from "@/lib/pad-analytics";

const CHIP_TINTS = [
  { bg: "#FCE7F3", fg: "#EC4899" },
  { bg: "var(--brand-wash)", fg: "var(--brand-600)" },
  { bg: "#E6F7F4", fg: "#0D9488" },
  { bg: "#FEF7E6", fg: "#D97706" },
  { bg: "#EAF1FE", fg: "#2563EB" },
  { bg: "#ECFDF5", fg: "#10B981" },
];

const CHIP_ICONS: React.ReactNode[] = [
  <path key="display" d="M8 22h8M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />,
  <path key="stylus" d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />,
  <g key="privacy"><rect x="3" y="11" width="18" height="10" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></g>,
  <path key="bumper" d="M12 2 4 5v6c0 5 3.5 8 8 11 4.5-3 8-6 8-11V5l-8-3Z" />,
  <path key="battery" d="M13 2 3 14h7l-1 8 10-12h-7l1-8z" />,
  <path key="speakers" d="M11 5 6 9H2v6h4l5 4V5zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14" />,
];

export function PadSpecsSection() {
  const t = useTranslations("marketing.aivoPad.specs");
  const [open, setOpen] = React.useState(false);
  const chips = t.raw("chips") as { title: string; sub: string }[];
  const groups = t.raw("groups") as { title: string; rows: { k: string; v: string }[]; note?: string }[];

  return (
    <section id="specs" aria-labelledby="pad-specs" className="border-y border-[#F0EEF6] bg-[#FBFAFE] py-[70px]">
      <div className="mx-auto max-w-[1200px] px-6">
        <div className="mb-[26px] flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <div className="mb-2.5 text-[12.5px] font-extrabold uppercase tracking-[2.2px] text-primary">{t("eyebrow")}</div>
            <h2 id="pad-specs" className="font-heading text-4xl font-bold text-ink">{t("title")}</h2>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !open;
              setOpen(next);
              if (next) trackPadEvent({ event: "specifications_opened" });
            }}
            aria-expanded={open}
            aria-controls="pad-spec-table"
            className="rounded-pill border-[1.5px] border-[#E4DDF4] bg-white px-[22px] py-3 font-heading text-[15px] font-semibold text-primary transition hover:border-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {open ? t("hideAll") : t("showAll")}
          </button>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {chips.map((c, i) => (
            <div key={c.title} className="flex items-center gap-[13px] rounded-2xl border border-[#EFEAF8] bg-white px-[17px] py-[15px]">
              <span aria-hidden className="grid size-[42px] flex-none place-items-center rounded-xl" style={{ background: CHIP_TINTS[i % CHIP_TINTS.length].bg }}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={CHIP_TINTS[i % CHIP_TINTS.length].fg} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {CHIP_ICONS[i % CHIP_ICONS.length]}
                </svg>
              </span>
              <div>
                <div className="text-[14.5px] font-extrabold text-ink">{c.title}</div>
                <div className="text-[13px] text-[#8A82A0]">{c.sub}</div>
              </div>
            </div>
          ))}
        </div>

        {open && (
          <>
            <div id="pad-spec-table" className="mt-[30px] grid gap-[18px] lg:grid-cols-2">
              {groups.map((g) => (
                <div key={g.title} className="rounded-[18px] border border-[#EFEAF8] bg-white px-6 py-[22px]">
                  <div className="mb-3 font-heading text-[17px] font-semibold text-ink">{g.title}</div>
                  {g.rows.map((r) => (
                    <div key={r.k} className="grid grid-cols-[150px_1fr] gap-3.5 border-t border-[#F5F2FB] py-[9px] text-[14.5px]">
                      <span className="font-bold text-[#8A82A0]">{r.k}</span>
                      <span className="font-semibold text-[#2A2540]">{r.v}</span>
                    </div>
                  ))}
                  {g.note && <div className="border-t border-[#F5F2FB] pb-0.5 pt-[9px] text-sm font-semibold italic text-[#A8A2BC]">{g.note}</div>}
                </div>
              ))}
            </div>
            <div className="mt-[18px] text-[13.5px] text-[#A8A2BC]">{t("footnote")}</div>
          </>
        )}
      </div>
    </section>
  );
}
