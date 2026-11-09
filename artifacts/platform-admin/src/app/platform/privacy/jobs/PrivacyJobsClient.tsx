"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/primitives";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import {
  canRetryPrivacyJob,
  isPrivacyUuid,
  readPrivacyCatalog,
  readPrivacyJob,
  type PrivacyJob,
  type PrivacyCatalog,
  type PrivacyRead,
} from "@/lib/platform-api/privacy-execution";
import { PrivacyOperations, PrivacyProposedDetails } from "./PrivacyOperations";
import { ReadFailure } from "@/components/platform-admin-b/ReadFailure";
import {
  createWriteController,
  writeScopeKey,
} from "@/lib/platform-api/d05-write-op";

export function PrivacyJobDetails({ job }: { job: PrivacyJob }) {
  const d = useTranslations("d05Operations.privacyJobs");
  return (
    <Card>
      <h2 className="font-bold">
        {d("jobTitle", { id: job.id, status: job.status })}
      </h2>
      {!job.fullDsarConfirmed ? (
        <p className="my-2 font-bold">{d("scopedNotice")}</p>
      ) : null}
      <p>{d("dependency", { dependency: d("completionDependency") })}</p>
      {job.status === "blocked" ? (
        <p className="font-bold">
          {job.legalHold
            ? d("legalHold")
            : d("blocked")}
        </p>
      ) : null}
      <dl className="my-3 space-y-2">
        {Object.entries({
          operation: job.operation,
          tenant: job.tenantId,
          subject: job.subjectId,
          scope: job.scope,
          coverage: job.coverage,
          classesDone: job.classesDone,
          externalOwnersPending: job.externalOwnersPending,
          exportsPurged: job.exportsPurged,
          checkpointDigest: job.checkpointDigest,
          asOf: job.asOf,
          updated: job.updatedAt,
        }).map(([label, value]) => (
          <div key={label}>
            <dt className="font-bold">{d(`fields.${label}`)}</dt>
            <dd className="break-all">{value === "Not recorded" ? d("notRecorded") : value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="font-bold">{d("ownerReceipts")}</h3>
      {job.owners.length === 0 ? (
        <p>
          {d("noOwners")}
        </p>
      ) : (
        <ul>
          {job.owners.map((owner) => (
            <li key={owner.name} className="my-2">
              <strong>
                {owner.name}:{" "}
                {owner.ok
                  ? d("ownerSuccess")
                  : d("ownerFailure")}
              </strong>
              <p>{d("counts", { counts: owner.counts })}</p>
              {!owner.ok ? (
                <p>
                  {d("ownerError", { error: owner.error })}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function PrivacyJobsClient({
  canManage,
  operator,
  operatorId,
}: {
  canManage: boolean;
  operator: Operator;
  operatorId: string;
}) {
  const common = useTranslations("platformB.common");
  const t = useTranslations("d05Operations");
  const d = useTranslations("d05Operations.privacyJobs");
  const [id, setId] = useState("");
  const [tenant, setTenant] = useState("");
  const [job, setJob] = useState<PrivacyRead<PrivacyJob> | null>(null);
  const [catalog, setCatalog] = useState<PrivacyRead<PrivacyCatalog> | null>(
    null,
  );
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [unresolved, setUnresolved] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const controller = useRef(createWriteController());
  const inFlight = useRef(false);
  const generation = useRef(0);
  const readAndRecover = useCallback(
    async (jobId: string, tenantId: string) => {
      const mine = generation.current;
      const read = await readPrivacyJob(jobId, tenantId);
      if (mine !== generation.current) return;
      setJob(read);
      if (
        read.state === "ok" &&
        ["complete", "cancelled"].includes(read.data.status)
      ) {
        await controller.current.recover(
          async () => read,
          jobId,
          (data) => (data.state === "ok" ? data.data.id : null),
        );
      }
      setUnresolved(controller.current.unresolved());
    },
    [],
  );
  useEffect(() => {
    const writes = controller.current;
    const epoch = generation;
    writes.restore({ operatorId, kind: "privacy-job" });
    setUnresolved(writes.unresolved());
    setHydrated(true);
    const retained = writes.current();
    const family = retained
      ? (JSON.parse(retained.scopeKey) as string[])
      : writes.retainedFamily();
    if (family) {
      const [, tenantId, jobId] = family;
      setId(jobId);
      setTenant(tenantId);
      void readAndRecover(jobId, tenantId);
    }
    return () => {
      epoch.current++;
      writes.invalidate();
    };
  }, [operatorId, readAndRecover]);
  const { run, node } = useStepUp(operator);
  useEffect(() => {
    let active = true;
    void readPrivacyCatalog().then((result) => {
      if (active) setCatalog(result);
    });
    return () => {
      active = false;
    };
  }, []);

  async function inspect() {
    if (inFlight.current) return;
    if (!isPrivacyUuid(id) || !isPrivacyUuid(tenant)) {
      setNotice(d("invalidIds"));
      setJob(null);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setJob(null);
    setNotice("");
    try {
      await readAndRecover(id, tenant);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  async function act(action: "run" | "cancel") {
    if (
      inFlight.current ||
      !hydrated ||
      controller.current.unresolved() ||
      !canManage ||
      job?.state !== "ok" ||
      ["complete", "cancelled"].includes(job.data.status)
    )
      return;
    const current = job.data;
    if (
      action === "run" &&
      ["partial", "blocked"].includes(current.status) &&
      !canRetryPrivacyJob(current)
    )
      return;
    const mine = generation.current;
    controller.current.invalidate();
    const prepared = controller.current.prepare({
      scopeKey: writeScopeKey(
        operatorId,
        current.tenantId,
        current.id,
        current.updatedAt,
      ),
      method: "POST",
      path: `governance/api/governance/execution/jobs/${encodeURIComponent(current.id)}/${action}`,
      body: { tenantId: current.tenantId },
    });
    if (prepared.blocked) {
      setUnresolved(true);
      setNotice(t("unresolvedWrite"));
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setJob(null);
    setNotice("");
    try {
      await run(
        "dsar.erase",
        action === "run" ? d("runOperation") : d("cancelOperation"),
        async (token) => {
          if (mine !== generation.current)
            return { status: "error", error: "superseded" };
          setJob(null);
          const outcome = await controller.current.send(
            (wire: unknown) =>
              wire &&
              typeof wire === "object" &&
              "id" in wire &&
              wire.id === current.id
                ? current.id
                : null,
            token,
          );
          if (!outcome) return { status: "error", error: "unresolved_write" };
          if (mine === generation.current) {
            await readAndRecover(current.id, current.tenantId);
            setNotice(
              controller.current.unresolved()
                ? t("unresolvedWrite")
                : outcome.operation.state === "denied"
                  ? t("permission")
                  : outcome.result.status === "error"
                    ? `${t("failed")}: ${outcome.result.code ?? outcome.result.error}`
                    : t("readOnly"),
            );
          }
          return outcome.result;
        },
      );
    } finally {
      inFlight.current = false;
      setBusy(false);
      setUnresolved(controller.current.unresolved());
    }
  }
  const actionable =
    job?.state === "ok" && !["complete", "cancelled"].includes(job.data.status);
  return (
    <div className="space-y-4 text-sm">
      <PrivacyOperations
        operatorId={operatorId}
        operator={operator}
        canManage={canManage}
        viewGeneration={generation}
        onRead={(read) => {
          generation.current++;
          setJob(read);
          if (read.state === "ok") {
            setId(read.data.id);
            setTenant(read.data.tenantId);
          }
        }}
      />
      <Card>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void inspect();
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <label>
            {d("jobId")}
            <input
              className="block rounded border p-2"
              value={id}
              disabled={busy || unresolved || !hydrated}
              onChange={(event) => {
                generation.current++;
                setId(event.target.value);
                setJob(null);
              }}
              required
            />
          </label>
          <label>
            {t("tenant")}
            <input
              className="block rounded border p-2"
              value={tenant}
              disabled={busy || unresolved || !hydrated}
              onChange={(event) => {
                generation.current++;
                setTenant(event.target.value);
                setJob(null);
              }}
              required
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded border p-2 disabled:opacity-50"
          >
            {busy ? d("reading") : d("inspect")}
          </button>
        </form>
        {notice ? (
          <p role="status" className="mt-3">
            {notice}
          </p>
        ) : null}
        {unresolved ? <p role="status">{t("unresolvedWrite")}</p> : null}
        {controller.current.retentionIssue() ? (
          <p role="alert">{t("retentionLimited")}</p>
        ) : null}
        {["expired", "invalid_or_foreign"].includes(
          controller.current.retentionIssue() ?? "",
        ) ? (
          <button
            type="button"
            disabled={busy || !isPrivacyUuid(id) || !isPrivacyUuid(tenant)}
            className="rounded border p-2"
            onClick={async () => {
              if (
                await controller.current.acknowledgeExpired(
                  async () => (await readPrivacyJob(id, tenant)).state === "ok",
                )
              ) {
                setUnresolved(false);
                setNotice(t("readOnly"));
              }
            }}
          >
            {t("acknowledgeExpired")}
          </button>
        ) : null}
        {!canManage ? (
          <p>
            {d("readOnlyControls")}
          </p>
        ) : null}
      </Card>
      {job?.state === "ok" ? (
        <>
          <PrivacyJobDetails job={job.data} />
          <PrivacyProposedDetails job={job.data} />
        </>
      ) : job ? (
        <ReadFailure reason={common("readUnavailable")} onRetry={() => void inspect()} />
      ) : null}
      {canManage && actionable ? (
        <div className="flex gap-3">
          {job?.state === "ok" &&
          (!["partial", "blocked"].includes(job.data.status) ||
            canRetryPrivacyJob(job.data)) ? (
            <button
              disabled={busy || unresolved || !hydrated}
              onClick={() => void act("run")}
              className="rounded border p-2 disabled:opacity-50"
            >
              {["partial", "blocked"].includes(job.data.status)
                ? t("retry")
                : d("runBatch")}
            </button>
          ) : null}
          <button
            disabled={busy || unresolved || !hydrated}
            onClick={() => void act("cancel")}
            className="rounded border p-2 disabled:opacity-50"
          >
            {d("cancelJob")}
          </button>
        </div>
      ) : null}
      <Card>
        <h2 className="font-bold">{d("catalogTitle")}</h2>
        <p>
          {d("catalogNote", { dependency: d("completionDependency") })}
        </p>
        {catalog?.state === "ok" ? (
          <>
            <p>{d("catalogScope", { scope: catalog.data.scope })}</p>
            <pre className="overflow-x-auto whitespace-pre-wrap">
              {JSON.stringify(catalog.data.classes, null, 2)}
            </pre>
            {catalog.data.classes.length === 0 ? (
              <p>{d("noClasses")}</p>
            ) : null}
          </>
        ) : (
          <p>
            {catalog ? d("catalogFailure", { state: catalog.state, error: catalog.error }) : d("catalogLoading")}
          </p>
        )}
      </Card>
      <Card>
        <h2 className="mt-3 font-bold">
          {d("policyTitle")}
        </h2>
        <p>
          {d("policyDependency")}
        </p>
      </Card>
      {node}
    </div>
  );
}
