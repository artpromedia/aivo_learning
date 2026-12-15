"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ConfirmDialog, type ConfirmConfig } from "@/components/ui/ConfirmDialog";
import { ReadOnlyPill } from "@/components/ui/StatStrip";
import { useSectionSource } from "@/components/ui/SectionState";
import { CONTENT_SOURCE_IDS } from "@/lib/platform-api/source-ids";
import { PageHeader, Card, Badge } from "@/components/primitives";
import type { D05Read } from "@/lib/platform-api/d05-read-state";
import {
  allowedContentActions,
  contentActionParameters,
  contentWriteMessage,
  contentWritePlan,
  initialContentActionValues,
  matchingWorkflow,
  readContentDetailBrowser,
  readContentWorkflowBrowser,
  type ContentAction,
  type ContentDetail,
  type ContentWorkflow,
} from "@/lib/platform-api/content-lifecycle-workflow";
import {
  createWriteController,
  writeScopeKey,
} from "@/lib/platform-api/d05-write-op";
import { ContentActionInputs } from "./ContentActionInputs";

export function ContentWorkflowClient({
  packId,
  operatorId,
  readOnly = false,
  tenantId,
  initialPack,
  initialWorkflow,
}: {
  packId: string;
  operatorId: string;
  readOnly?: boolean;
  tenantId: string;
  initialPack: D05Read<ContentDetail>;
  initialWorkflow: D05Read<ContentWorkflow>;
}) {
  const copy = useTranslations("paA.content");
  const t = useTranslations("d05Operations");
  const [pack, setPack] = useState(initialPack);
  const [workflow, setWorkflow] = useState(initialWorkflow);
  const [action, setAction] = useState<ContentAction>("create_task");
  const [values, setValues] = useState(initialContentActionValues);
  const [confirm, setConfirm] = useState<ConfirmConfig | null>(null);
  useSectionSource(CONTENT_SOURCE_IDS.pack, { kind: "list", status: pack.state === "ok" ? "ready" : "failed", freshness: pack.state === "ok" ? "live" : "unavailable" });
  useSectionSource(CONTENT_SOURCE_IDS.workflow, { kind: "list", status: workflow.state === "ok" ? "ready" : "failed", freshness: workflow.state === "ok" ? "live" : "unavailable" });
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const controller = useRef(createWriteController());
  const epoch = useRef(0);
  const locked = useRef(false);
  const actions = useMemo(() =>
    !readOnly &&
    pack.state === "ok" &&
    workflow.state === "ok" &&
    workflow.data.caller.id === operatorId
      ? allowedContentActions(pack.data, workflow.data)
      : [], [pack, workflow, operatorId, readOnly]);

  useEffect(() => {
    if (!actions.includes(action) && actions[0]) setAction(actions[0]);
  }, [actions, action]);

  const refresh = useCallback(
    async (mine = epoch.current) => {
      const [nextPack, nextWorkflow] = await Promise.all([
        readContentDetailBrowser(packId),
        readContentWorkflowBrowser(packId),
      ]);
      if (mine !== epoch.current) return;
      setPack(nextPack);
      setWorkflow(nextWorkflow);
      const receiptId = controller.current.current()?.receiptId;
      if (receiptId && nextWorkflow.state === "ok") {
        await controller.current.recover(
          async () => nextWorkflow.data,
          receiptId,
          (data) =>
            data.publication?.id === receiptId
              ? data.publication.id
              : (data.reviews.find((review) => review.id === receiptId)?.id ??
                data.tasks.find((task) => task.id === receiptId)?.id ??
                null),
        );
      }
      setUncertain(controller.current.unresolved());
    },
    [packId],
  );
  useEffect(() => {
    if (readOnly) return;
    const writes = controller.current;
    const generation = epoch;
    writes.restore({
      operatorId,
      tenantId,
      resourceId: packId,
      kind: "content",
    });
    setUncertain(writes.unresolved());
    setHydrated(true);
    if (writes.unresolved()) {
      setNotice(t("unresolvedWrite"));
      void refresh();
    }
    return () => {
      generation.current++;
      writes.invalidate();
    };
  }, [operatorId, tenantId, packId, t, refresh, readOnly]);
  async function send(retry = false) {
    if (
      readOnly ||
      !hydrated ||
      locked.current ||
      (!retry && uncertain) ||
      (retry && !controller.current.canRetry())
    )
      return;
    if (!retry) {
      if (
        pack.state !== "ok" ||
        workflow.state !== "ok" ||
        !actions.includes(action)
      )
        return;
      try {
        const plan = contentWritePlan(
          pack.data,
          workflow.data,
          action,
          contentActionParameters(action, values),
        );
        const prepared = controller.current.prepare({
          scopeKey: writeScopeKey(
            operatorId,
            tenantId,
            packId,
            `${workflow.data.version}:${workflow.data.contentDigest}`,
          ),
          method: "POST",
          path: plan.path,
          body: plan.body,
        });
        if (prepared.blocked) {
          setUncertain(true);
          setNotice(t("unresolvedWrite"));
          return;
        }
      } catch {
        setNotice(t("invalidParameters"));
        return;
      }
    }
    const mine = epoch.current;
    locked.current = true;
    setBusy(true);
    setNotice("");
    try {
      const result = await controller.current.send((wire: unknown) =>
        wire &&
        typeof wire === "object" &&
        "id" in wire &&
        typeof wire.id === "string" &&
        wire.id
          ? wire.id
          : null,
      );
      if (mine !== epoch.current || !result) return;
      setUncertain(result.operation.state === "unknown");
      if (result.result.status === "error")
        setNotice(
          t(
            result.operation.state === "unknown"
              ? "contentUnknown"
              : contentWriteMessage(
                  result.result.code ?? result.result.error,
                  result.result.httpStatus,
                ),
          ),
        );
      else
        setNotice(
          t(
            result.operation.state === "unknown"
              ? "contentUnknown"
              : "readOnly",
          ),
        );
      await refresh(mine);
      return result.operation.state === "confirmed"
        ? { status: "succeeded" as const }
        : { status: "failed" as const, message: t(result.operation.state === "unknown" ? "contentUnknown" : "contentConflict") };
    } finally {
      if (mine === epoch.current) {
        locked.current = false;
        setBusy(false);
      }
    }
  }
  function edited() {
    if (!controller.current.invalidate()) return false;
    epoch.current++;
    setUncertain(false);
    setNotice("");
    return true;
  }
  return (
    <div className="space-y-4 text-sm">
      <PageHeader
        title={pack.state === "ok" ? pack.data.title : t("contentDetail")}
        subtitle={copy("workflowEvidenceIsTiedToTheExact")}
        actions={readOnly ? <ReadOnlyPill /> : undefined}
      />
      <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card>
        {pack.state === "ok" ? (
          <>
            <h2 className="font-bold">{pack.data.title}</h2>
            <dl>
              {Object.entries({
                id: pack.data.id,
                version: pack.data.version,
                status: pack.data.status,
                contentDigest: pack.data.contentDigest,
              }).map(([key, value]) => (
                <div key={key} className="grid gap-2 border-b border-plane-100 py-2 sm:grid-cols-[120px_1fr]">
                  <dt className="text-xs font-semibold text-muted">{copy(`fields.${key}`)}</dt>
                  <dd className="break-all">{value}</dd>
                </div>
              ))}
            </dl>
            <h3>{t("declaredReview")}</h3>
            <pre className="my-2 max-h-56 overflow-auto rounded-lg bg-plane-50 p-3 text-xs whitespace-pre-wrap break-words">
              {pack.data.review
                ? JSON.stringify(pack.data.review, null, 2)
                : t("notExposed")}
            </pre>
            <p>{t("notQualified")}</p>
          </>
        ) : (
          <p role="status">
            {t(
              pack.state === "permission_limited"
                ? "permission"
                : "contentUnavailable",
            )}
          </p>
        )}
      </Card>
      <Card>
        <h2 className="font-bold">{t("workflow")}</h2>
        {workflow.state === "ok" ? (
          <>
            {pack.state === "ok" &&
            !matchingWorkflow(pack.data, workflow.data) ? (
              <p role="alert">{t("contentConflict")}</p>
            ) : null}
            <h3>{t("tasks")}</h3>
            {workflow.data.tasks.length ? <ul className="my-3 divide-y divide-plane-100">
              {workflow.data.tasks.map((task) => <li key={task.id} className="flex flex-wrap items-center gap-3 py-3"><Badge tone={task.status === "done" ? "ok" : "info"}>{copy(`taskStatuses.${task.status}`)}</Badge><span>{task.kind === "author" ? t("contentFields.author") : t("actions.review")}</span><code className="text-xs">{task.id}</code><time className="ms-auto text-xs text-muted">{task.createdAt}</time></li>)}
            </ul> : <p className="my-3 text-muted">{copy("noTasksRecordedForThisVersion")}</p>}
            <h3>{t("reviews")}</h3>
            {workflow.data.reviews.length ? <ul className="my-3 divide-y divide-plane-100">
              {workflow.data.reviews.map((review) => <li key={review.id} className="space-y-1 py-3"><Badge tone={review.decision === "approved" ? "ok" : "warn"}>{review.decision === "approved" ? t("contentFields.approved") : t("contentFields.changesRequested")}</Badge><code className="block text-xs">{review.reviewerId} · {review.version}</code><time className="text-xs text-muted">{review.decidedAt}</time></li>)}
            </ul> : <p className="my-3 text-muted">{copy("noReviewsRecordedForThisVersion")}</p>}
            <details className="my-3 rounded-lg border border-plane-200 p-3">
            <summary className="cursor-pointer font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("publication")}</summary>
            <pre className="my-2 max-h-56 overflow-auto rounded-lg bg-plane-50 p-3 text-xs whitespace-pre-wrap break-words">
              {workflow.data.publication
                ? JSON.stringify(workflow.data.publication, null, 2)
                : t("notExposed")}
            </pre>
            </details>
            <details className="my-3 rounded-lg border border-plane-200 p-3">
            <summary className="cursor-pointer font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">{t("serving")}</summary>
            <pre className="whitespace-pre-wrap break-words">
              {workflow.data.serving
                ? JSON.stringify(workflow.data.serving, null, 2)
                : t("notExposed")}
            </pre>
            </details>
            <p className="text-xs text-muted">{workflow.data.asOf}</p>
            {actions.length ? (
              <form
                className="my-4 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (action !== "withdraw") { void send(); return; }
                  try { contentActionParameters(action, values); } catch { setNotice(t("invalidParameters")); return; }
                  setConfirm({
                    operationKey: `content.withdraw:${packId}:${workflow.data.version}`,
                    title: copy("withdrawThisContentVersion"),
                    body: copy("value0Value1Value2Value3WithdrawalStopsNew", { value0: String(packId), value1: String(workflow.data.version), value2: String(workflow.data.contentDigest), value3: String(values.reason) }),
                    tone: "danger",
                    onConfirm: async () => (await send()) ?? { status: "failed", message: t("contentConflict") },
                  });
                }}
              >
                <label className="block">
                  {t("operation")}
                  <select
                    className="ml-2 max-w-full rounded border p-2"
                    disabled={busy || uncertain || !hydrated}
                    value={actions.includes(action) ? action : ""}
                    onChange={(event) => {
                      if (!edited()) return;
                      const next = event.target.value as ContentAction;
                      setAction(next);
                      setValues(initialContentActionValues);
                    }}
                  >
                    <option value="" disabled>
                      —
                    </option>
                    {actions.map((op) => (
                      <option key={op} value={op}>
                        {t(`actions.${op}`)}
                      </option>
                    ))}
                  </select>
                </label>
                {actions.includes(action) ? (
                  <ContentActionInputs
                    action={action}
                    values={values}
                    disabled={busy || uncertain || !hydrated}
                    onChange={(next) => {
                      if (!edited()) return;
                      setValues(next);
                    }}
                  />
                ) : null}
                <button
                  type="submit"
                  disabled={
                    busy ||
                    !hydrated ||
                    uncertain ||
                    !actions.includes(action) ||
                    ["confirmed", "failed", "denied"].includes(
                      controller.current.current()?.state ?? "",
                    )
                  }
                  className="rounded border p-2 disabled:opacity-50"
                >
                  {t("submit")}
                </button>
              </form>
            ) : readOnly ? null : (
              <p>{t("noActions")}</p>
            )}
          </>
        ) : (
          <p role="status">
            {t(
              workflow.state === "permission_limited"
                ? "permission"
                : "workflowUnavailable",
            )}
          </p>
        )}
        {notice ? <p role="status">{notice}</p> : null}
        {!readOnly && uncertain ? (
          <>
            <p role="status">{t("unresolvedWrite")}</p>
            {controller.current.retentionIssue() ? (
              <p role="alert">{t("retentionLimited")}</p>
            ) : null}
            <button
              type="button"
              disabled={busy || !controller.current.canRetry()}
              className="my-2 rounded border p-2"
              onClick={() => void send(true)}
            >
              {t("retry")}
            </button>
            {["expired", "invalid_or_foreign"].includes(
              controller.current.retentionIssue() ?? "",
            ) ? (
              <button
                type="button"
                disabled={busy}
                className="rounded border p-2"
                onClick={async () => {
                  if (
                    await controller.current.acknowledgeExpired(async () => {
                      const next = await readContentWorkflowBrowser(packId);
                      return next.state === "ok" && next.data.packId === packId;
                    })
                  ) {
                    setUncertain(false);
                    setNotice(t("readOnly"));
                  }
                }}
              >
                {t("acknowledgeExpired")}
              </button>
            ) : null}
          </>
        ) : null}
        <button
          type="button"
          disabled={busy}
          className="my-2 rounded border p-2"
          onClick={async () => {
            if (locked.current) return;
            locked.current = true;
            setBusy(true);
            try {
              await refresh();
            } finally {
              locked.current = false;
              setBusy(false);
              setUncertain(controller.current.unresolved());
              if (controller.current.unresolved())
                setNotice(t("unresolvedWrite"));
            }
          }}
        >
          {t("refresh")}
        </button>
      </Card>
      </div>
      <Card><h2 className="text-base font-bold">{copy("servingObservation")}</h2><Badge tone="neutral">{t("consentStates.unavailable")}</Badge><p className="mt-2 text-sm text-muted">{copy("theWorkflowExposesResolverEligibilityNotA")}</p></Card>
      <div className="break-words [&_div]:min-w-0"><ConfirmDialog config={readOnly ? null : confirm} onClose={() => setConfirm(null)} /></div>
      <Link href="/platform/corrections" className="inline-block underline">
        {t("corrections")}
      </Link>
    </div>
  );
}
