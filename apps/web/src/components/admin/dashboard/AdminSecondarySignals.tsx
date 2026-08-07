/**
 * More signals — collapsed by default (zero-JS <details>). Values render
 * only when countable; anything else shows its state word.
 */
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { SignalRowView } from "@/lib/admin-dashboard/types";
import { stateKeyOf } from "./AdminProvenance";
import { ft } from "./intl";

export async function AdminSecondarySignals({ signals }: { signals: SignalRowView[] }) {
  if (signals.length === 0) return null;
  const t = await getTranslations();
  return (
    <details className="rounded-card border border-default bg-card">
      <summary className="cursor-pointer px-5 py-4 font-heading text-base font-bold text-ink">
        {t("admin.dashboard.signals.heading")}
      </summary>
      <ul className="grid grid-cols-1 gap-x-8 border-t border-default px-5 py-3 sm:grid-cols-2">
        {signals.map((signal) => {
          const label = ft(t, signal.label);
          const value = signal.value ?? t(stateKeyOf(signal.state));
          return (
            <li key={signal.id} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
              {signal.href ? (
                <Link href={signal.href} className="text-muted hover:text-primary hover:underline">
                  {label}
                </Link>
              ) : (
                <span className="text-muted">{label}</span>
              )}
              <span className={`font-semibold tabular-nums ${signal.value !== null ? "text-ink" : "text-muted"}`}>
                {value}
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
