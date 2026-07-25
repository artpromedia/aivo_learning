"use client";

/**
 * AIVO Pad hero: crossfading product stage + 7-view thumbnail rail + lightbox
 * (Esc / arrow keys), and the buy panel with the accessible color selector.
 * High-fidelity port of AivoPad.dc.html's hero; state shared via PadColorProvider.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { AIVO_PAD_CONFIG, AIVO_PAD_VARIANTS, padPriceDisplay } from "@/lib/aivo-pad";
import { trackPadEvent } from "@/lib/pad-analytics";
import { usePadColor, usePadColorSelect } from "./pad-color-context";
import { PadPrimaryCta, PadReserveLink } from "./PadReserveCta";

interface PadView {
  id: string;
  /** Static image for detail views; null = the selected variant's hero render. */
  src: string | null;
}

const VIEWS: PadView[] = [
  { id: "front", src: null },
  { id: "rear", src: "/assets/pad/rear-lavender.png" },
  { id: "side", src: "/assets/pad/side-lavender.png" },
  { id: "kickstand", src: "/assets/pad/detail-kickstand-charcoal.png" },
  { id: "privacy", src: "/assets/pad/privacy-macro.png" },
  { id: "stylus", src: "/assets/pad/detail-stylus-charcoal.png" },
  { id: "lifestyle", src: "/assets/pad/lifestyle-desk.png" },
];

export function PadHeroSection() {
  const t = useTranslations("marketing.aivoPad");
  const { colorId, variant } = usePadColor();
  const selectColor = usePadColorSelect();
  const [viewIdx, setViewIdx] = React.useState(0);
  const [lightbox, setLightbox] = React.useState(false);
  const reducedMotion = useReducedMotion();
  const zoomBtnRef = React.useRef<HTMLButtonElement>(null);
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement>(null);

  const viewSrc = React.useCallback(
    (i: number) => VIEWS[i].src ?? variant.images.hero,
    [variant],
  );
  const viewAlt = React.useCallback(
    (i: number) => t(`gallery.alts.${VIEWS[i].id}`, { name: variant.name }),
    [t, variant],
  );

  // Two-layer crossfade: the hidden layer receives the incoming image and the
  // opacity flip happens in one commit; CSS transition renders the fade
  // (0ms under prefers-reduced-motion). No layout shift — both layers are
  // absolutely positioned inside the fixed-height stage.
  const [layers, setLayers] = React.useState<{ a: string; b: string; showB: boolean }>(() => ({
    a: AIVO_PAD_VARIANTS[0].images.hero,
    b: "",
    showB: false,
  }));
  const currentSrc = layers.showB ? layers.b : layers.a;
  const stageTo = React.useCallback(
    (src: string) => {
      setLayers((prev) => {
        const cur = prev.showB ? prev.b : prev.a;
        if (cur === src) return prev;
        new Image().src = src; // fire-and-forget preload; never gates state
        return prev.showB ? { ...prev, a: src, showB: false } : { ...prev, b: src, showB: true };
      });
    },
    [],
  );

  React.useEffect(() => {
    stageTo(viewSrc(viewIdx));
  }, [colorId, viewIdx, stageTo, viewSrc]);

  // Selecting a color returns the stage to the variant front view.
  const prevColor = React.useRef(colorId);
  React.useEffect(() => {
    if (prevColor.current !== colorId) {
      prevColor.current = colorId;
      setViewIdx(0);
    }
  }, [colorId]);

  const selectView = React.useCallback((i: number) => {
    setViewIdx(i);
    trackPadEvent({ event: "product_gallery_image_viewed", view: VIEWS[i].id });
  }, []);

  React.useEffect(() => {
    trackPadEvent({ event: "aivo_pad_page_viewed", color: colorId });
    // Idle-preload every variant hero for instant swatch switches.
    const idle = setTimeout(() => AIVO_PAD_VARIANTS.forEach((v) => (new Image().src = v.images.hero)), 1600);
    return () => clearTimeout(idle);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- page-view fires once
  }, []);

  // Lightbox keyboard support: Esc closes, arrows step through views, Tab is
  // trapped inside the dialog (aria-modal declares the page inert — make it
  // true). Focus moves to the close button on open and back to Zoom on close.
  React.useEffect(() => {
    if (!lightbox) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(false);
      if (e.key === "ArrowRight") selectView((viewIdx + 1) % VIEWS.length);
      if (e.key === "ArrowLeft") selectView((viewIdx + VIEWS.length - 1) % VIEWS.length);
      if (e.key === "Tab") {
        const focusables = dialogRef.current?.querySelectorAll<HTMLElement>("button");
        if (!focusables || focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (e.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      zoomBtnRef.current?.focus();
    };
  }, [lightbox, viewIdx, selectView]);

  const price = padPriceDisplay(AIVO_PAD_CONFIG);
  const priceLine =
    price.status === "unannounced"
      ? t("price.unannounced.line")
      : t(`price.${price.status}.line`, { price: `$${(AIVO_PAD_CONFIG.basePrice ?? 0).toLocaleString("en-US")}` });
  const fade = reducedMotion ? 0 : 260;
  const layerBase: React.CSSProperties = {
    position: "absolute",
    inset: "3% 3% 4%",
    backgroundSize: "contain",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
    transition: `opacity ${fade}ms ease`,
  };

  return (
    <section className="bg-[radial-gradient(ellipse_60%_55%_at_78%_0%,#F1ECFD_0%,transparent_62%)] pb-9 pt-12">
      <div className="mx-auto grid max-w-[1200px] gap-[52px] px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
        {/* Stage + thumbnails */}
        <div className="min-w-0">
          <div className="relative h-[380px] overflow-hidden rounded-[28px] border border-[#EFEAF8] bg-[radial-gradient(ellipse_90%_80%_at_50%_20%,#F8F6FD_0%,#F3F0FA_100%)] lg:h-[560px]">
            <div role="img" aria-label={viewAlt(viewIdx)} style={{ ...layerBase, backgroundImage: `url("${layers.a}")`, opacity: layers.showB ? 0 : 1 }} />
            <div aria-hidden style={{ ...layerBase, backgroundImage: layers.b ? `url("${layers.b}")` : undefined, opacity: layers.showB ? 1 : 0, visibility: layers.b ? undefined : "hidden" }} />
            <span className="absolute left-4 top-4 rounded-pill border border-[#EFEAF8] bg-white/85 px-3.5 py-[7px] text-[13px] font-extrabold text-[#4B4663] backdrop-blur-sm">
              AIVO Pad · {variant.name}
            </span>
            <button
              type="button"
              ref={zoomBtnRef}
              onClick={() => {
                setLightbox(true);
                trackPadEvent({ event: "product_image_zoomed", view: VIEWS[viewIdx].id });
              }}
              aria-label={t("gallery.zoomAria")}
              className="absolute bottom-4 right-4 inline-flex items-center gap-[7px] rounded-pill border border-[#E4DDF4] bg-white/90 px-4 py-[9px] text-[13px] font-extrabold text-[#4B4663] transition hover:border-[#C4B5FD] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3M11 8v6M8 11h6" />
              </svg>
              {t("gallery.zoom")}
            </button>
          </div>
          <div role="group" aria-label={t("gallery.groupLabel")} className="mt-3.5 flex gap-2.5 overflow-x-auto px-0.5 pb-2 pt-1">
            {VIEWS.map((v, i) => (
              <button
                key={v.id}
                type="button"
                onClick={() => selectView(i)}
                aria-label={t(`gallery.views.${v.id}`, { name: variant.name })}
                aria-pressed={i === viewIdx}
                className={`h-16 w-[88px] flex-none rounded-[14px] border-2 bg-cover bg-center ${i === viewIdx ? "border-primary" : "border-[#EFEAF8]"} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
                style={{ backgroundColor: "#F6F4FB", backgroundImage: `url("${viewSrc(i)}")` }}
              />
            ))}
          </div>
          <div className="mt-0.5 text-[12.5px] text-[#A8A2BC]">{t("gallery.detailNote")}</div>
        </div>

        {/* Buy panel */}
        <div className="min-w-0">
          <span className="mb-[18px] inline-flex items-center gap-2 rounded-pill bg-[#F3EEFE] px-4 py-2 text-[12.5px] font-extrabold uppercase tracking-[2px] text-primary">
            {t("hero.eyebrow")}
          </span>
          <h1 className="mb-2.5 font-heading text-[54px] font-bold leading-[1.02] tracking-[-1px] text-[#1C1733]">{AIVO_PAD_CONFIG.name}</h1>
          <div className="mb-3.5 font-heading text-2xl font-semibold text-primary">{t("hero.tagline")}</div>
          <p className="mb-[22px] max-w-[470px] text-[16.5px] leading-relaxed text-[#5B5470]">{t("hero.support")}</p>

          <div className="mb-1.5 flex flex-wrap items-baseline gap-3.5">
            <span className="font-heading text-[26px] font-bold text-[#1C1733]">{priceLine}</span>
            <span className="inline-flex items-center gap-[7px] rounded-pill bg-[#ECFDF5] px-3 py-[5px] text-[12.5px] font-extrabold text-[#059669]">
              <span aria-hidden className="size-[7px] rounded-full bg-emerald-500" />
              {t("hero.availability")}
            </span>
          </div>
          <div className="mb-[22px] text-[13.5px] font-semibold text-[#8A82A0]">{t(`price.${price.status}.sub`)}</div>

          <div className="border-t border-[#F0EEF6] pt-5">
            <div className="mb-3 flex items-center gap-2.5">
              <span className="text-[14.5px] font-extrabold text-[#1C1733]">{t("hero.colorLabel")}</span>
              <span className="text-[14.5px] font-bold text-primary">{variant.name}</span>
            </div>
            <div role="group" aria-label={t("hero.chooseColor")} className="flex flex-wrap gap-2">
              {AIVO_PAD_VARIANTS.map((v) => {
                const on = v.id === colorId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => selectColor(v.id)}
                    aria-label={t("hero.selectColor", { name: v.name })}
                    aria-pressed={on}
                    className="flex w-[78px] flex-none flex-col items-center gap-[7px] rounded-xl py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span
                      aria-hidden
                      className="relative block size-11 rounded-full border-[3px] border-white"
                      style={{ background: v.swatch, boxShadow: `0 0 0 2px ${on ? "#7C3AED" : "#E4DDF4"}, 0 4px 10px rgba(30,20,60,0.14)` }}
                    >
                      {v.accentSwatch && (
                        <span
                          className="absolute -bottom-[3px] -right-[3px] size-[15px] rounded-full border-[2.5px] border-white"
                          style={{ background: v.accentSwatch }}
                        />
                      )}
                    </span>
                    <span className={`text-center text-[11.5px] leading-tight ${on ? "font-extrabold text-primary" : "font-semibold text-[#6B6485]"}`}>{v.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-3.5 mt-5 flex flex-wrap gap-[13px]">
            <PadPrimaryCta placement="hero" className="px-8 py-[15px] text-[17px]">
              {t("common.cta")}
            </PadPrimaryCta>
            <a
              href="#specs"
              onClick={() => trackPadEvent({ event: "specifications_opened", via: "hero_link" })}
              className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-[#E4DDF4] bg-white px-[26px] py-[15px] font-heading text-[17px] font-semibold text-[#1C1733] transition hover:border-[#C4B5FD] hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("hero.viewSpecs")}
            </a>
          </div>
          <div className="flex items-center gap-[9px] text-sm font-semibold text-[#8A82A0]">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 2 4 5v6c0 5 3.5 8 8 11 4.5-3 8-6 8-11V5l-8-3Z" />
            </svg>
            {AIVO_PAD_CONFIG.depositEnabled
              ? t("hero.trustDeposit", { amount: `$${AIVO_PAD_CONFIG.minDeposit}` })
              : t("hero.trustFree")}
          </div>
          {AIVO_PAD_CONFIG.depositEnabled && (
            <div className="mt-3 rounded-[14px] border border-[#EFEAF8] bg-[#FBF9FE] px-4 py-3 text-[13.5px] font-semibold text-[#5B5470]">
              {t("hero.depositLine", { amount: `$${AIVO_PAD_CONFIG.minDeposit}` })}{" "}
              <PadReserveLink placement="deposit_link" deposit className="font-extrabold text-primary hover:underline">
                {t("hero.depositCta")}
              </PadReserveLink>
            </div>
          )}
        </div>
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={t("gallery.lightboxLabel")} className="fixed inset-0 z-[100] flex items-center justify-center bg-[rgba(18,13,33,0.93)]">
          <button
            type="button"
            ref={closeBtnRef}
            onClick={() => setLightbox(false)}
            aria-label={t("gallery.close")}
            className="absolute right-[26px] top-[22px] size-[46px] rounded-full border border-white/25 bg-white/10 text-[19px] text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
          >
            ✕
          </button>
          <button
            type="button"
            onClick={() => selectView((viewIdx + VIEWS.length - 1) % VIEWS.length)}
            aria-label={t("gallery.prev")}
            className="absolute left-[22px] top-1/2 size-12 -translate-y-1/2 rounded-full border border-white/25 bg-white/10 text-xl text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => selectView((viewIdx + 1) % VIEWS.length)}
            aria-label={t("gallery.next")}
            className="absolute right-[22px] top-1/2 size-12 -translate-y-1/2 rounded-full border border-white/25 bg-white/10 text-xl text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4B5FD]"
          >
            ›
          </button>
          <div className="max-h-[86%] max-w-[86%] text-center">
            <div
              role="img"
              aria-label={viewAlt(viewIdx)}
              className="h-[68vh] w-[min(1100px,86vw)] rounded-[18px] bg-[#F6F4FB] bg-contain bg-center bg-no-repeat"
              style={{ backgroundImage: `url("${currentSrc}")` }}
            />
            <div className="mt-3.5 text-[14.5px] font-bold text-[#D9C8F7]">{viewAlt(viewIdx)}</div>
          </div>
        </div>
      )}
    </section>
  );
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}
