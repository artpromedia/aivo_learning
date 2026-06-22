"use client";

import * as React from "react";
import { Volume2 } from "lucide-react";
import { useSpeech } from "@/lib/useSpeech";

export function HearMeButton({ label, said }: { label: string; said: string }) {
  const { speak } = useSpeech();
  return (
    <button
      type="button"
      onClick={() => speak(said)}
      className="inline-flex items-center gap-2 rounded-pill border border-[#E4DDF4] bg-white px-4 py-2.5 text-sm font-bold text-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <Volume2 className="size-4" aria-hidden /> {label}
    </button>
  );
}
