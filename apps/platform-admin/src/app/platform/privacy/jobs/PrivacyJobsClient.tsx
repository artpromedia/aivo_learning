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
  PRIVACY_COMPLETION_DEPENDENCY,
  SCOPED_PRIVACY_NOTICE,
  type PrivacyJob,
  type PrivacyCatalog,
  type PrivacyRead,
} from "@/lib/platform-api/privacy-execution";
import { PrivacyOperations, PrivacyProposedDetails } from "./PrivacyOperations";
import {
  createWriteController,
  writeScopeKey,
} from "@/lib/platform-api/d05-write-op";

export function PrivacyJobDetails({ job }: { job: PrivacyJob }) {
  return (
    <Card>
      <h2 className="font-bold">
        Job {job.id} · Status: {job.status}
      </h2>
      {!job.fullDsarConfirmed ? (
        <p className="my-2 font-bold">{SCOPED_PRIVACY_NOTICE}</p>
      ) : null}
      <p>Dependency: {PRIVACY_COMPLETION_DEPENDENCY}</p>
      {job.status === "blocked" ? (
        <p className="font-bold">
          {job.legalHold
            ? "Legal-hold block — review the hold with its owner before further execution."
            : "Blocked — legal hold or unclassified data may require review. The job read does not expose the block reason; review with the privacy owner."}
        </p>
      ) : null}
      <dl className="my-3 space-y-2">
        {Object.entries({
          Operation: job.operation,
          Tenant: job.tenantId,
          Subject: job.subjectId,
          Scope: job.scope,
          Coverage: job.coverage,
          classesDone: job.classesDone,
          externalOwnersPending: job.externalOwnersPending,
          "Exports purged (scoped)": job.exportsPurged,
          "Checkpoint digest": job.checkpointDigest,
          "As of": job.asOf,
          Updated: job.updatedAt,
        }).map(([label, value]) => (
          <div key={label}>
            <dt className="font-bold">{label}</dt>
            <dd className="break-all">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="font-bold">Owner receipts</h3>
      {job.owners.length === 0 ? (
        <p>
          No owner receipts recorded — review outstanding owners; no success
          assumed.
        </p>
      ) : (
        <ul>
          {job.owners.map((owner) => (
            <li key={owner.name} className="my-2">
              <strong>
                {owner.name}:{" "}
                {owner.ok
                  ? "Receipt reports success"
                  : "Action required — owner failed or unconfirmed"}
              </strong>
              <p>Counts: {owner.counts}</p>
              {!owner.ok ? (
                <p>
                  Error: {owner.error}. Review with the owner and resolve before
                  retrying.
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
  const t = useTranslations("d05Operations");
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
      setNotice("Enter a valid UUID for both job and tenant.");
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
        action === "run" ? "Run next privacy batch" : "Cancel privacy job",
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
            Job ID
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
            Tenant ID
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
            {busy ? "Reading / action in flight…" : "Inspect / re-read job"}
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
            Read-only controls. Only PLATFORM_ADMIN with compliance manage
            permission can operate; backend reads may also be
            permission-limited.
          </p>
        ) : null}
      </Card>
      {job?.state === "ok" ? (
        <>
          <PrivacyJobDetails job={job.data} />
          <PrivacyProposedDetails job={job.data} />
        </>
      ) : job ? (
        <Card>
          <p role="status">
            Job {job.state}: {job.error}. No current server state available.
          </p>
        </Card>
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
                : "Run next batch"}
            </button>
          ) : null}
          <button
            disabled={busy || unresolved || !hydrated}
            onClick={() => void act("cancel")}
            className="rounded border p-2 disabled:opacity-50"
          >
            Cancel job
          </button>
        </div>
      ) : null}
      <Card>
        <h2 className="font-bold">Execution catalog</h2>
        <p>
          fullPhysicalCoverageCertified: false — unclassified data remains work,
          not covered data. {PRIVACY_COMPLETION_DEPENDENCY}
        </p>
        {catalog?.state === "ok" ? (
          <>
            <p>Scope: {catalog.data.scope}</p>
            <pre className="overflow-x-auto whitespace-pre-wrap">
              {JSON.stringify(catalog.data.classes, null, 2)}
            </pre>
            {catalog.data.classes.length === 0 ? (
              <p>No classes returned; no coverage assumed.</p>
            ) : null}
          </>
        ) : (
          <p>
            Catalog {catalog ? `${catalog.state}: ${catalog.error}` : "loading"}
            .
          </p>
        )}
      </Card>
      <Card>
        <h2 className="mt-3 font-bold">
          Propose / approve / revoke policy — unavailable
        </h2>
        <p>
          Dependency: policy list/read endpoint and reviewed policy lifecycle
          evidence. No policy decisions can be inferred here.
        </p>
      </Card>
      {node}
    </div>
  );
}
