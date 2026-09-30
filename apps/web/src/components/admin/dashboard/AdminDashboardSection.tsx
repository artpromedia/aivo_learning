/** Labeled dashboard section with the h2 hierarchy the a11y contract pins. */
import type { ReactNode } from "react";

export function AdminDashboardSection({
  title,
  context,
  children,
}: {
  title: string;
  context?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-3">
      <div>
        <h2 className="font-heading text-[19px] font-bold tracking-[-0.01em] text-ink">{title}</h2>
        {context ? <p className="text-sm text-muted">{context}</p> : null}
      </div>
      {children}
    </section>
  );
}
