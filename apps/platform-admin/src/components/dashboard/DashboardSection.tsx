import type { ReactNode } from "react";

/** Section wrapper: Fredoka h2 + optional muted context line. */
export function DashboardSection({
  title,
  context,
  children,
}: {
  title: string;
  context?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <div className="mb-2.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h2 className="font-heading text-[17px] font-semibold text-ink">{title}</h2>
        {context ? <span className="text-[12.5px] font-semibold text-slate-400">{context}</span> : null}
      </div>
      {children}
    </section>
  );
}
