"use client";

import * as React from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Pager } from "@/components/admin/DistrictPager";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";

// The staff-role universe the backend filters on (user_role enum values).
const ROLE_OPTIONS = ["TEACHER", "THERAPIST", "CAREGIVER", "DISTRICT_ADMIN"] as const;
const roleLabel = (r: string) =>
  r.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** District staff — real, paginated, tenant-scoped GET /api/district/staff. */
export default function DistrictStaffPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [role, setRole] = React.useState("");
  const [page, setPage] = React.useState(1);
  React.useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);
  const res = useResult(
    () => api.listDistrictStaff({ page, search: search || undefined, role: role || undefined }),
    [page, search, role],
  );
  const data = res.status === "success" ? res.data : undefined;
  const [inviteOpen, setInviteOpen] = React.useState(false);

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-ink">{t("staffTitle")}</h1>
          <p className="mb-5 text-sm text-muted-faint">{t("staffSub")}</p>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="inline-flex shrink-0 items-center gap-2 rounded-[11px] bg-gradient-primary px-4 py-2.5 font-heading text-[14px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <UserPlus className="size-4" aria-hidden /> Invite staff
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2.5">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          className="w-full max-w-sm rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          aria-label={tcol("role")}
          className="rounded-[11px] border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <option value="">{t("allRoles")}</option>
          {ROLE_OPTIONS.map((r) => (
            <option key={r} value={r}>
              {roleLabel(r)}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState
            onRetry={res.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {res.status === "success" && data && (
          data.items.length === 0 ? (
            <EmptyState title={t("staffTitle")} body={t("staffSub")} />
          ) : (
            <>
              <div className="grid grid-cols-[1.6fr_1.6fr_1fr_1.2fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
                <span>{t("name")}</span>
                <span>{t("email")}</span>
                <span>{tcol("role")}</span>
                <span>{t("schoolCol")}</span>
              </div>
              {data.items.map((u) => (
                <Link
                  key={u.id}
                  href={`/admin/district/staff/${u.id}`}
                  className="grid grid-cols-[1.6fr_1.6fr_1fr_1.2fr] items-center gap-2.5 rounded-lg border-b border-subtle py-3 transition-colors last:border-0 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="truncate text-[13.5px] font-extrabold text-ink">{u.name}</span>
                  <span className="truncate text-[13px] text-muted-strong">{u.email}</span>
                  <span className="text-[12.5px] font-bold text-muted-strong">{roleLabel(u.role)}</span>
                  <span className="truncate text-[13px] text-muted-strong">
                    {u.schoolAssignments.length > 0
                      ? u.schoolAssignments.map((a) => a.schoolName).join(", ")
                      : "—"}
                  </span>
                </Link>
              ))}
              <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
            </>
          )
        )}
      </div>

      <InviteStaffModal open={inviteOpen} onClose={() => setInviteOpen(false)} onInvited={res.reload} />
    </div>
  );
}

const STAFF_INVITE_ROLES: { value: api.DistrictStaffRole; label: string }[] = [
  { value: "SCHOOL_ADMIN", label: "School admin" },
  { value: "SPED_LEAD", label: "SPED lead" },
  { value: "TEACHER", label: "Teacher" },
  { value: "THERAPIST", label: "Therapist" },
  { value: "CAREGIVER", label: "Caregiver" },
];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Invite a single staff member into the district (token-hashed invite + email). */
function InviteStaffModal({ open, onClose, onInvited }: { open: boolean; onClose: () => void; onInvited: () => void }) {
  const tc = useTranslations("common");
  const errorText = useErrorText();
  const { toast } = useToast();
  const schools = useResult(() => api.listDistrictSchools(), []);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [role, setRole] = React.useState<api.DistrictStaffRole>("SCHOOL_ADMIN");
  const [schoolId, setSchoolId] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const valid = name.trim().length > 0 && EMAIL_RE.test(email.trim());
  const close = () => {
    setName("");
    setEmail("");
    setRole("SCHOOL_ADMIN");
    setSchoolId("");
    onClose();
  };
  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const res = await api.inviteDistrictStaff({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role,
      schoolId: schoolId || undefined,
    });
    setSaving(false);
    if (res.status === "success") {
      toast(`Invite sent to ${email.trim()}.`, { tone: "success" });
      onInvited();
      close();
    } else {
      toast(res.status === "error" ? errorText(res.error, tc("validation.saveFailed")) : tc("validation.saveFailed"), {
        tone: "error",
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Invite a staff member"
      description="They'll receive a single-use link to set a password and join your district."
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !valid}
            className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {saving ? tc("states.loading") : "Send invite"}
          </button>
          <button
            type="button"
            onClick={close}
            className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {tc("actions.cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div>
          <Label htmlFor="staff-name">Full name</Label>
          <Input id="staff-name" type="text" placeholder="Alex Morgan" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="staff-email">Email</Label>
          <Input id="staff-email" type="email" placeholder="alex@school.org" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="staff-role">Role</Label>
          <select
            id="staff-role"
            value={role}
            onChange={(e) => setRole(e.target.value as api.DistrictStaffRole)}
            className="w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {STAFF_INVITE_ROLES.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="staff-school">School (optional)</Label>
          <select
            id="staff-school"
            value={schoolId}
            onChange={(e) => setSchoolId(e.target.value)}
            className="w-full rounded-[11px] border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <option value="">No specific school</option>
            {(schools.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>
    </Modal>
  );
}
