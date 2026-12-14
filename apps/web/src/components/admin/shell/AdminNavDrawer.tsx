"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import type { Role } from "@/lib/contracts/types";
import { useFocusTrap } from "@/lib/a11y/useFocusTrap";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { AdminRailNav } from "./AdminRailNav";

/**
 * <834px: the grouped admin navigation moves behind a labeled menu button in
 * the topbar. The drawer is a real modal (shared overlay primitive): focus is
 * captured, trapped and restored to the button; Escape and navigation close
 * it; the page behind is inert and scroll-locked.
 */
export function AdminNavDrawer({ role, className, navigation }: {
  role: Role;
  className?: string;
  navigation?: (close: () => void) => React.ReactNode;
}) {
  const t = useTranslations("admin.consoleShell");
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  const ref = useFocusTrap<HTMLDivElement>({ active: open, onClose: () => setOpen(false) });
  const drawerId = React.useId();

  React.useEffect(() => setOpen(false), [pathname]);

  return (
    <div className={className ?? "min-[834px]:hidden"}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? drawerId : undefined}
        onClick={() => setOpen(true)}
        className="inline-flex size-10 items-center justify-center rounded-sm border border-default bg-canvas text-ink hover:bg-ws-pill-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
      >
        <Menu className="size-5" aria-hidden />
        <span className="sr-only">{t("menu")}</span>
      </button>
      {open ? (
        <div ref={ref} id={drawerId} role="dialog" aria-modal="true" aria-labelledby={`${drawerId}-title`} className="fixed inset-0 z-[115] motion-reduce:transition-none motion-reduce:!duration-0 motion-reduce:animate-none motion-reduce:!animate-none">
          <div className="absolute inset-0 bg-ink/30" onClick={() => setOpen(false)} aria-hidden />
          <div className="absolute inset-y-0 start-0 flex w-[300px] max-w-[85vw] flex-col overflow-y-auto border-e border-default bg-canvas motion-reduce:transition-none motion-reduce:!duration-0 motion-reduce:animate-none motion-reduce:!animate-none">
            <div className="flex h-14 shrink-0 items-center gap-2 border-b border-default px-4">
              <AivoLogo className="h-7 w-auto" />
              <h2 id={`${drawerId}-title`} className="text-sm font-bold text-ink">{t("drawerTitle")}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="ms-auto inline-flex size-10 items-center justify-center rounded-sm text-ink hover:bg-ws-pill-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                <X className="size-5" aria-hidden />
                <span className="sr-only">{t("closeMenu")}</span>
              </button>
            </div>
            {navigation
              ? navigation(() => setOpen(false))
              : <AdminRailNav role={role} variant="drawer" onNavigate={() => setOpen(false)} />}
          </div>
        </div>
      ) : null}
    </div>
  );
}
