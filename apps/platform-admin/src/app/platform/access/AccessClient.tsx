"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { DEFAULT_PAGE_SIZE, type SavedView } from "@aivo/admin-contracts/grid";
import { Badge, Button, Card } from "@/components/primitives";
import { AdminDataGrid, type GridColumn, type GridRowAction } from "@/components/ui/AdminDataGrid";
import { useStepUp, type Operator } from "@/components/auth/useStepUp";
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
import {
  DirectoryError,
  INVITATION_CONTRACT,
  LIFECYCLE_CONTRACT,
  classifyLifecycleResult,
  clearPendingOperation,
  expectationFor,
  grantUsable,
  loadPendingOperation,
  newIdempotencyKey,
  operatorDirectoryFetcher,
  readOperationReceipt,
  savePendingOperation,
  sendPendingOperation,
  type AccessRow,
  type ActionGrant,
  type DenialCode,
  type DirectoryMode,
  type LifecycleAction,
  type OperationReceipt,
  type PendingOperation,
} from "@/lib/platform-api/operator-lifecycle";
import { useCreateIntent } from "@/lib/use-create-intent";
import {
  InvitationBadge,
  InvitationDialog,
  LifecycleDialog,
  PendingOperationPanel,
  ReceiptPanel,
  type DialogMessage,
  type PendingStatus,
} from "./OperatorLifecyclePanels";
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

type DirectoryIssue = "QUERY_UNSUPPORTED" | "MALFORMED" | "ACTOR_MISMATCH" | null;

type LifecycleDialogState =
  | {
      kind: "lifecycle";
      row: AccessRow;
      action: LifecycleAction;
      grant: ActionGrant;
      busy: boolean;
      message: DialogMessage;
      /** Set after a refused/expired step-up: "Verify again" re-sends THIS exact request. */
      retryOp: PendingOperation | null;
    }
  | {
      kind: "invite";
      grant: ActionGrant;
      busy: boolean;
      message: DialogMessage;
      retryOp: PendingOperation | null;
    };

const ACTION_ORDER: readonly LifecycleAction[] = [
  "role_change",
  "suspend",
  "reactivate",
  "reset_credential",
  "revoke_sessions",
  "invite_resend",
  "invite_revoke",
];
const DANGER_ACTIONS: ReadonlySet<LifecycleAction> = new Set(["suspend", "revoke_sessions", "invite_revoke"]);

function sessionStore(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function AccessClient({
  canManage,
  canProvision,
  selfId,
  actorScope,
  assignableRoles,
  operator,
  matrix,
  roleCols,
}: {
  canManage: boolean;
  canProvision: boolean;
  selfId: string;
  /** Operator + role + permission fingerprint; scopes every pending record. */
  actorScope?: string;
  assignableRoles: AssignableRoles;
  operator: Operator;
  matrix: MatrixRow[];
  roleCols: { key: string; label: string; color: string }[];
}) {
  const t = useTranslations("operatorLifecycle");
  const lifecycleActionLabel = (lifecycleAction: LifecycleAction) => t(`actions.${lifecycleAction}`);
  const scope = actorScope ?? selfId;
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
  const [mode, setMode] = useState<DirectoryMode | null>(null);
  const [directoryIssue, setDirectoryIssue] = useState<DirectoryIssue>(null);
  const [dialog, setDialog] = useState<LifecycleDialogState | null>(null);
  const [pending, setPending] = useState<PendingOperation | null>(null);
  const [pendingStatus, setPendingStatus] = useState<PendingStatus>(null);
  const [pendingBusy, setPendingBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ receipt: OperationReceipt; label: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const lastMutation = useRef<Result<unknown> | null>(null);
  const lastMutationDelivery = useRef<CredentialDelivery | null>(null);
  const lastCreate = useRef<Result<unknown> | null>(null);
  const lastCreateResponse = useRef<CreateStaffResponse | null>(null);
  // The actor a response belongs to; late responses for an older actor (or after unmount) are dropped.
  const actorKey = `${selfId}|${scope}`;
  const currentActor = useRef(actorKey);
  const { run, node } = useStepUp(operator);
  const effectiveProvision = canManage && canProvision && authority === "ok";

  useEffect(() => {
    currentActor.current = actorKey;
    setAuthority("ok");
    setActionState(null);
    setActionResult(null);
    setInviting(false);
    setAnnouncement("");
    setDialog(null);
    setReceipt(null);
    setNotice(null);
    setMode(null);
    setDirectoryIssue(null);
    setPendingStatus(null);
    const store = sessionStore();
    setPending(store ? loadPendingOperation(store, scope) : null);
    return () => {
      currentActor.current = "";
    };
  }, [actorKey, scope]);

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

  const provisionableRoles = useMemo(
    () => (assignableRoles.state === "available" ? assignableRoles.provisionable.map((role) => role.role as string) : []),
    [assignableRoles],
  );
  const v1 = mode?.kind === "v1" ? mode : null;
  const createGrant = v1 && grantUsable(v1.createGrant) ? v1.createGrant : null;
  const inviteRoleOptions = createGrant ? createGrant.roles.filter((role) => provisionableRoles.includes(role)) : [];

  useCreateIntent("operator", () => {
    if (!effectiveProvision || pending) return;
    if (mode?.kind === "legacy" && assignableRoles.state === "available" && assignableRoles.provisionable.length > 0) {
      setInviting(true);
    } else if (createGrant && inviteRoleOptions.length > 0) {
      setDialog({ kind: "invite", grant: createGrant, busy: false, message: null, retryOp: null });
    }
  });

  const changeAuthority = (next: Authority) => {
    setAuthority(next);
    if (next !== "ok") {
      setInviting(false);
      setActionState(null);
      setDialog(null);
    }
  };

  const fetcher = useMemo(() => {
    const isCurrent = () => currentActor.current === actorKey;
    const fetchPage = operatorDirectoryFetcher({
      actorId: selfId,
      isCurrent,
      onMode: (next) => {
        setMode(next);
        setDirectoryIssue(null);
      },
    });
    return async (...args: Parameters<typeof fetchPage>) => {
      try {
        return await fetchPage(...args);
      } catch (error) {
        if (isCurrent() && error instanceof DirectoryError) {
          if (error.code === "HTTP_403") changeAuthority("denied");
          else if (error.code === "HTTP_401") changeAuthority("signed_out");
          else if (error.code !== "UNAVAILABLE") setDirectoryIssue(error.code);
        }
        throw error;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt per actor; changeAuthority only sets state
  }, [actorKey]);

  const roleText = useCallback((role: string) => roleLabel(role), []);
  const describeRole = useCallback(
    (role: string) => (assignableRoles.state === "available"
      ? assignableRoles.provisionable.find((candidate) => candidate.role === role)?.description ?? null
      : null),
    [assignableRoles],
  );

  const denialText = (code: DenialCode | "forbidden") => t(`denied.${code === "insufficient_permission" ? "forbidden" : code}`);

  const finishWithReceipt = (op: PendingOperation, found: OperationReceipt) => {
    const store = sessionStore();
    if (store) clearPendingOperation(store);
    setPending(null);
    setPendingStatus(null);
    setDialog(null);
    setReceipt({ receipt: found, label: op.label });
    setAnnouncement(op.label);
    setReload((current) => current + 1);
  };

  /**
   * Send a journaled request (first attempt or byte-identical retry). The
   * journal is written BEFORE the request so a crash mid-flight still leaves
   * the key to recover by.
   */
  const execute = async (op: PendingOperation) => {
    const myActor = currentActor.current;
    // Re-sending a journaled uncertain operation: a refused/cancelled step-up
    // proves nothing about the earlier attempt, so only a receipt may clear it.
    const retryingUncertain = pending?.idempotencyKey === op.idempotencyKey;
    const store = sessionStore();
    if (store) savePendingOperation(store, op);
    let raw: Result<unknown> | null = null;
    setDialog((state) => (state ? { ...state, busy: true, message: null } : state));
    setPendingBusy(true);
    const outcome = await run("role.change", op.label, async (token) => {
      const result = await sendPendingOperation(op, token);
      raw = result;
      return result;
    });
    if (currentActor.current !== myActor) return;
    setPendingBusy(false);
    const settleDefinitive = () => {
      if (store) clearPendingOperation(store);
      setPending(null);
      setPendingStatus(null);
    };
    const keepUncertain = (text: string) => {
      if (store) savePendingOperation(store, op);
      setDialog(null);
      setPending(op);
      setPendingStatus(null);
      setNotice(text);
    };
    if (outcome.status === "step_up_cancelled") {
      if (retryingUncertain) {
        keepUncertain(t("outcome.stepUpCancelledStillUncertain"));
        return;
      }
      settleDefinitive();
      setDialog((state) => (state ? { ...state, busy: false, message: { tone: "notice", text: t("outcome.stepUpCancelled") }, retryOp: null } : state));
      return;
    }
    const classified = raw ? classifyLifecycleResult(raw, expectationFor(op)) : { kind: "unknown" as const };
    if (retryingUncertain && classified.kind !== "receipt") {
      keepUncertain(t("pending.stillUnknown"));
      if (classified.kind === "session_expired") changeAuthority("signed_out");
      else if (classified.kind === "denied" && classified.code === "forbidden") changeAuthority("denied");
      return;
    }
    switch (classified.kind) {
      case "receipt":
        finishWithReceipt(op, classified.receipt);
        return;
      case "unknown":
        setDialog(null);
        setPending(op);
        setPendingStatus(null);
        return;
      case "step_up_expired":
        if (retryingUncertain) {
          keepUncertain(t("outcome.stepUpCancelledStillUncertain"));
          return;
        }
        settleDefinitive();
        setDialog((state) => (state ? { ...state, busy: false, message: { tone: "notice", text: t("outcome.stepUpExpired") }, retryOp: op } : state));
        if (!dialog) setNotice(t("outcome.stepUpExpired"));
        return;
      case "version_conflict":
        settleDefinitive();
        setDialog(null);
        setNotice(t("outcome.versionConflict"));
        setReload((current) => current + 1);
        return;
      case "session_expired":
        settleDefinitive();
        changeAuthority("signed_out");
        return;
      case "denied":
        settleDefinitive();
        if (classified.code === "forbidden") {
          changeAuthority("denied");
          return;
        }
        setDialog((state) => (state ? { ...state, busy: false, message: { tone: "error", text: denialText(classified.code) }, retryOp: null } : state));
        setReload((current) => current + 1);
        return;
      case "key_conflict":
        settleDefinitive();
        setDialog(null);
        setNotice(t("outcome.keyConflict", { key: op.idempotencyKey }));
        return;
      case "unavailable":
        settleDefinitive();
        setDialog((state) => (state ? { ...state, busy: false, message: { tone: "error", text: t("outcome.unavailable") }, retryOp: null } : state));
        if (!dialog) setNotice(t("outcome.unavailable"));
        return;
      case "rejected":
        settleDefinitive();
        setDialog((state) => (state ? { ...state, busy: false, message: { tone: "error", text: t("outcome.rejected", { message: classified.message }) }, retryOp: null } : state));
        if (!dialog) setNotice(t("outcome.rejected", { message: classified.message }));
        return;
    }
  };

  const checkPending = async () => {
    if (!pending) return;
    const myActor = currentActor.current;
    setPendingBusy(true);
    const lookup = await readOperationReceipt(expectationFor(pending));
    if (currentActor.current !== myActor) return;
    setPendingBusy(false);
    if (lookup.kind === "found") finishWithReceipt(pending, lookup.receipt);
    else if (lookup.kind === "not_found") setPendingStatus("not_found");
    else if (lookup.kind === "unavailable") setPendingStatus("receipt_unavailable");
    else if (lookup.kind === "denied") changeAuthority("denied");
    else if (lookup.kind === "session_expired") changeAuthority("signed_out");
    else setPendingStatus("still_unknown");
  };

  const confirmLifecycle = (input: { reason: string; role?: string }) => {
    if (!dialog || dialog.kind !== "lifecycle" || !dialog.row.lifecycle) return;
    const { row, action, grant } = dialog;
    if (!grantUsable(grant)) {
      setDialog(null);
      setNotice(t("outcome.grantExpired"));
      setReload((current) => current + 1);
      return;
    }
    const lifecycle = row.lifecycle!;
    const op: PendingOperation = {
      v: 1,
      actorScope: scope,
      actorId: selfId,
      idempotencyKey: newIdempotencyKey(),
      createdAt: new Date().toISOString(),
      label: t("label.lifecycle", { action: lifecycleActionLabel(action), email: row.email }),
      request: {
        kind: "lifecycle",
        targetId: row.id,
        body: {
          contractVersion: LIFECYCLE_CONTRACT,
          action,
          expectedVersion: lifecycle.version,
          reason: input.reason,
          ...(action === "role_change" && input.role ? { role: input.role } : {}),
        },
      },
    };
    void execute(op);
  };

  const confirmInvite = (input: { name: string; email: string; role: string }) => {
    if (!dialog || dialog.kind !== "invite") return;
    if (!grantUsable(dialog.grant)) {
      setDialog(null);
      setNotice(t("outcome.grantExpired"));
      setReload((current) => current + 1);
      return;
    }
    const op: PendingOperation = {
      v: 1,
      actorScope: scope,
      actorId: selfId,
      idempotencyKey: newIdempotencyKey(),
      createdAt: new Date().toISOString(),
      label: t("label.invite", { email: input.email, role: roleLabel(input.role) }),
      request: {
        kind: "invitation",
        body: { contractVersion: INVITATION_CONTRACT, email: input.email, name: input.name, role: input.role },
      },
    };
    void execute(op);
  };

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

  const roleChangeOptions = (row: AccessRow, grant: ActionGrant) =>
    grant.roles.filter((role) => role !== row.role && provisionableRoles.includes(role));

  const columns: GridColumn<AccessRow>[] = [
    {
      key: "name",
      label: "Name",
      sortable: v1 !== null,
      cardRole: "title",
      cell: (row) => {
        const firstDenial = row.lifecycle?.denials[0]?.denial ?? null;
        return (
          <div>
            <span className="font-bold text-ink">{row.name}</span>
            {row.id === selfId ? (
              <p className="text-[11px] text-slate-500">You can&apos;t change your own access here.</p>
            ) : row.lifecycle ? (
              firstDenial ? <p className="text-[11px] text-slate-500">{denialText(firstDenial)}</p>
                : row.lifecycle.privilegedSeat ? <p className="text-[11px] text-slate-500">{t("row.privilegedSeat")}</p> : null
            ) : !row.manageable ? (
              <p className="text-[11px] text-slate-500">Privileged seat — managed outside staff provisioning.</p>
            ) : null}
          </div>
        );
      },
    },
    { key: "email", label: "Email", sortable: v1 !== null, cell: (row) => <code className="break-all text-[12px]">{row.email}</code> },
    { key: "role", label: "Role", sortable: v1 !== null, cardRole: "badge", cell: (row) => <Badge tone="info">{roleLabel(row.role)}</Badge> },
    {
      key: "status",
      label: "Status",
      sortable: v1 !== null,
      cardRole: "badge",
      cell: (row) => (
        row.lifecycle ? (
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={row.lifecycle.accountState === "active" ? "ok" : row.lifecycle.accountState === "suspended" ? "danger" : "warn"}>
              {t(`states.${row.lifecycle.accountState}`)}
            </Badge>
            {row.lifecycle.invitation ? <InvitationBadge invitation={row.lifecycle.invitation} /> : null}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            <Badge tone={row.status === "active" ? "ok" : "danger"}>{row.status === "active" ? "Active" : "Suspended"}</Badge>
            {row.credentialPending ? <Badge tone="warn">Temporary credential not yet changed</Badge> : null}
          </div>
        )
      ),
    },
    { key: "lastActive", label: "Last active", sortable: v1 !== null, cell: (row) => <span className="text-slate-400">{row.lastActive}</span> },
  ];

  const rowActions = (row: AccessRow): GridRowAction<AccessRow>[] => {
    if (!effectiveProvision || row.id === selfId || pending) return [];
    if (row.lifecycle) {
      const lifecycle = row.lifecycle;
      return ACTION_ORDER.flatMap((action) => {
        const grant = lifecycle.grants.find((candidate) => candidate.action === action);
        if (!grantUsable(grant)) return [];
        if (action === "role_change" && (lifecycle.privilegedSeat || roleChangeOptions(row, grant).length === 0)) return [];
        return [{
          label: lifecycleActionLabel(action),
          danger: DANGER_ACTIONS.has(action),
          onSelect: () => {
            setReceipt(null);
            setNotice(null);
            setDialog({ kind: "lifecycle", row, action, grant, busy: false, message: null, retryOp: null });
          },
        }];
      });
    }
    if (mode?.kind !== "legacy" || !row.manageable) return [];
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

  const tabs = v1 ? [
    { key: "active", label: t("states.active") },
    { key: "suspended", label: t("states.suspended") },
    { key: "invited", label: t("states.invited") },
  ] : undefined;
  const savedViews: SavedView[] | undefined = v1?.filterRoles.length
    ? v1.filterRoles.map((role) => ({
        id: `role-${role}`,
        label: roleLabel(role),
        query: { pageSize: DEFAULT_PAGE_SIZE, sort: null, filters: [{ field: "role", op: "eq", value: role }], search: "", tab: "" },
      }))
    : undefined;

  const unavailableReasonId = "assignable-roles-unavailable";
  const canCreateLegacy = mode?.kind === "legacy"
    && effectiveProvision
    && assignableRoles.state === "available"
    && assignableRoles.provisionable.length > 0;
  const canCreateV1 = effectiveProvision && inviteRoleOptions.length > 0;
  const unavailableReason = assignableRoles.state === "unavailable"
    ? assignableRoles.reason === "denied"
      ? "The identity service refused the assignable-role list for your account."
      : "Onboarding is paused: the identity service's assignable-role list could not be loaded."
    : v1
      ? v1.createDenial ? denialText(v1.createDenial) : t("create.unavailable")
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
      {pending && authority === "ok" ? (
        <PendingOperationPanel
          label={pending.label}
          status={pendingStatus}
          busy={pendingBusy}
          onCheck={() => void checkPending()}
          onRetry={() => void execute(pending)}
        />
      ) : null}
      {directoryIssue === "QUERY_UNSUPPORTED" ? (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          <p>{t("directory.queryUnsupported")}</p>
          <Link href="/platform/access" className="mt-1 inline-block font-semibold underline">{t("directory.showAll")}</Link>
        </div>
      ) : directoryIssue ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-semibold text-red-700">
          {directoryIssue === "ACTOR_MISMATCH" ? t("directory.actorMismatch") : t("directory.malformed")}
        </p>
      ) : null}
      <p className="rounded-xl border border-plane-200 bg-plane-50 px-4 py-3 text-[13px] text-slate-600">
        {v1
          ? t("directory.v1Note")
          : <>Lists every platform operator account the identity service returns. Server search, filters and paging aren&apos;t supported yet.</>}
      </p>
      {notice ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-semibold text-amber-900">{notice}</p> : null}
      {receipt ? <ReceiptPanel receipt={receipt.receipt} label={receipt.label} onDismiss={() => setReceipt(null)} /> : null}

      <AdminDataGrid
        heading="Operators"
        columns={columns}
        fetcher={fetcher}
        rowName={(row) => row.name}
        rowActions={rowActions}
        canManage={effectiveProvision}
        reloadKey={reload}
        tabs={tabs}
        savedViews={savedViews}
        emptyTitle="No operators yet"
        emptyBody="Operators appear here once they are created in the identity service."
      />

      {effectiveProvision && mode ? (
        <div>
          {pending ? (
            <p className="text-[12px] text-slate-600">{t("pending.blocking")}</p>
          ) : canCreateLegacy ? (
            <Button onClick={() => setInviting(true)}>Create operator account</Button>
          ) : canCreateV1 && createGrant ? (
            <Button onClick={() => {
              setReceipt(null);
              setNotice(null);
              setDialog({ kind: "invite", grant: createGrant, busy: false, message: null, retryOp: null });
            }}
            >
              {t("create.open")}
            </Button>
          ) : (
            <>
              <span aria-describedby={unavailableReasonId}><Badge tone="warn">Operator creation unavailable</Badge></span>
              <p id={unavailableReasonId} className="mt-2 text-[12px] text-slate-500">
                {unavailableReason}
              </p>
            </>
          )}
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

      {!v1 ? (
        <Card>
          <h2 className="font-heading text-[15.5px] font-semibold text-ink">Actions unavailable</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[13px] text-slate-600">
            <li>Change role</li>
            <li>Revoke operator sessions</li>
            <li>Invitation revoke/expiry (platform staff still use emailed temporary credentials)</li>
          </ul>
          <p className="mt-2 text-[12px] text-slate-500">These actions require the versioned identity API, which this service does not provide.</p>
        </Card>
      ) : null}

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
      {dialog?.kind === "lifecycle" && authority === "ok" ? (
        <LifecycleDialog
          key={`${dialog.row.id}:${dialog.action}`}
          action={dialog.action}
          name={dialog.row.name}
          email={dialog.row.email}
          roleOptions={roleChangeOptions(dialog.row, dialog.grant)}
          roleLabel={roleText}
          busy={dialog.busy}
          message={dialog.message}
          canVerifyAgain={dialog.retryOp !== null}
          onVerifyAgain={() => { if (dialog.retryOp) void execute(dialog.retryOp); }}
          onCancel={() => setDialog(null)}
          onConfirm={confirmLifecycle}
        />
      ) : null}
      {dialog?.kind === "invite" && authority === "ok" ? (
        <InvitationDialog
          roleOptions={inviteRoleOptions}
          roleLabel={roleText}
          describeRole={describeRole}
          busy={dialog.busy}
          message={dialog.message}
          canVerifyAgain={dialog.retryOp !== null}
          onVerifyAgain={() => { if (dialog.retryOp) void execute(dialog.retryOp); }}
          onCancel={() => setDialog(null)}
          onConfirm={confirmInvite}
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
