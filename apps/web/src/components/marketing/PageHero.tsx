import * as React from "react";

/**
 * Marketing sub-page hero (MarketingPages / FooterPages designs).
 * Eyebrow pill + headline + optional supporting line over a soft radial wash.
 * `center` matches MarketingPages; `left` matches the FooterPages layout.
 */
export function PageHero({
  eyebrow,
  title,
  sub,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  sub?: string;
  align?: "center" | "left";
}) {
  const centered = align === "center";
  return (
    <section className="bg-[radial-gradient(ellipse_70%_60%_at_65%_0%,#F1ECFD_0%,transparent_60%)]">
      <div className={`mx-auto max-w-[1200px] px-6 pb-7 pt-14 ${centered ? "text-center" : ""}`}>
        <span className="inline-block rounded-pill bg-surface px-4 py-2 text-sm font-extrabold text-muted-strong">
          {eyebrow}
        </span>
        <h1
          className={`mt-4 max-w-[760px] font-heading text-4xl font-bold leading-[1.07] tracking-[-0.5px] text-ink sm:text-5xl ${
            centered ? "mx-auto" : ""
          }`}
        >
          {title}
        </h1>
        {sub && (
          <p
            className={`mt-4 text-lg leading-relaxed text-muted ${
              centered ? "mx-auto max-w-[600px]" : "max-w-[620px]"
            }`}
          >
            {sub}
          </p>
        )}
      </div>
    </section>
  );
}
