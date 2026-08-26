"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Mail, UserPlus, Trash2, Clock, Check } from "lucide-react";
import * as api from "@/lib/api";
import type { SchoolStaffResponse } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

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
  const { toast } = useToast();

  const res = useResult<SchoolStaffResponse>(
    () =>
      schoolId
        ? api.listSchoolTeachers(schoolId)
        : api.listSchoolTeachers(),
    [schoolId],
  );
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [revokeId, setRevokeId] = React.useState<string | null>(null);
  const [query, setQuery] = React.useState(initialQuery ?? "");
  const needle = query.trim().toLowerCase();
  const matchesQuery = (u: { name: string | null; email: string | null }) =>
    !needle ||
    (u.name ?? "").toLowerCase().includes(needle) ||
    (u.email ?? "").toLowerCase().includes(needle);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-ink">{t("staffTitle")}</h1>
          <p className="text-sm text-muted-faint">{t("staffSub")}</p>
        </div>
        <Button
          variant="primary"
          shape="rounded"
          onClick={() => setInviteOpen(true)}
        >
          <UserPlus className="size-4" aria-hidden /> {t("inviteTeacher")}
        </Button>
      </div>

      {res.status === "loading" && (
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <Loading label={tc("states.loading")} card={false} />
        </div>
      )}
      {res.status === "error" && (
        <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        </div>
      )}

      {res.status === "success" && res.data && (
        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="font-heading text-base font-bold text-ink">
                {t("activeTeachers")}{" "}
                <span className="text-muted-faint">
                  ({res.data.teachers.filter(matchesQuery).length}/{res.data.teachers.length})
                </span>
              </div>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={tj("searchLabel")}
                placeholder={tj("searchPlaceholder")}
                className="min-h-[38px] w-[200px] rounded-input border border-default bg-surface px-3 text-[13px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              />
            </div>
            {res.data.teachers.length === 0 ? (
              <EmptyState title={t("activeTeachers")} body={t("noTeachersYet")} />
            ) : res.data.teachers.filter(matchesQuery).length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-[13.5px] font-extrabold text-ink">{tj("noResultsTitle")}</p>
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="mt-2 min-h-[40px] rounded-pill border border-default px-4 text-[12.5px] font-extrabold text-primary hover:bg-surface"
                >
                  {tj("clearFilters")}
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-[1.6fr_1.8fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                  <span>{t("name")}</span>
                  <span>{t("email")}</span>
                  <span>{t("statusCol")}</span>
                  <span>{t("lastSeen")}</span>
                </div>
                {res.data.teachers.filter(matchesQuery).map((u) => {
                  const deactivated = !!u.deactivatedAt;
                  return (
                    <div
                      key={u.id}
                      className="grid grid-cols-[1.6fr_1.8fr_1fr_1fr] items-center gap-2.5 border-b border-subtle py-3 last:border-0"
                    >
                      <span className="truncate text-[13.5px] font-extrabold text-ink">
                        {u.name ?? "—"}
                      </span>
                      <span className="truncate text-[13px] text-muted-strong">
                        {u.email ?? "—"}
                      </span>
                      <span>
                        {deactivated ? (
                          <span className="rounded-pill bg-slate-100 px-2 py-0.5 text-[10.5px] font-extrabold text-muted-strong">
                            {t("deactivated")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-pill bg-emerald-50 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-700">
                            <Check className="size-3" aria-hidden /> {t("active")}
                          </span>
                        )}
                      </span>
                      <span className="text-[12.5px] text-muted-strong">{fmtDate(u.lastLoginAt)}</span>
                    </div>
                  );
                })}
              </>
            )}
          </section>

          <aside className="rounded-[18px] border border-default bg-card p-5 shadow-card">
            <div className="mb-3 font-heading text-base font-bold text-ink">
              {t("pendingInvites")} <span className="text-muted-faint">({res.data.pendingInvites.length})</span>
            </div>
            {res.data.pendingInvites.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-muted-faint">{t("noPending")}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {res.data.pendingInvites.map((inv) => {
                  const expiry = fmtExpiresIn(inv.expiresAt);
                  return (
                    <li
                      key={inv.id}
                      className="rounded-[12px] border border-default bg-surface px-3 py-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-[13.5px] font-extrabold text-ink">
                            {inv.name ?? inv.email}
                          </div>
                          <div className="truncate text-[12px] text-muted-strong">{inv.email}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRevokeId(inv.id)}
                          aria-label={t("revoke")}
                          className="rounded-md p-1 text-muted-strong hover:bg-red-50 hover:text-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                      <div
                        className={
                          "mt-1.5 inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[10.5px] font-extrabold " +
                          (expiry.tone === "ok"
                            ? "bg-amber-50 text-amber-700"
                            : expiry.tone === "warn"
                              ? "bg-red-50 text-error"
                              : "bg-slate-100 text-muted-strong")
                        }
                      >
                        <Clock className="size-3" aria-hidden /> {expiry.label}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        </div>
      )}

      <InviteTeacherModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        schoolId={schoolId}
        onInvited={(inv) => {
          toast(t("inviteSent", { email: inv.invite.email }), { tone: "success" });
          setInviteOpen(false);
          res.reload();
        }}
        onError={(message) => toast(message, { tone: "error" })}
      />
      <RevokeInviteDialog
        inviteId={revokeId}
        schoolId={schoolId}
        onClose={() => setRevokeId(null)}
        onRevoked={() => {
          toast(t("inviteRevoked"), { tone: "success" });
          setRevokeId(null);
          res.reload();
        }}
        onError={(message) => toast(message, { tone: "error" })}
      />
    </div>
  );
}

function InviteTeacherModal({
  open,
  onClose,
  schoolId,
  onInvited,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  schoolId: string | null;
  onInvited: (result: { invite: { email: string } }) => void;
  onError: (message: string) => void;
}) {
  const t = useTranslations("admin.school.pages");
  const [email, setEmail] = React.useState("");
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (open) {
      setEmail("");
      setName("");
      setBusy(false);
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
      });
      if (result.status !== "success" || !result.data) {
        onError(result.error?.message ?? t("inviteFailed"));
        return;
      }
      onInvited(result.data);
    } catch {
      // Transport/network failure before a Result came back — keep the modal
      // open with a visible error rather than silently swallowing it.
      onError(t("inviteFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("inviteTeacher")}
      description={t("inviteTeacherDesc")}
      footer={
        <>
          <Button variant="primary" shape="rounded" fullWidth onClick={submit} disabled={busy || !email.trim() || !name.trim()}>
            <Mail className="size-4" aria-hidden /> {busy ? t("sending") : t("sendInvite")}
          </Button>
          <Button variant="ghost" shape="rounded" fullWidth onClick={onClose}>{t("cancel")}</Button>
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
  const [busy, setBusy] = React.useState(false);

  const confirm = async () => {
    if (!inviteId) return;
    setBusy(true);
    const result = await api.revokeSchoolTeacherInvite(inviteId, schoolId);
    setBusy(false);
    if (result.status !== "success") {
      onError(result.error?.message ?? t("revokeFailed"));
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
