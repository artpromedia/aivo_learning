"use client";

/**
 * Session-expiry dialog (design ladder state 16). A dashboard someone left
 * open can outlive its session; the next interaction used to be a jarring
 * redirect that threw away the view. This guard polls the cache-proof
 * session probe (/api/auth/session/status) and, the moment the session is
 * gone, freezes the page under a focus-trapped modal:
 *
 *   "Your session ended" · sign-in CTA returning to THIS url · a note that
 *   nothing was lost. The page beneath is made inert (best-effort `inert`
 *   attribute on every other body child) and cannot be operated.
 *
 * Polling is deliberately gentle: every 90 s while the tab is visible, plus
 * an immediate check when the tab becomes visible again or the device comes
 * back online — the moments a stale session is actually discovered. The
 * probe returns only {authenticated} (no identifiers), so nothing sensitive
 * rides this loop.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";

const POLL_INTERVAL_MS = 90_000;

export function AdminSessionGuard() {
  const t = useTranslations();
  const [expired, setExpired] = useState(false);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const portalRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => setMounted(true), []);

  const check = useCallback(async () => {
    if (document.hidden || !navigator.onLine) return;
    try {
      const res = await fetch("/api/auth/session/status", { cache: "no-store" });
      if (!res.ok) return; // transport trouble is not a verdict
      const body = (await res.json()) as { authenticated?: boolean };
      if (body.authenticated === false) setExpired(true);
    } catch {
      // Offline / aborted — the offline banner owns that story.
    }
  }, []);

  useEffect(() => {
    if (expired) return;
    const timer = setInterval(check, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (!document.hidden) void check();
    };
    window.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [check, expired]);

  // Freeze the page beneath the dialog: inert every body child except our
  // portal, lock scroll, and move focus into the dialog.
  useEffect(() => {
    if (!expired) return;
    const portal = portalRef.current;
    const made: Element[] = [];
    for (const child of Array.from(document.body.children)) {
      if (child === portal || child.hasAttribute("inert")) continue;
      child.setAttribute("inert", "");
      made.push(child);
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => {
      for (const el of made) el.removeAttribute("inert");
      document.body.style.overflow = prevOverflow;
    };
  }, [expired]);

  // Focus trap: Tab cycles within the dialog (it has exactly one control,
  // but the trap holds even if more are added).
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "Tab") return;
    const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    if (!focusables || focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!mounted || !expired) return null;

  const returnTo = `${window.location.pathname}${window.location.search}`;

  return createPortal(
    <div
      ref={portalRef}
      className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
      data-testid="session-expired-overlay"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="session-expired-title"
        aria-describedby="session-expired-body"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="w-full max-w-[400px] rounded-[18px] border border-default bg-card p-6 shadow-card outline-none"
      >
        <h2 id="session-expired-title" className="font-heading text-lg font-bold text-ink">
          {t("admin.dashboard.session.title")}
        </h2>
        <p id="session-expired-body" className="mt-2 text-sm text-muted">
          {t("admin.dashboard.session.body")}
        </p>
        <a
          href={`/signin?returnTo=${encodeURIComponent(returnTo)}`}
          className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-input bg-ink px-4 text-sm font-bold text-white transition hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {t("admin.dashboard.session.cta")}
        </a>
        <p className="mt-3 text-xs text-muted">{t("admin.dashboard.session.note")}</p>
      </div>
    </div>,
    document.body,
  );
}
