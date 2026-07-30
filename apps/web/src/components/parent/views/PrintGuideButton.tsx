"use client";

import { Printer } from "lucide-react";

/**
 * Print affordance for downloadable guides (the `downloads` category). The
 * "download" is the browser's print-to-PDF of the guide page itself — no
 * binary asset to version, localize, or keep in sync with the article text.
 */
export function PrintGuideButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-[11px] bg-primary px-3.5 py-2 text-[13px] font-extrabold text-white transition-colors hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 print:hidden"
    >
      <Printer className="size-4" aria-hidden /> {label}
    </button>
  );
}
