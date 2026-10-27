"use client";

import { Badge } from "@/components/primitives";
import Link from "next/link";
import { Drawer, DrawerHeader, DrawerSection, FieldList } from "@/components/ui/Drawer";
import type { ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { startTenantImpersonation, suspendTenant } from "@/lib/platform-api";
import type { TenantRow } from "@/lib/platform-api/types";
import type { StepUpRun } from "@/components/auth/useStepUp";
import { useLocale, useTranslations } from "next-intl";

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
  const t = useTranslations("tenants");
  const locale = useLocale();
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
              <Badge tone="info">{tenant.plan ?? t("enterprise")}</Badge>
              <Badge tone={statusTone}>{t(tenant.status)}</Badge>
              <span className="text-[12px] font-semibold capitalize text-slate-400">{t(tenant.type)}</span>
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
            {t("deployments")}
          </Link>
          <button
            onClick={() =>
              onConfirm({
                operationKey: `tenant.impersonation.start:${tenant.id}`,
                title: t("sessionTitle", { name: tenant.name }),
                body: t("sessionDescription"),
                confirmLabel: t("startSession"), tone: "danger", needReason: true,
                reasonPlaceholder: t("reasonPlaceholder"),
                onConfirm: (reason) => run("impersonation.start", `${t("logInToAccount")} ${tenant.name}`, (stepUpToken) => startTenantImpersonation(tenant.id, reason!, stepUpToken)),
              })
            }
            className="inline-flex h-[38px] items-center gap-2 rounded-xl bg-internal px-4 text-[13px] font-bold text-white shadow-purple disabled:bg-plane-300"
            disabled={!canManage}
          >
            {t("logInToAccount")}
          </button>
          {canManage ? (
            <button
              onClick={() => onEdit(tenant)}
              className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-3.5 text-[13px] font-bold text-ink"
            >
              {t("editOrganization")}
            </button>
          ) : null}
          {canManage && tenant.status !== "suspended" ? (
            <button
              onClick={() =>
                onConfirm({
                  operationKey: `tenant.suspend:${tenant.id}`,
                  title: t("suspendTitle", { name: tenant.name }), body: t("suspendDescription"),
                  confirmLabel: t("suspendTenant"), tone: "danger", needReason: true,
                  onConfirm: (reason) => run("tenant.suspend", `${t("suspendTenant")} ${tenant.name}`, (stepUpToken) => suspendTenant(tenant.id, reason!, stepUpToken)),
                })
              }
              className="inline-flex h-[38px] items-center rounded-xl border border-plane-200 bg-white px-3.5 text-[13px] font-bold text-amber-700"
            >
              {t("suspendTenant")}
            </button>
          ) : null}
        </div>

        <DrawerSection title={t("contractAndPlan")}>
          <FieldList
            rows={[
              { k: t("plan"), v: tenant.plan ?? t("enterprise") },
              { k: t("type"), v: <span className="capitalize">{t(tenant.type)}</span> },
              { k: t("seats"), v: new Intl.NumberFormat(locale).format(tenant.seats) },
              { k: t("onboarded"), v: tenant.created },
              { k: t("tenantId"), v: <code className="font-mono text-[12px]">{tenant.id}</code> },
            ]}
          />
        </DrawerSection>
      </div>
    </Drawer>
  );
}
