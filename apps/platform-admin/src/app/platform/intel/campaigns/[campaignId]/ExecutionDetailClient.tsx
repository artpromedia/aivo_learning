"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { IntelReceiptHost, useIntelReceipts } from "@/components/intel/IntelActions";
import { IntelConfirmDialog, type IntelConfirmConfig } from "@/components/intel/IntelConfirmDialog";
import {
  ExecutionActions,
  IDLE_OUTCOME,
  confirmConfigFor,
  deriveExecutionActions,
  postExecutionOperation,
  runExecutionAction,
  type ExecutionAction,
  type ExecutionOutcome,
} from "@/components/intel/execution/ExecutionActions";
import type { CampaignDetailRow } from "@/lib/platform-api/operator-status";
import type { IntelRole, IntelRoleTranslator } from "@/lib/rbac/intel";
import { wireValueLabel } from "@/i18n/wire-value-label";

/**
 * Execution detail — the client island for actions. Everything else on the
 * page is server-rendered from the DTO; this island owns:
 *   - the action model for the operator's seat (deriveExecutionActions),
 *   - the blast-radius confirm (IntelConfirmDialog: reason + typed keyword,
 *     focus-trapped), then the dispatch (runExecutionAction),
 *   - step-up through the shared useStepUp hook (registered
 *     HighRiskOperationKey; the exact single-use grant is passed to the
 *     retried POST as `x-step-up-token` and never parked on the session),
 *   - the outcome state (aria-live) and the operation receipt toast,
 *   - `router.refresh()` after a recorded transition — the page re-reads
 *     campaign-detail/1; nothing is optimistic.
 */
export interface ExecutionDetailClientProps {
  detail: CampaignDetailRow;
  intelRole: IntelRole;
  canManage: boolean;
  operator: Operator;
  consoleOnly?: boolean;
}

export function ExecutionDetailClient(props: ExecutionDetailClientProps) {
  return (
    <IntelReceiptHost>
      <Inner {...props} />
    </IntelReceiptHost>
  );
}

const stampUtc = () => `${new Date().toISOString().replace("T", " ").slice(0, 19)} UTC`;

function Inner({ detail, intelRole, canManage, operator, consoleOnly }: ExecutionDetailClientProps) {
  const roleT = useTranslations("platformB.intelRoles") as unknown as IntelRoleTranslator;
  const common = useTranslations("platformB.common");
  const router = useRouter();
  const { push } = useIntelReceipts();
  const { run, node } = useStepUp(operator);
  const [outcome, setOutcome] = useState<ExecutionOutcome>(IDLE_OUTCOME);
  const [confirm, setConfirm] = useState<IntelConfirmConfig | null>(null);
  const actions = useMemo(
    () => deriveExecutionActions(detail, { role: intelRole, canManage }, roleT, (status) => wireValueLabel(status, (key) => common(key as never), "unknown"))
      .filter((action) => !consoleOnly || action.mode === "console"),
    [detail, intelRole, canManage, roleT, common, consoleOnly],
  );

  const dispatch = useCallback(
    (action: ExecutionAction, reason: string) =>
      runExecutionAction({
        action,
        reason,
        stepUp: { run },
        post: postExecutionOperation,
        onOutcome: (o) => {
          setOutcome(o);
          if (o.kind === "success") {
            push({
              action: `${action.label} → ${o.receipt?.status ?? action.transition?.toStatus ?? "?"}`,
              target: `${detail.name ?? detail.id} · ${detail.id}`,
              receiptId: o.receipt?.campaignId ? o.receipt.campaignId.slice(0, 16) : "no-receipt-id",
              atUtc: stampUtc(),
              actor: operator.name,
            });
            router.refresh();
          }
        },
      }),
    [run, push, router, detail.id, detail.name, operator.name],
  );

  const request = useCallback(
    (action: ExecutionAction) => {
      setConfirm(confirmConfigFor(action, detail, (reason) => dispatch(action, reason)));
    },
    [detail, dispatch],
  );

  return (
    <>
      <ExecutionActions detail={detail} actions={actions} outcome={outcome} onRequest={request} onReread={() => router.refresh()} />
      <IntelConfirmDialog config={confirm} onClose={() => setConfirm(null)} />
      {node}
    </>
  );
}
