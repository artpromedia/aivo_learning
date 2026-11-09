"use client";

/**
 * Shared selected-color state for the AIVO Pad product page. The hero selector
 * writes here; the waitlist band mini-card, sticky mobile CTA, and every
 * reserve link read from it so the chosen variant follows the visitor into the
 * form (`?color=<id>` deep link, replaceState — no navigation).
 */
import * as React from "react";
import {
  AIVO_PAD_VARIANTS,
  DEFAULT_PAD_VARIANT_ID,
  isPadVariantId,
  padVariantById,
  type AivoPadVariant,
} from "@/lib/aivo-pad";
import { trackPadEvent } from "@/lib/pad-analytics";

interface PadColorState {
  colorId: string;
  variant: AivoPadVariant;
  selectColor: (id: string) => void;
}

const PadColorContext = React.createContext<PadColorState | null>(null);

export function PadColorProvider({ children }: { children: React.ReactNode }) {
  const [colorId, setColorId] = React.useState(DEFAULT_PAD_VARIANT_ID);

  // Honor a ?color= deep link once on mount (server renders the default; the
  // swap happens before paint via useLayoutEffect to avoid a visible flip).
  React.useLayoutEffect(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("color");
      if (fromUrl && isPadVariantId(fromUrl)) setColorId(fromUrl);
    } catch {
      /* URL access can fail in exotic embeds — default stands */
    }
  }, []);

  const selectColor = React.useCallback((id: string) => {
    if (!isPadVariantId(id)) return;
    setColorId((prev) => {
      if (prev === id) return prev;
      try {
        const q = new URLSearchParams(window.location.search);
        q.set("color", id);
        window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}${window.location.hash}`);
      } catch {
        /* non-fatal */
      }
      // Preload the neighbours so arrowing through swatches never flashes.
      const i = AIVO_PAD_VARIANTS.findIndex((v) => v.id === id);
      [AIVO_PAD_VARIANTS[i - 1], AIVO_PAD_VARIANTS[i + 1]].forEach((n) => {
        if (n) new Image().src = n.images.hero;
      });
      return id;
    });
  }, []);

  const value = React.useMemo<PadColorState>(
    () => ({ colorId, variant: padVariantById(colorId) ?? AIVO_PAD_VARIANTS[0], selectColor }),
    [colorId, selectColor],
  );
  return <PadColorContext.Provider value={value}>{children}</PadColorContext.Provider>;
}

export function usePadColor(): PadColorState {
  const ctx = React.useContext(PadColorContext);
  if (!ctx) throw new Error("usePadColor must be used inside PadColorProvider");
  return ctx;
}

/** Select a color from the hero swatches (fires the analytics event too). */
export function usePadColorSelect() {
  const { selectColor } = usePadColor();
  return React.useCallback(
    (id: string) => {
      selectColor(id);
      trackPadEvent({ event: "product_color_selected", color: id });
    },
    [selectColor],
  );
}
