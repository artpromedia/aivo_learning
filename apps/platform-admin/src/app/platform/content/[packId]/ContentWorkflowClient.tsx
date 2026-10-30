"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/primitives";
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
  tenantId,
  initialPack,
  initialWorkflow,
}: {
  packId: string;
  operatorId: string;
  tenantId: string;
  initialPack: D05Read<ContentDetail>;
  initialWorkflow: D05Read<ContentWorkflow>;
}) {
  const t = useTranslations("d05Operations");
  const [pack, setPack] = useState(initialPack);
  const [workflow, setWorkflow] = useState(initialWorkflow);
  const [action, setAction] = useState<ContentAction>("create_task");
  const [values, setValues] = useState(initialContentActionValues);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const controller = useRef(createWriteController());
  const epoch = useRef(0);
  const locked = useRef(false);
  const actions =
    pack.state === "ok" &&
    workflow.state === "ok" &&
    workflow.data.caller.id === operatorId
      ? allowedContentActions(pack.data, workflow.data)
      : [];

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
  }, [operatorId, tenantId, packId, t, refresh]);
  async function send(retry = false) {
    if (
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
      <h1 className="text-xl font-bold">{t("contentDetail")}</h1>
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
                <div key={key}>
                  <dt>{key}</dt>
                  <dd className="break-all">{value}</dd>
                </div>
              ))}
            </dl>
            <h3>{t("declaredReview")}</h3>
            <pre className="whitespace-pre-wrap break-words">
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
            <pre className="whitespace-pre-wrap break-words">
              {JSON.stringify(workflow.data.tasks, null, 2)}
            </pre>
            <h3>{t("reviews")}</h3>
            <pre className="whitespace-pre-wrap break-words">
              {JSON.stringify(workflow.data.reviews, null, 2)}
            </pre>
            <h3>{t("publication")}</h3>
            <pre className="whitespace-pre-wrap break-words">
              {workflow.data.publication
                ? JSON.stringify(workflow.data.publication, null, 2)
                : t("notExposed")}
            </pre>
            <h3>{t("serving")}</h3>
            <pre className="whitespace-pre-wrap break-words">
              {workflow.data.serving
                ? JSON.stringify(workflow.data.serving, null, 2)
                : t("notExposed")}
            </pre>
            <p>{workflow.data.asOf}</p>
            {actions.length ? (
              <form
                className="my-4 space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void send();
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
            ) : (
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
        {uncertain ? (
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
      <Link href="/platform/corrections" className="inline-block underline">
        {t("corrections")}
      </Link>
    </div>
  );
}
