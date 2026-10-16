"use client";

import { Badge } from "@/components/primitives";
import Link from "next/link";
import { Drawer, DrawerHeader, DrawerSection, FieldList } from "@/components/ui/Drawer";
import type { ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { startTenantImpersonation, suspendTenant } from "@/lib/platform-api";
import type { TenantRow } from "@/lib/platform-api/types";
import type { StepUpRun } from "@/components/auth/useStepUp";
import { useTranslations } from "next-intl";

/**
 * Tenant detail drawer. Read-only profile + role-gated actions. "Log in to
 * account" (impersonation) is confirm + reason gated and creates an audited,
 * step-up session server-side — routed through the parent's step-up `run`.
 */
export function TenantDrawer({
  tenant,
  canManage,
  onClose,
  onConfirm,
  onEdit,
  run,
}: {
  tenant: TenantRow | null;
  canManage: boolean;
  onClose: () => void;
  onConfirm: (c: ConfirmConfig) => void;
  onEdit: (t: TenantRow) => void;
  run: StepUpRun;
}) {
  const t = useTranslations("schoolDeployments");
  if (!tenant) return <Drawer open={false} onClose={onClose}>{null}</Drawer>;
  const statusTone = tenant.status === "active" ? "ok" : tenant.status === "trial" ? "warn" : "danger";

  return (
    <Drawer open onClose={onClose}>
      <DrawerHeader onClose={onClose}>
        <div className="flex items-start gap-3">
          <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[13px] text-[16px] font-extrabold" style={{ background: `${tenant.color}1A`, color: tenant.color, border: `1px solid ${tenant.color}33` }}>
            {tenant.mono}
          </span>
          <div className="min-w-0">
            <div className="font-heading text-lg font-semibold text-ink">{tenant.name}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge tone="info">{tenant.plan ?? "Enterprise"}</Badge>
              <Badge tone={statusTone}>{tenant.status}</Badge>
              <span className="text-[12px] font-semibold capitalize text-slate-400">{tenant.type}</span>
            </div>
          </div>
        </div>
      </DrawerHeader>

      <div className="flex flex-col gap-5 px-[22px] py-5">
        <div className="flex flex-wrap gap-2.5">
          <Link
            href={`/platform/tenants/deployments?tenantId=${encodeURIComponent(tenant.id)}`}
            className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-3.5 text-[13px] font-bold text-ink"
          >
            {t("title")}
          </Link>
          <button
            onClick={() =>
              onConfirm({
                title: `Log in to ${tenant.name} as admin?`,
                body: "Starts a step-up-gated, time-boxed impersonation session. Every action is recorded against you.",
                confirmLabel: "Start session", tone: "danger", needReason: true,
                reasonPlaceholder: "Reason + ticket (e.g. SUP-2231 — reproduce roster bug)",
                onConfirm: (reason) => run("impersonation.start", `Log in to ${tenant.name} as admin`, (stepUpToken) => startTenantImpersonation(tenant.id, reason!, stepUpToken)),
              })
            }
            className="inline-flex h-[38px] items-center gap-2 rounded-xl bg-internal px-4 text-[13px] font-bold text-white shadow-purple disabled:bg-plane-300"
            disabled={!canManage}
          >
            Log in to account
          </button>
          {canManage ? (
            <button
              onClick={() => onEdit(tenant)}
              className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-3.5 text-[13px] font-bold text-ink"
            >
              Edit organization
            </button>
          ) : null}
          {canManage && tenant.status !== "suspended" ? (
            <button
              onClick={() =>
                onConfirm({
                  title: `Suspend ${tenant.name}?`, body: "Learners and staff lose access immediately.",
                  confirmLabel: "Suspend tenant", tone: "danger", needReason: true,
                  onConfirm: (reason) => run("tenant.suspend", `Suspend ${tenant.name}`, (stepUpToken) => suspendTenant(tenant.id, reason!, stepUpToken)),
                })
              }
              className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-3.5 text-[13px] font-bold text-amber-700"
            >
              Suspend tenant
            </button>
          ) : null}
        </div>

        <DrawerSection title="Contract & plan">
          <FieldList
            rows={[
              { k: "Plan", v: tenant.plan ?? "Enterprise" },
              { k: "Type", v: <span className="capitalize">{tenant.type}</span> },
              { k: "Seats", v: tenant.seats.toLocaleString() },
              { k: "Onboarded", v: tenant.created },
              { k: "Tenant ID", v: <code className="font-mono text-[12px]">{tenant.id}</code> },
            ]}
          />
        </DrawerSection>
      </div>
    </Drawer>
  );
}
