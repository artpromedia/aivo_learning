"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { AIVO_PAD_VARIANTS } from "@/lib/aivo-pad";
import styles from "./PadPages.module.css";

/**
 * Named product-finish swatch constant (Prompt 4 / Q3).
 * These hex values represent the five physical Aivo Pad finishes sampled from
 * official renders in `AIVO_PAD_VARIANTS`; they are product colours shown to
 * the buyer, not interface chrome.
 */
export const PAD_FINISH_SWATCHES = AIVO_PAD_VARIANTS.map(({ id, name, swatch, accentSwatch, images }) => {
  const alias = images.hero.split("/").pop()!.replace(/^hero-web-|\.png$/g, "");
  return {
    id,
    name,
    alias,
    image: `/gate3/pad/hero-web-${alias}.webp`,
    swatch,
    accentSwatch,
    swatchBackground: accentSwatch
      ? `linear-gradient(135deg, ${swatch} 50%, ${accentSwatch} 50%)`
      : swatch,
  };
});

export function PadFinishChooser({
  eyebrow,
  title,
  intro,
  colorLabel,
  groupLabel,
  waitlistEnabled,
  reserveHrefBase,
  reserveLabel,
  secondaryHref,
  secondaryLabel,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  colorLabel: string;
  groupLabel: string;
  waitlistEnabled: boolean;
  reserveHrefBase: string;
  reserveLabel: string;
  secondaryHref: string;
  secondaryLabel: string;
}) {
  const [finish, setFinish] = React.useState(PAD_FINISH_SWATCHES[0]!);

  React.useEffect(() => {
    function readColor() {
      const color = new URLSearchParams(window.location.search).get("color");
      const found = PAD_FINISH_SWATCHES.find((f) => f.id === color || f.alias === color);
      if (found) setFinish(found);
    }
    readColor();
    window.addEventListener("popstate", readColor);
    return () => window.removeEventListener("popstate", readColor);
  }, []);

  function select(next: (typeof PAD_FINISH_SWATCHES)[number]) {
    setFinish(next);
    const url = new URL(window.location.href);
    url.searchParams.set("color", next.id);
    window.history.replaceState(null, "", url);
  }

  return (
    <section className={styles.hero}>
      <div className={styles.intro}>
        <p className={styles.eyebrow}>{eyebrow}</p>
        <h1>{title}</h1>
        <p>{intro}</p>
        <p className={styles.colorLine}>
          {colorLabel} <strong aria-live="polite">{finish.name}</strong>
        </p>
        <div className={styles.swatches} role="group" aria-label={groupLabel}>
          {PAD_FINISH_SWATCHES.map((f) => (
            <button
              key={f.id}
              type="button"
              className={styles.swatchBtn}
              aria-label={f.name}
              title={f.name}
              aria-pressed={finish.id === f.id}
              onClick={() => select(f)}
            >
              <span className={styles.swatchDot} style={{ background: f.swatchBackground }} />
            </button>
          ))}
        </div>
        <div className={styles.links}>
          {waitlistEnabled && (
            <Link
              className={styles.primary}
              href={`${reserveHrefBase}?color=${encodeURIComponent(finish.id)}`}
            >
              {reserveLabel}
            </Link>
          )}
          <Link href={secondaryHref}>{secondaryLabel}</Link>
        </div>
      </div>
      <Image
        className={styles.heroPhoto}
        src={finish.image}
        alt={`Aivo Pad in ${finish.name}`}
        width={1200}
        height={900}
        priority
        unoptimized
      />
    </section>
  );
}
