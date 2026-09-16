"use client";

/**
 * FocusPairingPanel — the pair-device flow (design board 1d, 14 states).
 * Mint a single-use 10-minute code (the QR carries the same value — the
 * code IS the text equivalent), wait for the device, then the PARENT
 * CONFIRMS — nothing links without that gate. A device already linked to
 * another learner requires an explicit reassignment confirmation; the
 * server ends its active sessions safely first (the UI says so).
 *
 * Every DevicePairingState renders honestly via
 * parent.focus.pairing.state.* — including the generic denial states the
 * server answers to probing (denied, duplicate_hardware, expired_code).
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { QrCode } from "lucide-react";
import { DEVICE_PAIRING_CODE, isDevicePairingState } from "@aivo/focus-contract";
import * as api from "@/lib/api";
import type { FocusPairingWire } from "@/lib/api/wire/focus";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Button } from "@/components/primitives/Button";
import { formatTime } from "@/lib/time";
import { cn } from "@/lib/cn";

const PAIR_POLL_MS = 4_000;
const OPEN_STATES = new Set(["code_minted", "waiting", "device_connected", "reassignment_pending"]);

const STATE_TONE: Record<string, string> = {
  code_minted: "bg-sky-50 text-sky-700",
  waiting: "bg-sky-50 text-sky-700",
  device_connected: "bg-amber-50 text-[#92400E]",
  parent_confirmed: "bg-emerald-50 text-emerald-700",
  entitlement_checked: "bg-emerald-50 text-emerald-700",
  setup_pending: "bg-emerald-50 text-emerald-700",
  setup_complete: "bg-emerald-50 text-emerald-700",
  reassignment_pending: "bg-amber-50 text-[#92400E]",
};

export function FocusPairingPanel({ learnerId, learnerName, onLinked }: { learnerId: string; learnerName: string; onLinked: () => void }) {
  const t = useTranslations("parent.focus.pairing");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const pairings = useResult(() => api.listFocusPairings(learnerId), [learnerId]);
  const [minted, setMinted] = React.useState<{ pairingId: string; code: string } | null>(null);
  const [mintBusy, setMintBusy] = React.useState(false);
  const [actionBusy, setActionBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [needsReassignConfirm, setNeedsReassignConfirm] = React.useState(false);
  const [statusNote, setStatusNote] = React.useState("");

  const rows = pairings.status === "success" ? (pairings.data ?? []) : [];
  const current = minted ? (rows.find((p) => p.id === minted.pairingId) ?? null) : null;

  // Poll while the minted pairing is in an open state (waiting on device /
  // waiting on the parent gate).
  React.useEffect(() => {
    if (!minted) return;
    if (current && !OPEN_STATES.has(current.state)) return;
    const id = setInterval(() => pairings.reload(), PAIR_POLL_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minted?.pairingId, current?.state]);

  const mint = async () => {
    setMintBusy(true);
    setError(null);
    setNeedsReassignConfirm(false);
    const res = await api.mintFocusPairingCode(learnerId);
    setMintBusy(false);
    if (res.status === "success" && res.data) {
      setMinted({ pairingId: res.data.pairing.id, code: res.data.code });
      setStatusNote(t("mintedNote"));
      pairings.reload();
    } else {
      setError(errorText(res.error, tc("states.errorToast")));
    }
  };

  const act = async (pairingId: string, action: "confirm" | "decline" | "revoke", confirmReassign?: boolean) => {
    setActionBusy(action);
    setError(null);
    const res = await api.resolveFocusPairing(learnerId, pairingId, action, confirmReassign);
    setActionBusy(null);
    if (res.status === "success") {
      setNeedsReassignConfirm(false);
      if (action === "confirm") {
        setStatusNote(t("confirmedNote"));
        onLinked();
      }
      pairings.reload();
      return;
    }
    if (res.error?.code === "REASSIGN_CONFIRMATION_REQUIRED") {
      setNeedsReassignConfirm(true);
      return;
    }
    setError(errorText(res.error, tc("states.errorToast")));
  };

  return (
    <Card padding="lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
        <Button variant="secondary" size="sm" className="min-h-[44px]" onClick={() => void mint()} disabled={mintBusy}>
          <QrCode className="size-4" aria-hidden /> {mintBusy ? t("minting") : t("mintCta")}
        </Button>
      </div>
      <p className="mt-1 text-[13px] text-muted">{t("subtitle", { learner: learnerName })}</p>
      <p role="status" aria-live="polite" className="sr-only">
        {statusNote}
      </p>

      {minted && (
        <div className="mt-4 rounded-xl border border-primary/25 bg-primary/5 p-5 text-center">
          <p className="text-[12.5px] font-bold text-muted">{t("codeIntro")}</p>
          <div className="mt-1 font-heading text-[30px] font-bold tracking-[0.14em] text-primary-dark" aria-label={t("codeA11y", { code: minted.code })}>
            {minted.code}
          </div>
          <p className="mt-1 text-[12.5px] text-muted">
            {current
              ? t("expiresAt", { time: formatTime(current.expiresAt) })
              : t("ttl", { minutes: DEVICE_PAIRING_CODE.ttlMinutes })}
          </p>
          <p className="mt-1 text-[12px] text-muted-faint">{t("qrEquivalent")}</p>

          {current && (
            <div className="mt-3 text-left">
              <PairingStatePill state={current.state} />
              {current.state === "device_connected" && current.device && (
                <div className="mt-3 rounded-xl border border-default bg-card p-4">
                  <p className="text-sm font-extrabold text-ink">{t("connectedTitle", { device: current.device.name })}</p>
                  <p className="mt-1 text-[12.5px] text-muted">
                    {t("connectedMeta", { platform: t(`platform.${current.device.platform}`) })}
                  </p>
                  {current.reassignFromLearnerId && (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] font-bold text-[#92400E]">
                      {t("reassignNotice")}
                    </p>
                  )}
                  {needsReassignConfirm && (
                    <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] font-bold text-[#92400E]">
                      {t("reassignExplicit")}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {needsReassignConfirm || current.reassignFromLearnerId ? (
                      <Button
                        size="sm"
                        className="min-h-[44px]"
                        onClick={() => void act(current.id, "confirm", true)}
                        disabled={actionBusy !== null}
                      >
                        {actionBusy === "confirm" ? t("confirming") : t("confirmReassignCta")}
                      </Button>
                    ) : (
                      <Button size="sm" className="min-h-[44px]" onClick={() => void act(current.id, "confirm")} disabled={actionBusy !== null}>
                        {actionBusy === "confirm" ? t("confirming") : t("confirmCta")}
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" className="min-h-[44px]" onClick={() => void act(current.id, "decline")} disabled={actionBusy !== null}>
                      {t("declineCta")}
                    </Button>
                  </div>
                </div>
              )}
              {(current.state === "code_minted" || current.state === "waiting") && (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[12.5px] text-muted">{t("waitingHint")}</p>
                  <Button variant="ghost" size="sm" className="min-h-[44px]" onClick={() => void act(current.id, "revoke")} disabled={actionBusy !== null}>
                    {t("revokeCta")}
                  </Button>
                </div>
              )}
              {(current.state === "parent_confirmed" || current.state === "entitlement_checked" || current.state === "setup_pending") && (
                <p className="mt-2 text-[13px] font-bold text-emerald-700">{t("setupContinues")}</p>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-[13px] font-semibold text-error">
          {error}
        </p>
      )}

      {/* Recent pairing attempts — every state named honestly. */}
      {rows.length > 0 && (
        <ul className="mt-4 grid gap-1.5">
          {rows.slice(0, 5).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 text-[12.5px]">
              <span className="min-w-0 truncate font-bold text-muted-strong">
                {p.device?.name ?? t("codeOnly")} · {formatTime(p.createdAt)}
              </span>
              <PairingStatePill state={p.state} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function PairingStatePill({ state }: { state: FocusPairingWire["state"] }) {
  const t = useTranslations("parent.focus.pairing");
  const known = isDevicePairingState(state);
  return (
    <span
      className={cn(
        "inline-block rounded-pill px-2.5 py-0.5 text-[10.5px] font-extrabold",
        STATE_TONE[state] ?? "bg-surface text-muted-strong",
      )}
    >
      {known ? t(`state.${state}`) : state}
    </span>
  );
}
