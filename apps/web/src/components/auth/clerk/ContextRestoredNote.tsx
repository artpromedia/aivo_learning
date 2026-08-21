"use client";

/**
 * Arrival note after a last-learner device-memory restore (contract 05):
 * tells the adult WHY they landed in this learner's space and offers the way
 * out ("Switch learner" clears the memory and reopens the chooser). Reads —
 * and clears — the one-shot sessionStorage flag the exchange runner set, so
 * the note renders once per restore and never on an ordinary visit.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import {
  clearContextMemory,
  readAndClearRestoredNote,
  type RestoredNote,
} from "@/lib/auth/context-memory";

export function ContextRestoredNote({ adultUserId }: { adultUserId: string }) {
  const t = useTranslations("auth.context");
  const router = useRouter();
  const [note, setNote] = React.useState<RestoredNote | null>(null);

  React.useEffect(() => {
    setNote(readAndClearRestoredNote());
  }, []);

  if (!note) return null;

  const switchLearner = () => {
    // "Switch learner" clears the device memory (05) so the chooser shows.
    clearContextMemory(adultUserId);
    router.push("/context");
  };

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="auth-context-restored-note"
      className="mb-4 flex items-start justify-between gap-3 rounded-input border border-primary-light/60 bg-primary/5 px-4 py-3"
    >
      <p className="text-[13.5px] leading-snug text-ink">
        {t("restoredNote", { learnerName: note.learnerName })}{" "}
        <button
          type="button"
          onClick={switchLearner}
          className="font-extrabold text-primary underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2"
        >
          {t("switchLearner")}
        </button>
      </p>
      <button
        type="button"
        aria-label={t("dismiss")}
        onClick={() => setNote(null)}
        className="shrink-0 rounded-input p-1 text-muted hover:text-ink focus-visible:outline focus-visible:outline-2"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
