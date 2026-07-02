"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Play, X, ExternalLink } from "lucide-react";

/** Product demo video (H.264 720p, faststart) served as a static asset from /public. */
export const DEMO_SRC = "/demo/aivo-onboarding-demo.mp4";

/** Hero "Watch Demo" CTA — plays the onboarding demo video in an accessible modal dialog. */
export function WatchDemoButton() {
  const t = useTranslations("marketing");
  const [open, setOpen] = React.useState(false);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const close = React.useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-[#E3D9F7] bg-white/80 px-6 py-3.5 font-heading text-base font-semibold text-primary backdrop-blur hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Play className="size-[18px]" aria-hidden /> {t("hero.ctaSecondary")}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("watchDemo.title")}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
        >
          <button
            type="button"
            aria-label={t("watchDemo.close")}
            onClick={close}
            className="absolute inset-0 cursor-default bg-[#1C1733]/80 backdrop-blur-sm"
          />
          <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[22px] border border-[#EFEAF8] bg-white shadow-[0_28px_70px_-30px_rgba(28,23,51,0.8)]">
            <div className="flex items-center justify-between gap-3 border-b border-subtle px-5 py-3.5">
              <h2 className="font-heading text-[16px] font-bold text-ink">{t("watchDemo.title")}</h2>
              <div className="flex items-center gap-1.5">
                <a
                  href={DEMO_SRC}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-pill px-3 py-2 text-[12.5px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <ExternalLink className="size-3.5" aria-hidden /> {t("watchDemo.openNewTab")}
                </a>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={close}
                  aria-label={t("watchDemo.close")}
                  className="grid size-9 place-items-center rounded-full text-muted hover:bg-[#F4F1FB] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>
            </div>
            {/* The demo is a silent screen recording — no audio track, so no captions to provide. */}
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video
              src={DEMO_SRC}
              title={t("watchDemo.title")}
              className="aspect-video w-full bg-[#FBFAFE]"
              controls
              autoPlay
              playsInline
              preload="metadata"
            />
          </div>
        </div>
      )}
    </>
  );
}
