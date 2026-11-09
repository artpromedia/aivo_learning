"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/primitives";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import {
  createWriteController,
  writeScopeKey,
} from "@/lib/platform-api/d05-write-op";
import {
  eligiblePrivacyPolicies,
  isPrivacyUuid,
  privacyCreationAvailability,
  privacyCreatePath,
  privacyCreateReceipt,
  readPrivacyJob,
  readPrivacyJobs,
  readPrivacyPolicies,
  type PrivacyJob,
  type PrivacyJobs,
  type PrivacyPolicies,
  type PrivacyRead,
} from "@/lib/platform-api/privacy-execution";

export function PrivacyProposedDetails({ job }: { job: PrivacyJob }) {
  const t = useTranslations("d05Operations");
  const d = useTranslations("d05Operations.privacyJobs");
  return (
    <Card>
      <h2 className="font-bold">{t("evidence")}</h2>
      <p>{job.fullDsarConfirmed ? t("full") : t("scoped")}</p>
      <dl>
        {[
          "scopeKind",
          "owners",
          "legalHolds",
          "unclassified",
          "objectStores",
          "checkpoints",
          "blockReason",
          "allowedActions",
        ].map((key) => (
          <div key={key} className="my-2">
            <dt className="font-bold">{d(`fields.${key}`)}</dt>
            <dd className="whitespace-pre-wrap break-words">
              {key in job.details
                ? JSON.stringify(
                    job.details[key as keyof typeof job.details],
                    null,
                    2,
                  )
                : t("notExposed")}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export function PrivacyOperations({
  operatorId,
  operator,
  canManage,
  onRead,
  viewGeneration,
}: {
  operatorId: string;
  operator: Operator;
  canManage: boolean;
  onRead: (read: PrivacyRead<PrivacyJob>) => void;
  viewGeneration: MutableRefObject<number>;
}) {
  const t = useTranslations("d05Operations");
  const [policies, setPolicies] = useState<PrivacyRead<PrivacyPolicies> | null>(
    null,
  );
  const [jobs, setJobs] = useState<PrivacyRead<PrivacyJobs> | null>(null);
  const [tenantId, setTenantId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [policyId, setPolicyId] = useState("");
  const [operation, setOperation] = useState<"export" | "erase" | "retention">(
    "export",
  );
  const [recoveryId, setRecoveryId] = useState("");
  const [notice, setNotice] = useState("");
  const [unknown, setUnknown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const controller = useRef(createWriteController());
  const generation = useRef(0);
  const lock = useRef(false);
  const { run, node } = useStepUp(operator);
  useEffect(() => {
    let active = true;
    const writes = controller.current;
    const epoch = generation;
    writes.restore({ operatorId, kind: "privacy-create" });
    const retained = writes.current();
    const family = retained
      ? (JSON.parse(retained.scopeKey) as string[])
      : writes.retainedFamily();
    if (family) {
      const [, tenant, subject] = family;
      setTenantId(tenant);
      setSubjectId(subject);
      if (
        retained?.body &&
        typeof retained.body === "object" &&
        "policyId" in retained.body
      ) {
        const body = retained.body as {
          policyId: string;
          operation: "export" | "erase" | "retention";
        };
        setPolicyId(body.policyId);
        setOperation(body.operation);
      }
    }
    setUnknown(writes.unresolved());
    if (writes.unresolved()) setNotice(t("unresolvedWrite"));
    setHydrated(true);
    void readPrivacyPolicies().then((data) => {
      if (active) setPolicies(data);
    });
    return () => {
      active = false;
      epoch.current++;
      writes.invalidate();
    };
  }, [operatorId, t]);
  function edited() {
    if (!controller.current.invalidate()) return false;
    generation.current++;
    setUnknown(false);
    setNotice("");
    setJobs(null);
    setRecoveryId("");
    return true;
  }
  const eligible =
    policies?.state === "ok" ? eligiblePrivacyPolicies(policies.data) : [];
  const selected = eligible.find((policy) => policy.id === policyId);
  const valid =
    isPrivacyUuid(tenantId) && isPrivacyUuid(subjectId) && !!selected;

  async function list(cursor = "") {
    if (lock.current || !isPrivacyUuid(tenantId)) return;
    const mine = generation.current;
    lock.current = true;
    setBusy(true);
    setJobs(null);
    try {
      const result = await readPrivacyJobs(tenantId, "", cursor);
      if (mine === generation.current) setJobs(result);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function create(retry = false) {
    if (
      lock.current ||
      !canManage ||
      !hydrated ||
      (retry ? !controller.current.canRetry() : unknown || !valid || !selected)
    )
      return;
    const mine = generation.current;
    const view = ++viewGeneration.current;
    if (!retry) {
      const prepared = controller.current.prepare({
        scopeKey: writeScopeKey(
          operatorId,
          tenantId,
          subjectId,
          `${selected!.version}:${selected!.manifestHash}`,
        ),
        method: "POST",
        path: privacyCreatePath,
        body: { tenantId, subjectId, operation, policyId },
      });
      if (prepared.blocked) {
        setUnknown(true);
        setNotice(t("unresolvedWrite"));
        return;
      }
    }
    lock.current = true;
    setBusy(true);
    setNotice("");
    try {
      await run("dsar.erase", t("create"), async (token) => {
        const outcome = await controller.current.send(
          privacyCreateReceipt,
          token,
        );
        if (!outcome || mine !== generation.current)
          return { status: "error", error: "superseded" };
        setUnknown(outcome.operation.state === "unknown");
        const receipt = outcome.operation.receiptId;
        if (receipt) {
          setRecoveryId(receipt);
          const current = await readPrivacyJob(receipt, tenantId);
          if (mine === generation.current && view === viewGeneration.current) {
            onRead(current);
            setNotice(t("readOnly"));
          }
        } else {
          const result = outcome.result;
          const code =
            result.status === "error" ? (result.code ?? result.error) : "";
          const key =
            outcome.operation.state === "unknown"
              ? "unknown"
              : code === "idempotency_conflict"
                ? "conflict"
                : code === "approved_privacy_manifest_required"
                  ? "policyRequired"
                  : outcome.result.status === "error" &&
                      outcome.result.httpStatus === 428
                    ? "keyRequired"
                    : outcome.operation.state === "denied"
                      ? "permission"
                      : "failed";
          setNotice(t(key));
        }
        return outcome.result;
      });
    } finally {
      lock.current = false;
      setBusy(false);
      setUnknown(controller.current.unresolved());
      if (controller.current.unresolved()) setNotice(t("unresolvedWrite"));
    }
  }
  async function recover() {
    if (lock.current || !isPrivacyUuid(recoveryId) || !isPrivacyUuid(tenantId))
      return;
    const mine = generation.current;
    const view = ++viewGeneration.current;
    lock.current = true;
    setBusy(true);
    try {
      const current = await readPrivacyJob(recoveryId, tenantId);
      if (mine === generation.current) {
        if (view === viewGeneration.current) onRead(current);
        setNotice(t("recoveryUnknown"));
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Card>
      <h2 className="font-bold">{t("create")}</h2>
      <p role="status">{t(privacyCreationAvailability(policies))}</p>
      <form
        className="my-3 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <label>
          {t("tenant")}
          <input
            required
            className="block rounded border p-2"
            disabled={busy || unknown || !hydrated}
            value={tenantId}
            onChange={(event) => {
              if (!edited()) return;
              setTenantId(event.target.value);
            }}
          />
        </label>
        <label>
          {t("subject")}
          <input
            required
            className="block rounded border p-2"
            disabled={busy || unknown || !hydrated}
            value={subjectId}
            onChange={(event) => {
              if (!edited()) return;
              setSubjectId(event.target.value);
            }}
          />
        </label>
        <label>
          {t("operation")}
          <select
            className="block rounded border p-2"
            disabled={busy || unknown || !hydrated}
            value={operation}
            onChange={(event) => {
              if (!edited()) return;
              setOperation(event.target.value as typeof operation);
            }}
          >
            {["export", "erase", "retention"].map((op) => (
              <option key={op} value={op}>
                {t(op)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("policy")}
          <select
            required
            className="block max-w-full rounded border p-2"
            disabled={busy || unknown || !hydrated || !eligible.length}
            value={policyId}
            onChange={(event) => {
              if (!edited()) return;
              setPolicyId(event.target.value);
            }}
          >
            <option value="">—</option>
            {eligible.map((policy) => (
              <option key={policy.id} value={policy.id}>
                {policy.id} · {policy.version}
              </option>
            ))}
          </select>
        </label>
        {canManage && eligible.length > 0 ? (
          <button
            type="submit"
            disabled={
              busy ||
              unknown ||
              !hydrated ||
              !valid ||
              ["confirmed", "failed"].includes(
                controller.current.current()?.state ?? "",
              )
            }
            className="rounded border p-2 disabled:opacity-50"
          >
            {t("create")}
          </button>
        ) : (
          <span>{canManage ? t("policiesUnavailable") : t("permission")}</span>
        )}
        <button
          type="button"
          disabled={busy || !isPrivacyUuid(tenantId)}
          className="rounded border p-2 disabled:opacity-50"
          onClick={() => void list()}
        >
          {t("list")}
        </button>
      </form>
      {notice ? <p role="status">{notice}</p> : null}
      {unknown ? (
        <>
          <p role="status">{t("unresolvedWrite")}</p>
          <p role="status">{t("createReplay")}</p>
          {controller.current.retentionIssue() ? (
            <p role="alert">{t("retentionLimited")}</p>
          ) : null}
          <button
            type="button"
            disabled={busy || !canManage || !controller.current.canRetry()}
            className="rounded border p-2"
            onClick={() => void create(true)}
          >
            {t("retry")}
          </button>
          <div className="my-3 flex flex-wrap items-end gap-3">
            <label>
              {t("recoveryId")}
              <input
                className="block rounded border p-2"
                disabled={busy}
                value={recoveryId}
                onChange={(event) => setRecoveryId(event.target.value)}
              />
            </label>
            <button
              type="button"
              className="rounded border p-2"
              disabled={busy || !isPrivacyUuid(recoveryId)}
              onClick={() => void recover()}
            >
              {t("recover")}
            </button>
          </div>
          {["expired", "invalid_or_foreign"].includes(
            controller.current.retentionIssue() ?? "",
          ) ? (
            <button
              type="button"
              disabled={busy || !isPrivacyUuid(recoveryId)}
              className="rounded border p-2"
              onClick={async () => {
                if (
                  await controller.current.acknowledgeExpired(
                    async () =>
                      (await readPrivacyJob(recoveryId, tenantId)).state ===
                      "ok",
                  )
                ) {
                  setUnknown(false);
                  setNotice(t("readOnly"));
                }
              }}
            >
              {t("acknowledgeExpired")}
            </button>
          ) : null}
        </>
      ) : null}
      {jobs?.state === "ok" ? (
        <>
          <ul>
            {jobs.data.jobs.map((job) => (
              <li key={job.id} className="my-2 break-all">
                <button
                  type="button"
                  className="underline"
                  disabled={busy}
                  onClick={async () => {
                    const mine = generation.current;
                    const view = ++viewGeneration.current;
                    const read = await readPrivacyJob(job.id, tenantId);
                    if (
                      mine === generation.current &&
                      view === viewGeneration.current
                    )
                      onRead(read);
                  }}
                >
                  {job.id} · {job.status} · {job.operation}
                </button>
              </li>
            ))}
          </ul>
          {!jobs.data.jobs.length ? <p>{t("empty")}</p> : null}
          {jobs.data.nextCursor ? (
            <button
              type="button"
              disabled={busy}
              className="rounded border p-2"
              onClick={() => void list(jobs.data.nextCursor!)}
            >
              {t("next")}
            </button>
          ) : null}
        </>
      ) : jobs ? (
        <p role="status">
          {jobs.state === "permission-limited"
            ? t("permission")
            : t("listUnavailable")}
        </p>
      ) : null}
      {node}
    </Card>
  );
}
