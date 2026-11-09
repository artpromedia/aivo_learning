import type { ReactNode } from "react";
import { Eye, Info } from "lucide-react";

export function ConsoleNote({
  tone = "info",
  children,
}: {
  tone?: "info" | "readOnly";
  children: ReactNode;
}) {
  const Icon = tone === "readOnly" ? Eye : Info;
  const styles =
    tone === "readOnly"
      ? "border-plane-200 bg-plane-100 text-plane-700"
      : "border-sky-200 bg-sky-50 text-sky-900";

  return (
    <aside className={`mb-4 flex items-start gap-3 rounded-lg border px-4 py-3 text-xs ${styles}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="min-w-0 text-xs leading-relaxed">{children}</div>
    </aside>
  );
}
