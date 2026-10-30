"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Badge, Button, Card } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
import { cursorFetcher } from "@/lib/platform-api/grid";
import {
  deactivateOperator,
  inviteOperator,
  reactivateOperator,
  resetOperatorPassword,
} from "@/lib/platform-api";
import {
  adaptCreateStaffResponse,
  adaptCredentialDelivery,
  adaptOperator,
  classifyMutation,
  lookupOperatorByEmail,
  type AssignableRoles,
  type CredentialDelivery,
  type CreateStaffResponse,
  type OperatorEmailLookup,
} from "@/lib/platform-api/operator-access";
import { useCreateIntent } from "@/lib/use-create-intent";
import type { OperatorRow, Result } from "@/lib/platform-api/types";
import { DialogTrap } from "@aivo/overlay-kit";
import { platformRoleFromWire, ROLES } from "@/lib/rbac/roles";

export interface MatrixRow {
  label: string;
  cells: ("manage" | "read" | "none")[];
}

const ACCESS_TONE: Record<string, "ok" | "info" | "neutral"> = { manage: "ok", read: "info", none: "neutral" };
const UNCERTAIN_INVITE_KEY = "aivo.access.uncertainInvite";
const FIELD = "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-[13.5px] text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";

type Authority = "ok" | "denied" | "signed_out";
type OperatorAction = "suspend" | "reactivate" | "reset";

function roleLabel(role: string) {
  const mapped = platformRoleFromWire(role);
  return mapped ? ROLES[mapped].label : role;
}

function credentialDeliveryLine(delivery: CredentialDelivery) {
  if (delivery.state === "queued") {
    return "Credential email queued for delivery. Queued is not delivered — confirm the operator received it.";
  }
  if (delivery.state === "failed") {
    return `Credential email failed (${delivery.reason}). The account exists.`;
  }
  return "The service did not report credential delivery.";
}

interface InviteRecord {
  email: string;
  name: string;
  role: string;
  at: string;
  actorId: string;
}

type InviteSubmission =
  | { state: "confirmed"; response: CreateStaffResponse }
  | { state: "rejected"; message: string }
  | { state: "uncertain" }
  | { state: "step_up_cancelled" }
  | { state: "authority_lost" };

type CreatePanelResult =
  | { state: "created"; response: CreateStaffResponse; heading: string }
  | { state: "directory"; heading: string };

function ReasonDialog({
  action,
  row,
  busy,
  notice,
  error,
  onCancel,
  onConfirm,
}: {
  action: OperatorAction;
  row: OperatorRow;
  busy: boolean;
  notice: string | null;
  error: string | null;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const label = action === "suspend" ? "Suspend operator" : action === "reactivate" ? "Reactivate operator" : "Reset credential";
  const [validation, setValidation] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="operator-reason-title"
        className="w-[min(520px,100%)] rounded-3xl bg-white p-6 shadow-2xl"
      >
        <DialogTrap onClose={onCancel} />
        <h2 id="operator-reason-title" className="font-heading text-lg font-semibold text-ink">{label}</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">{row.name} · {row.email}</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          Reason
          <textarea
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            className={FIELD}
            aria-describedby={validation ? "operator-reason-error" : undefined}
          />
        </label>
        {validation ? <p id="operator-reason-error" role="alert" className="mt-2 text-[13px] font-semibold text-red-600">{validation}</p> : null}
        {notice ? <p role="status" className="mt-3 text-[13px] font-semibold text-amber-800">{notice}</p> : null}
        {error ? <p role="alert" className="mt-3 text-[13px] font-semibold text-red-600">{error}</p> : null}
        <div className="mt-5 flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button
            disabled={busy}
            onClick={() => {
              if (!reason.trim()) {
                setValidation("A reason is required.");
                return;
              }
              setValidation(null);
              void onConfirm(reason);
            }}
          >
            {busy ? "Working…" : notice ? "Retry" : "Confirm"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function InviteDialog({
  assignableRoles,
  selfId,
  initialRecord,
  onClose,
  onAuthorityChange,
  onUncertainRecord,
  onRetryDelivery,
  onSubmit,
}: {
  assignableRoles: AssignableRoles;
  selfId: string;
  initialRecord: InviteRecord | null;
  onClose: () => void;
  onAuthorityChange: (state: Authority) => void;
  onUncertainRecord: (record: InviteRecord | null) => void;
  onRetryDelivery: (response: CreateStaffResponse) => void;
  onSubmit: (input: { email: string; name: string; role: string }) => Promise<InviteSubmission>;
}) {
  const [email, setEmail] = useState(initialRecord?.email ?? "");
  const [name, setName] = useState(initialRecord?.name ?? "");
  const provisionableRoles = assignableRoles.state === "available" ? assignableRoles.provisionable : [];
  const [role, setRole] = useState(() => (
    initialRecord && provisionableRoles.some((candidate) => candidate.role === initialRecord.role)
      ? initialRecord.role
      : provisionableRoles[0]?.role ?? ""
  ));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<CreatePanelResult | null>(null);
  const [uncertain, setUncertain] = useState<InviteRecord | null>(initialRecord);
  const selectedRole = provisionableRoles.find((candidate) => candidate.role === role);

  const saveUncertain = (record: InviteRecord) => {
    setUncertain(record);
    sessionStorage.setItem(UNCERTAIN_INVITE_KEY, JSON.stringify(record));
    onUncertainRecord(record);
  };

  const submit = async (input: { email: string; name: string; role: string }) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    const submitted = await onSubmit(input);
    setBusy(false);
    if (submitted.state === "confirmed") {
      sessionStorage.removeItem(UNCERTAIN_INVITE_KEY);
      setUncertain(null);
      onUncertainRecord(null);
      const response = {
        ...submitted.response,
        email: submitted.response.email || input.email,
        name: submitted.response.name || input.name,
        role: submitted.response.role || input.role,
      };
      setResult({
        state: "created",
        response,
        heading: `Account saved for ${response.email} as ${roleLabel(response.role)}.`,
      });
      return;
    }
    if (submitted.state === "rejected") {
      setError(submitted.message);
      return;
    }
    if (submitted.state === "step_up_cancelled") {
      setNotice("Step-up cancelled; nothing was changed.");
      return;
    }
    if (submitted.state === "authority_lost") {
      onClose();
      return;
    }
    const record: InviteRecord = {
      ...input,
      at: uncertain?.at ?? new Date().toISOString(),
      actorId: selfId,
    };
    saveUncertain(record);
  };

  const checkDirectory = async () => {
    if (!uncertain) return;
    setBusy(true);
    setError(null);
    const lookup: OperatorEmailLookup = await lookupOperatorByEmail(uncertain.email);
    setBusy(false);
    if (lookup.state === "found") {
      sessionStorage.removeItem(UNCERTAIN_INVITE_KEY);
      setUncertain(null);
      onUncertainRecord(null);
      setResult({
        state: "directory",
        heading: "Account found in directory; credential delivery is not confirmed.",
      });
    } else if (lookup.state === "not_found") {
      setNotice("No matching account is visible in the directory. Verify before submitting again.");
    } else if (lookup.state === "denied") {
      onAuthorityChange("denied");
      onClose();
    } else {
      setError("Directory check unavailable. The account creation outcome is still uncertain.");
    }
  };

  const roleAvailable = assignableRoles.state === "available" && provisionableRoles.length > 0;
  const canSubmit = roleAvailable && email.trim() && name.trim() && role && !busy && !uncertain && !result;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-operator-title"
        className="w-[min(520px,100%)] rounded-3xl bg-white p-6 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <DialogTrap onClose={onClose} />
        <h2 id="create-operator-title" className="font-heading text-lg font-semibold text-ink">Create operator account</h2>
        <p className="mt-1.5 text-[13px] text-slate-500">
          Creates a platform account. The identity service may queue a temporary password email for this address, and the operator sets their own password at first sign-in. This is not an SSO invitation.
        </p>

        {result ? (
          <div className={result.state === "created" && result.response.delivery.state === "failed"
            ? "mt-5 rounded-xl border border-red-200 bg-red-50 p-4"
            : "mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4"}
          >
            <p className={result.state === "created" && result.response.delivery.state === "failed"
              ? "font-semibold text-red-900"
              : "font-semibold text-emerald-900"}
            >
              {result.heading}
            </p>
            {result.state === "created" ? (
              result.response.delivery.state === "failed" ? (
                <div role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 p-3 text-[13px] text-red-800">
                  <p>{credentialDeliveryLine(result.response.delivery)}</p>
                  {result.response.delivery.retryable && result.response.delivery.retryAction === "reset-password" ? (
                    <Button
                      className="mt-3"
                      onClick={() => onRetryDelivery(result.response)}
                    >
                      Reset credential to resend
                    </Button>
                  ) : (
                    <p className="mt-1">This failure can&apos;t be retried by resending; check the email address.</p>
                  )}
                </div>
              ) : (
                <p className="mt-1 text-[13px] text-emerald-800">
                  {credentialDeliveryLine(result.response.delivery)}
                </p>
              )
            ) : null}
          </div>
        ) : (
          <>
            <label className="mt-4 block text-xs font-bold text-slate-600">
              Name
              <input required className={FIELD} value={name} onChange={(event) => setName(event.target.value)} autoFocus />
            </label>
            <label className="mt-3 block text-xs font-bold text-slate-600">
              Work email
              <input required type="email" className={FIELD} value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label className="mt-3 block text-xs font-bold text-slate-600">
              Role
              <select
                className={FIELD}
                value={role}
                onChange={(event) => setRole(event.target.value)}
                disabled={!roleAvailable}
                aria-describedby="operator-role-description"
              >
                {provisionableRoles.map((assignableRole) => (
                  <option key={assignableRole.role} value={assignableRole.role}>{roleLabel(assignableRole.role)}</option>
                ))}
              </select>
            </label>
            {selectedRole ? (
              <p id="operator-role-description" className="mt-1 text-[12px] text-slate-500">{selectedRole.description}</p>
            ) : null}
            {assignableRoles.state === "available" && assignableRoles.privileged.length > 0 ? (
              <ul className="mt-3 space-y-1 text-[12px] text-slate-500">
                {assignableRoles.privileged.map((privilegedRole) => (
                  <li key={privilegedRole.role}>
                    {roleLabel(privilegedRole.role)} isn&apos;t offered here: {privilegedRole.description}
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}

        {uncertain && !result ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[13px] text-amber-900">
            <p>We couldn&apos;t confirm whether the account was created. Don&apos;t submit again until you check the directory.</p>
            {notice ? <p role="status" className="mt-2">{notice}</p> : null}
            {error ? <p role="alert" className="mt-2">{error}</p> : null}
            <div className="mt-3 flex gap-2">
              <Button onClick={() => void checkDirectory()} disabled={busy}>Check directory</Button>
              {notice ? (
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void submit({ email: uncertain.email, name: uncertain.name, role: uncertain.role })}
                >
                  Submit again
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
        {error && !uncertain ? <p role="alert" className="mt-3 text-[13px] font-semibold text-red-600">{error}</p> : null}
        {notice && !uncertain ? <p role="status" className="mt-3 text-[13px] font-semibold text-amber-800">{notice}</p> : null}

        {!result ? (
          <div className="mt-5 flex justify-end gap-2.5">
            <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
            {!uncertain ? (
              <Button
                disabled={!canSubmit}
                onClick={() => {
                  if (!/.+@.+\..+/.test(email.trim())) {
                    setError("Enter a valid work email.");
                    return;
                  }
                  void submit({ email: email.trim(), name: name.trim(), role });
                }}
              >
                {busy ? "Creating…" : "Create account"}
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="mt-5 flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        )}
      </div>
    </div>
  );
}

export function AccessClient({
  canManage,
  canProvision,
  selfId,
  assignableRoles,
  operator,
  matrix,
  roleCols,
}: {
  canManage: boolean;
  canProvision: boolean;
  selfId: string;
  assignableRoles: AssignableRoles;
  operator: Operator;
  matrix: MatrixRow[];
  roleCols: { key: string; label: string; color: string }[];
}) {
  const [inviting, setInviting] = useState(false);
  const [restoreInvite, setRestoreInvite] = useState<InviteRecord | null>(null);
  const [authority, setAuthority] = useState<Authority>("ok");
  const [reload, setReload] = useState(0);
  const [actionState, setActionState] = useState<{
    row: OperatorRow;
    action: OperatorAction;
    busy: boolean;
    notice: string | null;
    error: string | null;
  } | null>(null);
  const [actionResult, setActionResult] = useState<{ delivery: CredentialDelivery } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const lastMutation = useRef<Result<unknown> | null>(null);
  const lastMutationDelivery = useRef<CredentialDelivery | null>(null);
  const lastCreate = useRef<Result<unknown> | null>(null);
  const lastCreateResponse = useRef<CreateStaffResponse | null>(null);
  const { run, node } = useStepUp(operator);
  const effectiveProvision = canManage && canProvision && authority === "ok";

  useEffect(() => {
    setAuthority("ok");
    setActionState(null);
    setActionResult(null);
    setInviting(false);
    setAnnouncement("");
  }, [selfId]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(UNCERTAIN_INVITE_KEY);
      if (!raw) {
        setRestoreInvite(null);
        return;
      }
      const record = JSON.parse(raw) as InviteRecord;
      if (record.actorId === selfId && record.email && record.name && record.role) {
        setRestoreInvite(record);
        setInviting(true);
      } else {
        sessionStorage.removeItem(UNCERTAIN_INVITE_KEY);
        setRestoreInvite(null);
      }
    } catch {
      sessionStorage.removeItem(UNCERTAIN_INVITE_KEY);
      setRestoreInvite(null);
    }
  }, [selfId]);

  useCreateIntent("operator", () => {
    if (effectiveProvision && assignableRoles.state === "available" && assignableRoles.provisionable.length > 0) {
      setInviting(true);
    }
  });

  const changeAuthority = (next: Authority) => {
    setAuthority(next);
    if (next !== "ok") {
      setInviting(false);
      setActionState(null);
    }
  };

  const fetcher = useMemo(() => {
    const fetchPage = cursorFetcher("identity/api/admin/staff", adaptOperator);
    return async (...args: Parameters<typeof fetchPage>) => {
      try {
        return await fetchPage(...args);
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (message === "HTTP_403") changeAuthority("denied");
        if (message === "HTTP_401") changeAuthority("signed_out");
        throw error;
      }
    };
  }, []);

  const mutationForAction = (row: OperatorRow, action: OperatorAction, reason: string, token?: string) => {
    if (action === "suspend") return deactivateOperator(row.id, reason, token);
    if (action === "reactivate") return reactivateOperator(row.id, reason, token);
    return resetOperatorPassword(row.id, reason, token);
  };

  const confirmAction = async (reason: string) => {
    if (!actionState) return;
    const { row, action } = actionState;
    const labels: Record<OperatorAction, string> = {
      suspend: `Suspend operator ${row.email}`,
      reactivate: `Reactivate operator ${row.email}`,
      reset: `Reset credential for ${row.email}`,
    };
    lastMutation.current = null;
    lastMutationDelivery.current = null;
    setActionState((state) => state ? { ...state, busy: true, error: null, notice: null } : state);
    const outcome = await run("role.change", labels[action], async (token) => {
      const result = await mutationForAction(row, action, reason, token);
      if (action === "reset" && result.status === "success") {
        lastMutation.current = { status: "success", data: null };
        lastMutationDelivery.current = adaptCredentialDelivery(result.data);
      } else {
        lastMutation.current = result;
      }
      return result;
    });
    const raw = lastMutation.current as Result<unknown> | null;
    const deliveryResult = lastMutationDelivery.current as CredentialDelivery | null;
    lastMutation.current = null;
    lastMutationDelivery.current = null;
    if (outcome.status === "step_up_cancelled") {
      setActionState((state) => state ? { ...state, busy: false, notice: "Step-up cancelled; nothing was changed." } : state);
      return;
    }
    if (raw) {
      const classification = classifyMutation(raw);
      if (classification === "confirmed") {
        const delivery = action === "reset" ? deliveryResult ?? { state: "unknown" as const } : null;
        const message = action === "suspend"
          ? "Operator suspended (confirmed by identity service)."
          : action === "reactivate"
            ? "Operator reactivated (confirmed by identity service)."
            : `Temporary credential re-issued. ${credentialDeliveryLine(delivery ?? { state: "unknown" })}`;
        setAnnouncement(message);
        setActionResult(delivery ? { delivery } : null);
        setActionState(null);
        setReload((current) => current + 1);
        return;
      }
      if (classification === "denied") {
        changeAuthority("denied");
        return;
      }
      if (classification === "session_expired") {
        changeAuthority("signed_out");
        return;
      }
      setActionState((state) => state ? {
        ...state,
        busy: false,
        error: classification === "uncertain"
          ? "We couldn't confirm whether this change was applied."
          : raw.status === "error" ? raw.error : "The change was rejected.",
        notice: null,
      } : state);
      return;
    }
    setActionState((state) => state ? { ...state, busy: false, error: "The identity service did not return a result.", notice: null } : state);
  };

  const submitInvite = async (input: { email: string; name: string; role: string }): Promise<InviteSubmission> => {
    lastCreate.current = null;
    lastCreateResponse.current = null;
    const outcome = await run("role.change", `Create operator account for ${input.email} as ${input.role}`, async (token) => {
      const result = await inviteOperator(input, token);
      if (result.status === "success") {
        lastCreate.current = { status: "success", data: null };
        lastCreateResponse.current = adaptCreateStaffResponse(result.data);
      } else {
        lastCreate.current = result;
      }
      return result;
    });
    const raw = lastCreate.current as Result<unknown> | null;
    const response = lastCreateResponse.current as CreateStaffResponse | null;
    lastCreate.current = null;
    lastCreateResponse.current = null;
    if (outcome.status === "step_up_cancelled") return { state: "step_up_cancelled" };
    if (!raw) return { state: "uncertain" };
    const classification = classifyMutation(raw);
    if (classification === "confirmed" && raw.status === "success" && response) {
      setReload((current) => current + 1);
      return { state: "confirmed", response };
    }
    if (classification === "denied") {
      changeAuthority("denied");
      return { state: "authority_lost" };
    }
    if (classification === "session_expired") {
      changeAuthority("signed_out");
      return { state: "authority_lost" };
    }
    if (classification === "uncertain") return { state: "uncertain" };
    return { state: "rejected", message: raw.status === "error" ? raw.error : "The account request was rejected." };
  };

  const columns: GridColumn<OperatorRow>[] = [
    {
      key: "name",
      label: "Name",
      sortable: true,
      cardRole: "title",
      cell: (row) => (
        <div>
          <span className="font-bold text-ink">{row.name}</span>
          {row.id === selfId ? (
            <p className="text-[11px] text-slate-500">You can&apos;t change your own access here.</p>
          ) : !row.manageable ? (
            <p className="text-[11px] text-slate-500">Privileged seat — managed outside staff provisioning.</p>
          ) : null}
        </div>
      ),
    },
    { key: "email", label: "Email", sortable: true, cell: (row) => <code className="text-[12px]">{row.email}</code> },
    { key: "role", label: "Role", sortable: true, cardRole: "badge", cell: (row) => <Badge tone="info">{roleLabel(row.role)}</Badge> },
    {
      key: "status",
      label: "Status",
      sortable: true,
      cardRole: "badge",
      cell: (row) => (
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={row.status === "active" ? "ok" : "danger"}>{row.status === "active" ? "Active" : "Suspended"}</Badge>
          {row.credentialPending ? <Badge tone="warn">Temporary credential not yet changed</Badge> : null}
        </div>
      ),
    },
    { key: "lastActive", label: "Last active", sortable: true, cell: (row) => <span className="text-slate-400">{row.lastActive}</span> },
  ];

  const rowActions = (row: OperatorRow): GridRowAction<OperatorRow>[] => {
    if (!effectiveProvision || !row.manageable || row.id === selfId) return [];
    return [
      ...(row.status === "active"
        ? [{ label: "Suspend", danger: true, onSelect: () => {
            setActionResult(null);
            setActionState({ row, action: "suspend", busy: false, notice: null, error: null });
          } }]
        : [{ label: "Reactivate", onSelect: () => {
            setActionResult(null);
            setActionState({ row, action: "reactivate", busy: false, notice: null, error: null });
          } }]),
      { label: "Reset credential", onSelect: () => {
        setActionResult(null);
        setActionState({ row, action: "reset", busy: false, notice: null, error: null });
      } },
    ];
  };

  const unavailableReasonId = "assignable-roles-unavailable";
  const canCreate = effectiveProvision
    && assignableRoles.state === "available"
    && assignableRoles.provisionable.length > 0;
  const unavailableReason = assignableRoles.state === "unavailable"
    ? assignableRoles.reason === "denied"
      ? "The identity service refused the assignable-role list for your account."
      : "Onboarding is paused: the identity service's assignable-role list could not be loaded."
    : "No roles are provisionable for your account.";

  return (
    <div className="flex flex-col gap-6">
      {authority === "denied" ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-700">
          The identity service refused directory access for your account.
        </p>
      ) : authority === "signed_out" ? (
        <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-800">
          Your session ended. <Link href="/login" className="underline">Sign in again.</Link>
        </p>
      ) : null}
      <p className="rounded-xl border border-plane-200 bg-plane-50 px-4 py-3 text-[13px] text-slate-600">
        Lists every platform operator account the identity service returns. Server search, filters and paging aren&apos;t supported yet.
      </p>

      <AdminDataGrid
        heading="Operators"
        columns={columns}
        fetcher={fetcher}
        rowName={(row) => row.name}
        rowActions={rowActions}
        canManage={effectiveProvision}
        reloadKey={reload}
        emptyTitle="No operators yet"
        emptyBody="Operators appear here once they are created in the identity service."
      />

      {effectiveProvision ? (
        <div>
          {!canCreate ? (
            <>
              <span aria-describedby={unavailableReasonId}><Badge tone="warn">Operator creation unavailable</Badge></span>
              <p id={unavailableReasonId} className="mt-2 text-[12px] text-slate-500">
                {unavailableReason}
              </p>
            </>
          ) : <Button onClick={() => setInviting(true)}>Create operator account</Button>}
        </div>
      ) : null}

      <Card className="!p-0">
        <div className="px-5 pb-3 pt-[15px]">
          <h2 className="font-heading text-[15.5px] font-semibold text-ink">Roles × capabilities</h2>
          <p className="text-[12px] text-slate-400">Mirrors the server permission policy. Reference only — every request is authorized server-side.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-y border-plane-100 bg-plane-50 text-[10.5px] uppercase tracking-[0.06em] text-slate-400">
                <th className="px-5 py-[11px] text-left font-extrabold">Capability</th>
                {roleCols.map((role) => <th key={role.key} className="px-3 py-[11px] text-center font-extrabold">{role.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => (
                <tr key={row.label} className="border-t border-plane-100">
                  <td className="px-5 py-3 font-bold text-ink">{row.label}</td>
                  {row.cells.map((level, index) => (
                    <td key={roleCols[index].key} className="px-3 py-3 text-center">
                      {level === "none" ? <span className="text-slate-300">—</span> : <Badge tone={ACCESS_TONE[level]}>{level}</Badge>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="font-heading text-[15.5px] font-semibold text-ink">Not available yet</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-slate-600">
          <li>Change role</li>
          <li>Revoke operator sessions</li>
          <li>Invitation revoke/expiry (platform staff still use emailed temporary credentials)</li>
        </ul>
        <p className="mt-2 text-[12px] text-slate-500">The identity service has no endpoint for these yet.</p>
      </Card>

      <p aria-live="polite" className="sr-only">{announcement}</p>
      {actionResult ? (
        <div
          role={actionResult.delivery.state === "failed" ? "alert" : "status"}
          className={actionResult.delivery.state === "failed"
            ? "rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-800"
            : "rounded-xl border border-plane-200 bg-plane-50 px-4 py-3 text-[13px] text-slate-700"}
        >
          <p className="font-semibold">Temporary credential re-issued.</p>
          <p className="mt-1">{credentialDeliveryLine(actionResult.delivery)}</p>
        </div>
      ) : null}
      {actionState && authority === "ok" ? (
        <ReasonDialog
          key={`${actionState.row.id}:${actionState.action}`}
          action={actionState.action}
          row={actionState.row}
          busy={actionState.busy}
          notice={actionState.notice}
          error={actionState.error}
          onCancel={() => setActionState(null)}
          onConfirm={confirmAction}
        />
      ) : null}
      {inviting && effectiveProvision ? (
        <InviteDialog
          assignableRoles={assignableRoles}
          selfId={selfId}
          initialRecord={restoreInvite}
          onClose={() => {
            setInviting(false);
          }}
          onAuthorityChange={changeAuthority}
          onUncertainRecord={setRestoreInvite}
          onRetryDelivery={(response) => {
            setActionResult(null);
            setActionState({
              row: {
                id: response.accountId,
                name: response.name,
                email: response.email,
                role: response.role,
                status: "active",
                credentialPending: true,
                manageable: true,
                lastActive: "—",
              },
              action: "reset",
              busy: false,
              notice: null,
              error: null,
            });
            setInviting(false);
          }}
          onSubmit={submitInvite}
        />
      ) : null}
      {node}
    </div>
  );
}
