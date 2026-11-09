import type { ReactNode } from "react";

export function BatchFiveSurface({ children }: { children: ReactNode }) {
  return <div className="[&_.rounded-chip]:!rounded-md [&_.rounded-pill]:!rounded-md [&_.rounded-card]:!rounded-xl [&_.rounded-2xl]:!rounded-xl [&_.rounded-3xl]:!rounded-xl [&_.shadow-sm]:!shadow-none [&_.text-2xl]:!text-xl">{children}</div>;
}
