"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Mail, UserPlus, Trash2, Clock, Check, Copy, RefreshCw, ShieldCheck } from "lucide-react";
import * as api from "@/lib/api";
import type { SchoolInviteState, SchoolPendingInvite } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { SavedViewsMenu } from "@/components/admin/SavedViewsMenu";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { AdminStatStrip } from "@/components/admin/ui/AdminStatStrip";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";
import { ADMIN_INPUT, ADMIN_PANEL, ADMIN_PANEL_TITLE, ADMIN_SECONDARY_BUTTON } from "@/components/admin/ui/admin-console-classes";

const fmtDate = (s: string | null) => {
  if (!s) return "—";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

const fmtExpiresIn = (iso: string): { label: string; tone: "ok" | "warn" | "expired" } => {
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms)) return { label: "—", tone: "warn" };
  if (ms <= 0) return { label: "expired", tone: "expired" };
  const hours = Math.round(ms / 3_600_000);
  if (hours < 24) return { label: `${hours}h left`, tone: hours <= 6 ? "warn" : "ok" };
  const days = Math.round(hours / 24);
  return { label: `${days}d left`, tone: "ok" };
};

/** Delivery-truth chip per invitation state (admin-estate finding 7): the
 *  row says which of the SEPARATED states is actually true — a saved row is
 *  never presented as a sent email. */
const INVITE_STATE_STYLES: Record<SchoolInviteState, string> = {
  persisted: "bg-slate-100 text-muted-strong",
  email_queued: "bg-amber-50 text-amber-700",
  email_delivered: "bg-emerald-50 text-emerald-700",
  email_failed: "bg-red-50 text-error",
  accepted: "bg-emerald-50 text-emerald-700",
  expired: "bg-slate-100 text-muted-strong",
  revoked: "bg-slate-100 text-muted-strong",
};

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * School staff (teachers) management. Reads + mutates the real identity-svc
 * /api/school/teachers endpoints — list active teachers and pending invites,
 * invite a new teacher (single-use, token-hashed invite; recipient sets their
 * own password on accept), and revoke a pending invite. The school id is
 * pinned from the SCHOOL_ADMIN's JWT (`schoolId` arg is for platform admins
 * inspecting a specific school). Every mutation is audited server-side; the
 * Phase-1 IDOR fix keeps non-platform admins pinned to their own school.
 *
 * Principal-only by design — `requireSchoolAdmin` admits SCHOOL_ADMIN,
 * DISTRICT_ADMIN, and PLATFORM_ADMIN but NOT SPED_LEAD. The UX-layer nav also
 * hides this from SPED leads (section 5 / ROLE_PERMS in the admin-review plan).
 */
export function SchoolStaff({
  schoolId,
  initialQuery = null,
}: {
  schoolId: string | null;
  /** `?q=` from the URL — the jump palette's staff hits open this
   *  directory PRE-FILTERED to the person they named (no staff detail
   *  route exists). A promise the component must keep, not decoration. */
  initialQuery?: string | null;
}) {
  const t = useTranslations("admin.school.pages");
  const tj = useTranslations("admin.schoolLearners");
  const tc = useTranslations("common");
  const ts = useTranslations("admin.schoolConsole");
  const { toast } = useToast();

  // Server-driven staff directory (Prompt 5 directory hardening): search is
  // DEBOUNCED and executed in SQL, pages ride opaque cursors, and a
  // monotonic sequence drops stale responses — a slow page 1 can never
  // overwrite the page 2 the administrator has already moved to. At
  // 5,000-staff scale the browser holds one page, never the roster.
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [revokeId, setRevokeId] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState(initialQuery ?? "");
  const [debouncedQ, setDebouncedQ] = React.useState(query.trim());
  React.useEffect(() => {
    const handle = setTimeout(() => setDebouncedQ(query.trim()), 300);
    return () => clearTimeout(handle);
  }, [query]);
  const [cursor, setCursor] = React.useState<string | null>(null);
  React.useEffect(() => setCursor(null), [debouncedQ, schoolId]);
  const [page, setPage] = React.useState<api.SchoolStaffPageWire | null>(null);
  const [invites, setInvites] = React.useState<SchoolPendingInvite[]>([]);
  const [status, setStatus] = React.useState<"loading" | "ready" | "error">("loading");
  const seq = React.useRef(0);
  const live = React.useRef<HTMLDivElement>(null);

  const load = React.useCallback(() => {
    const mine = ++seq.current;
    setStatus((s) => (s === "ready" ? s : "loading"));
    api
      .fetchSchoolStaffPage(schoolId, { q: debouncedQ || undefined, cursor, limit: 50 })
      .then((read) => {
        if (mine !== seq.current) return; // a newer request superseded this one
        if (read.status !== "success" || !read.data) {
          setStatus("error");
          return;
        }
        setPage(read.data);
        if (read.data.pendingInvites) setInvites(read.data.pendingInvites);
        setStatus("ready");
        if (live.current) {
          live.current.textContent = t("staffAnnounceCount", { count: read.data.total });
        }
      });
  }, [schoolId, debouncedQ, cursor, t]);
  React.useEffect(() => {
    load();
  }, [load]);
  // Mutations refresh from the FIRST page (that's where invites ride).
  const refresh = React.useCallback(() => {
    if (cursor !== null) setCursor(null);
    else load();
  }, [cursor, load]);

  type StaffRow = api.SchoolStaffPageWire["rows"][number];
  const gridState: AdminGridState<StaffRow> =
    status === "error"
      ? { status: "error" }
      : !page
        ? { status: "loading" }
        : { status: "ready", rows: page.rows, total: page.total, asOf: page.asOf };
  const columns: AdminGridColumn<StaffRow>[] = [
    { key: "name", label: t("name"), cell: (u) => u.name ?? ts("notRecorded"), cardRole: "title" },
    { key: "email", label: t("email"), cell: (u) => u.email ?? ts("notRecorded") },
    {
      key: "status",
      label: t("statusCol"),
      cardRole: "badge",
      cell: (u) =>
        u.deactivatedAt ? (
          <span className="inline-flex items-center gap-1 rounded-sm bg-slate-100 px-2 py-0.5 text-xs font-bold text-ink">
            <Clock className="size-3" aria-hidden /> {t("deactivated")}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">
            <Check className="size-3" aria-hidden /> {t("active")}
          </span>
        ),
    },
    { key: "lastSeen", label: t("lastSeen"), cell: (u) => (u.lastLoginAt ? fmtDate(u.lastLoginAt) : ts("staff.neverSignedIn")) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <AdminPageHeader
        title={t("staffTitle")}
        lede={t("staffSub")}
        className="mb-0"
        actions={
          <Button variant="primary" shape="rounded" onClick={() => setInviteOpen(true)}>
            <UserPlus className="size-4" aria-hidden /> {t("inviteTeacher")}
          </Button>
        }
      />

      <div ref={live} aria-live="polite" className="sr-only" />

      <AdminStatStrip
        sourceId="school-staff"
        label={ts("staff.summaryLabel")}
        items={[
          { id: "teachers", label: ts("staff.kpiTotal"), value: page && !debouncedQ ? String(page.total) : null, foot: debouncedQ ? ts("staff.filteredFoot") : ts("staff.kpiTotalFoot") },
          {
            id: "invites",
            label: t("pendingInvites"),
            value: page && page.pendingInvites ? String(invites.length) : null,
            foot: page && !page.pendingInvites ? ts(page.offset === 0 ? "staff.invitesUnavailable" : "staff.invitesOnFirstPage") : undefined,
          },
        ]}
      />

      <div className="grid gap-4 min-[1200px]:grid-cols-[2fr_1fr]">
          <AdminDataGrid
            heading={ts("staff.kpiTotal")}
            columns={columns}
            state={gridState}
            sourceId="school-staff"
            onRetry={load}
            rowName={(u) => u.name ?? u.email ?? u.id}
            emptyTitle={debouncedQ ? tj("noResultsTitle") : t("activeTeachers")}
            emptyBody={debouncedQ ? undefined : t("noTeachersYet")}
            toolbar={
              <>
                <SavedViewsMenu
                  schoolId={schoolId}
                  surface="school-staff"
                  currentQuery={debouncedQ ? { q: debouncedQ } : {}}
                  onApply={(stored) => setQuery(stored.q ?? "")}
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label={tj("searchLabel")}
                  placeholder={tj("searchPlaceholder")}
                  className={`${ADMIN_INPUT} w-[200px]`}
                />
              </>
            }
            footer={
              page && (page.prevCursor || page.nextCursor) ? (
                <nav aria-label={t("staffPagerLabel")} className="flex flex-wrap items-center justify-end gap-2">
                  <span className="me-auto text-xs font-bold text-ink-2">
                    {t("staffRange", {
                      from: page.rows.length === 0 ? 0 : page.offset + 1,
                      to: page.offset + page.rows.length,
                      total: page.total,
                    })}
                  </span>
                  <button
                    type="button"
                    disabled={!page.prevCursor || status === "loading"}
                    onClick={() => setCursor(page.prevCursor)}
                    className={ADMIN_SECONDARY_BUTTON}
                  >
                    {tj("previous")}
                  </button>
                  <button
                    type="button"
                    disabled={!page.nextCursor || status === "loading"}
                    onClick={() => setCursor(page.nextCursor)}
                    className={ADMIN_SECONDARY_BUTTON}
                  >
                    {tj("next")}
                  </button>
                </nav>
              ) : null
            }
          />
          {debouncedQ && page && page.rows.length === 0 ? (
            <button type="button" onClick={() => setQuery("")} className={`${ADMIN_SECONDARY_BUTTON} self-start`}>
              {tj("clearFilters")}
            </button>
          ) : null}

          <aside aria-labelledby="school-staff-invites" className={ADMIN_PANEL}>
            <h2 id="school-staff-invites" className={`${ADMIN_PANEL_TITLE} mb-3`}>
              {t("pendingInvites")}
            </h2>
            {!page ? (
              <p className="py-6 text-center text-sm text-ink-2">{status === "error" ? ts("staff.invitesUnavailable") : tc("states.loading")}</p>
            ) : !page.pendingInvites ? (
              <p className="py-6 text-center text-sm text-ink-2">{ts(page.offset === 0 ? "staff.invitesUnavailable" : "staff.invitesOnFirstPage")}</p>
            ) : invites.length === 0 ? (
              <p className="py-6 text-center text-sm text-ink-2">{t("noPending")}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {invites.map((inv) => (
                  <PendingInviteRow
                    key={inv.id}
                    invite={inv}
                    schoolId={schoolId}
                    onRevoke={() => setRevokeId(inv.id)}
                    onChanged={refresh}
                  />
                ))}
              </ul>
            )}
          </aside>
      </div>

      <InviteTeacherModal
        open={inviteOpen}
        onClose={(created) => {
          setInviteOpen(false);
          if (created) refresh();
        }}
        schoolId={schoolId}
        onError={(message) => toast(message, { tone: "error" })}
      />
      <RevokeInviteDialog
        inviteId={revokeId}
        schoolId={schoolId}
        onClose={() => setRevokeId(null)}
        onRevoked={() => {
          toast(t("inviteRevoked"), { tone: "success" });
          setRevokeId(null);
          refresh();
        }}
        onError={(message) => toast(message, { tone: "error" })}
      />
    </div>
  );
}

/** One pending invite: identity, expiry, the DELIVERY-TRUTH chip, and the
 *  recovery affordances (resend / copy-link / revoke). */
function PendingInviteRow({
  invite,
  schoolId,
  onRevoke,
  onChanged,
}: {
  invite: SchoolPendingInvite;
  schoolId: string | null;
  onRevoke: () => void;
  onChanged: () => void;
}) {
  const t = useTranslations("admin.school.pages");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState<"resend" | "link" | null>(null);
  const expiry = fmtExpiresIn(invite.expiresAt);

  const resend = async () => {
    setBusy("resend");
    const result = await api.resendSchoolTeacherInvite(invite.id, schoolId);
    setBusy(null);
    if (result.status !== "success" || !result.data) {
      toast(errorText(result.error, t("resendFailed")), { tone: "error" });
      return;
    }
    // Truthful phrasing: the email is QUEUED — the chip tracks delivery.
    toast(t("inviteRequeued", { email: invite.email }), { tone: "success" });
    onChanged();
  };

  const copyLink = async () => {
    setBusy("link");
    const result = await api.createSchoolTeacherInviteLink(invite.id, schoolId);
    setBusy(null);
    if (result.status !== "success" || !result.data) {
      toast(errorText(result.error, t("copyLinkFailed")), { tone: "error" });
      return;
    }
    const copied = await copyToClipboard(result.data.inviteUrl);
    toast(copied ? t("linkCopied") : t("linkCopyManually"), { tone: copied ? "success" : "error" });
    onChanged();
  };

  return (
    <li className="rounded-lg border border-default bg-surface px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-extrabold text-ink">
            {invite.name ?? invite.email}
          </div>
          <div className="truncate text-xs text-muted-strong">{invite.email}</div>
        </div>
        <button
          type="button"
          onClick={onRevoke}
          aria-label={t("revoke")}
          className="rounded-md p-1 text-muted-strong hover:bg-red-50 hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <span
          className={
            "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-extrabold " +
            INVITE_STATE_STYLES[invite.state]
          }
        >
          <Mail className="size-3" aria-hidden /> {t(`inviteState.${invite.state}`)}
        </span>
        <span
          className={
            "inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-extrabold " +
            (expiry.tone === "ok"
              ? "bg-amber-50 text-amber-700"
              : expiry.tone === "warn"
                ? "bg-red-50 text-error"
                : "bg-slate-100 text-muted-strong")
          }
        >
          <Clock className="size-3" aria-hidden /> {expiry.label}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={resend}
          disabled={busy !== null}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-sm border border-default px-2.5 text-xs font-extrabold text-primary hover:bg-card disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          <RefreshCw className={"size-3" + (busy === "resend" ? " animate-spin" : "")} aria-hidden />
          {t("resendInvite")}
        </button>
        <button
          type="button"
          onClick={copyLink}
          disabled={busy !== null}
          title={t("copyLinkRotates")}
          className="inline-flex min-h-[32px] items-center gap-1 rounded-sm border border-default px-2.5 text-xs font-extrabold text-primary hover:bg-card disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
        >
          <Copy className="size-3" aria-hidden />
          {t("copyInviteLink")}
        </button>
      </div>
    </li>
  );
}

function InviteTeacherModal({
  open,
  onClose,
  schoolId,
  onError,
}: {
  open: boolean;
  /** `created` says whether an invitation was committed this session. */
  onClose: (created: boolean) => void;
  schoolId: string | null;
  onError: (message: string) => void;
}) {
  const t = useTranslations("admin.school.pages");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [email, setEmail] = React.useState("");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  // The operation outcome — once set, the modal shows the RECEIPT view
  // instead of a bare "sent!" toast (no success message without real
  // persistence + audit + delivery status; admin-estate Prompt 4).
  const [outcome, setOutcome] = React.useState<api.SchoolTeacherInvite | null>(null);
  // One idempotency key per modal session: a double-click or a retried
  // network call replays the same committed operation instead of inviting
  // twice.
  const [idempotencyKey, setIdempotencyKey] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setEmail("");
      setName("");
      setBusy(false);
      setOutcome(null);
      setIdempotencyKey(crypto.randomUUID());
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !name.trim()) return;
    setBusy(true);
    try {
      const result = await api.inviteSchoolTeacher({
        email: email.trim(),
        name: name.trim(),
        schoolId,
        idempotencyKey,
      });
      if (result.status !== "success" || !result.data) {
        onError(errorText(result.error, t("inviteFailed")));
        return;
      }
      setOutcome(result.data);
    } catch {
      // Transport/network failure before a Result came back — keep the modal
      // open with a visible error rather than silently swallowing it.
      onError(t("inviteFailed"));
    } finally {
      setBusy(false);
    }
  };

  const copyFreshLink = async () => {
    if (!outcome?.inviteUrl) return;
    const copied = await copyToClipboard(outcome.inviteUrl);
    toast(copied ? t("linkCopied") : t("linkCopyManually"), { tone: copied ? "success" : "error" });
  };

  if (outcome) {
    const op = outcome.operation;
    return (
      <Modal
        open={open}
        onClose={() => onClose(true)}
        title={t("inviteRecordedTitle")}
        description={t("inviteRecordedDesc", { email: outcome.invite.email })}
        footer={
          <>
            {outcome.inviteUrl ? (
              <Button variant="primary" shape="rounded" fullWidth onClick={copyFreshLink}>
                <Copy className="size-4" aria-hidden /> {t("copyInviteLink")}
              </Button>
            ) : null}
            <Button variant="ghost" shape="rounded" fullWidth onClick={() => onClose(true)}>
              {t("doneAction")}
            </Button>
          </>
        }
      >
        {/* The truthful lifecycle: persistence, audit, delivery — three
            separate facts, each shown as what it actually is. */}
        <ul className="flex flex-col gap-2" data-testid="invite-operation-status">
          <li className="flex items-center gap-2 text-sm font-bold text-ink">
            <Check className="size-4 text-emerald-600" aria-hidden />
            {t("inviteStatusPersisted")}
          </li>
          <li className="flex items-center gap-2 text-sm font-bold text-ink">
            <ShieldCheck className="size-4 text-emerald-600" aria-hidden />
            {op?.auditStatus === "confirmed" ? t("inviteStatusAudit") : t("inviteStatusAuditPending")}
          </li>
          <li className="flex items-center gap-2 text-sm font-bold text-ink">
            <Mail className="size-4 text-amber-600" aria-hidden />
            {t("inviteStatusEmailQueued")}
          </li>
        </ul>
        <p className="mt-3 text-xs text-muted-faint">{t("inviteStatusEmailNote")}</p>
        {op?.receiptPath ? (
          <p className="mt-2 text-xs">
            <Link
              href={op.receiptPath}
              className="font-extrabold text-primary underline-offset-2 hover:underline"
            >
              {t("viewReceipt")}
            </Link>
          </p>
        ) : null}
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={() => onClose(false)}
      title={t("inviteTeacher")}
      description={t("inviteTeacherDesc")}
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={submit} disabled={busy || !email.trim() || !name.trim()}>
            <Mail className="size-4" aria-hidden /> {busy ? t("sending") : t("sendInvite")}
          </Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={() => onClose(false)}>{t("cancel")}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div>
          <Label htmlFor="invite-name">{t("name")}</Label>
          <Input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <Label htmlFor="invite-email">{t("email")}</Label>
          <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
      </form>
    </Modal>
  );
}

function RevokeInviteDialog({
  inviteId,
  schoolId,
  onClose,
  onRevoked,
  onError,
}: {
  inviteId: string | null;
  schoolId: string | null;
  onClose: () => void;
  onRevoked: () => void;
  onError: (message: string) => void;
}) {
  const t = useTranslations("admin.school.pages");
  const errorText = useErrorText();
  const [busy, setBusy] = React.useState(false);

  const confirm = async () => {
    if (!inviteId) return;
    setBusy(true);
    const result = await api.revokeSchoolTeacherInvite(inviteId, schoolId);
    setBusy(false);
    if (result.status !== "success") {
      onError(errorText(result.error, t("revokeFailed")));
      return;
    }
    onRevoked();
  };

  return (
    <Modal
      open={!!inviteId}
      onClose={onClose}
      title={t("revokeTitle")}
      description={t("revokeBody")}
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={confirm} disabled={busy}>
            {busy ? t("revoking") : t("revoke")}
          </Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>{t("cancel")}</Button>
        </>
      }
    >
      <div />
    </Modal>
  );
}
