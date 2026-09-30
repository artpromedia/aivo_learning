"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Menu, X } from "lucide-react";
import { useFocusTrap } from "@aivo/overlay-kit";
import type { SerializableNavGroup } from "@/components/nav/platform-admin-nav";
import type { PlatformRole } from "@/lib/rbac/roles";
import { PlatformSidebar } from "./PlatformSidebar";

/**
 * <1280px (and desktop at 200% zoom): the workflow groups move behind a
 * labeled menu button; the contextual second level stays in the page. The internal banner and the environment chip
 * are NOT in here — they render in PlatformShell/Topbar and never collapse.
 * Overlay behaviour rides the shared primitive (@aivo/overlay-kit): focus is
 * captured into the drawer, trapped while open, and restored to the menu
 * button on close; Escape closes; the page behind is scroll-locked and inert.
 * The drawer closes on navigation.
 */
export function PlatformNavDrawer({
  groups,
  role,
  operator,
}: {
  groups: SerializableNavGroup[];
  role: PlatformRole;
  operator: { name: string; email: string; initials: string };
}) {
  const t = useTranslations("shell");
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useFocusTrap<HTMLDivElement>({ active: open, onClose: () => setOpen(false) });

  useEffect(() => setOpen(false), [pathname]);

  return (
    <div className="plane-wide:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-ws-border bg-white px-2.5 text-[12.5px] sm:px-3.5 font-bold text-slate-700 hover:bg-ws-pill-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
      >
        <Menu className="h-4 w-4" aria-hidden />
        <span className="sr-only sm:not-sr-only">{t("drawer.menu")}</span>
      </button>
      {open ? (
        <div ref={drawerRef} role="dialog" aria-modal="true" aria-label={t("drawer.navLabel")} className="fixed inset-0 z-[115]">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 start-0 flex max-w-[85vw]">
            <PlatformSidebar groups={groups} role={role} operator={operator} />
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={t("drawer.close")}
              className="m-2 grid h-9 w-9 shrink-0 place-items-center self-start rounded-full bg-white text-slate-600 shadow-md"
            >
              <X className="h-4.5 w-4.5" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
