import type { ReactNode } from "react";

/** Section wrapper: Fredoka h2 + optional muted context line + optional end-aligned action. */
export function DashboardSection({
  title,
  context,
  action,
  children,
}: {
  title: string;
  context?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="font-heading text-[20px] font-semibold text-ink">{title}</h2>
        {context ? <span className="text-[13px] font-semibold text-slate-500">{context}</span> : null}
        {action ? <span className="ms-auto">{action}</span> : null}
      </div>
      {children}
    </section>
  );
}
