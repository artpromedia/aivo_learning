"use client";

import * as React from "react";
import Link from "next/link";
import { UserPlus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { DistrictStaffRow } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";
import { Pager } from "@/components/admin/DistrictPager";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";

const ROLE_OPTIONS = ["TEACHER", "THERAPIST", "CAREGIVER", "DISTRICT_ADMIN"] as const;
const STAFF_INVITE_ROLES: api.DistrictStaffRole[] = ["SCHOOL_ADMIN", "SPED_LEAD", "TEACHER", "THERAPIST", "CAREGIVER"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function roleLabel(role: string, t: ReturnType<typeof useTranslations<"admin.district.pages">>) {
  switch (role.toUpperCase()) {
    case "TEACHER": return t("staffRoleTeacher");
    case "THERAPIST": return t("staffRoleTherapist");
    case "CAREGIVER": return t("staffRoleCaregiver");
    case "DISTRICT_ADMIN": return t("staffRoleDistrictAdmin");
    case "SCHOOL_ADMIN": return t("staffRoleSchoolAdmin");
    case "SPED_LEAD": return t("staffRoleSpedLead");
    default: return t("staffRoleOther");
  }
}

function lastActive(value: string | null, locale: string, neverSignedIn: string, notRecorded: string) {
  if (!value) return neverSignedIn;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return notRecorded;
  const elapsedSeconds = (timestamp - Date.now()) / 1000;
  const absSeconds = Math.abs(elapsedSeconds);
  const [unit, divisor] = absSeconds >= 86_400
    ? ["day", 86_400] as const
    : absSeconds >= 3_600
      ? ["hour", 3_600] as const
      : ["minute", 60] as const;
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(
    Math.round(elapsedSeconds / divisor),
    unit,
  );
}

/** District staff — real, paginated, tenant-scoped GET /api/district/staff. */
export default function DistrictStaffPage() {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
  const locale = useLocale();
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [role, setRole] = React.useState("");
  const [school, setSchool] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  React.useEffect(() => {
    const id = setTimeout(() => {
      setSearch(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [input]);

  const res = useResult(
    () => api.listDistrictStaff({ page, search: search || undefined, role: role || undefined, school: school || undefined }),
    [page, search, role, school],
  );
  const data = res.status === "success" ? res.data : undefined;
  const state = gridStateFrom(res, (result) => ({ rows: result.items, total: result.total }));
  const schoolRes = useResult(() => api.listDistrictSchools(), []);
  const schools = schoolRes.status === "success" ? schoolRes.data ?? [] : [];

  const columns: AdminGridColumn<DistrictStaffRow>[] = [
    { key: "name", label: t("name"), cell: (row) => row.name, cardRole: "title" },
    { key: "email", label: t("email"), cell: (row) => row.email },
    {
      key: "role",
      label: tcol("role"),
      cell: (row) => (
        <span className="inline-flex rounded-chip bg-ws-panel px-2 py-1 text-xs font-bold text-ink-2">
          {roleLabel(row.role, t)}
        </span>
      ),
      cardRole: "badge",
    },
    {
      key: "schools",
      label: t("schoolCol"),
      cell: (row) => row.schoolAssignments.length > 0
        ? row.schoolAssignments.map((assignment) => assignment.schoolName).join(", ")
        : t("notRecorded"),
    },
    {
      key: "lastLoginAt",
      label: t("staffLastActive"),
      cell: (row) => lastActive(row.lastLoginAt, locale, t("staffNeverSignedIn"), t("notRecorded")),
    },
  ];

  return (
    <div>
      <AdminPageHeader
        title={t("staffTitle")}
        description={t("staffSub")}
        actions={
          <button
            type="button"
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-2 rounded-sm bg-action hover:bg-action-hover px-4 py-2.5 font-heading text-sm font-semibold text-action-fg  focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <UserPlus className="size-4" aria-hidden /> {t("staffInvite")}
          </button>
        }
      />
      <AdminDataGrid
        heading={t("staffTitle")}
        columns={columns}
        state={state}
        rowName={(row) => row.name}
        rowHref={(row) => `/admin/district/staff/${row.id}`}
        sourceId="district-staff"
        onRetry={res.reload}
        emptyTitle={t("staffEmptyTitle")}
        emptyBody={t("staffEmptyBody")}
        toolbar={
          <>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
              className="w-full max-w-sm rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            />
            <select
              value={role}
              onChange={(event) => {
                setRole(event.target.value);
                setPage(1);
              }}
              aria-label={tcol("role")}
              className="rounded-sm border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <option value="">{t("allRoles")}</option>
              {ROLE_OPTIONS.map((value) => <option key={value} value={value}>{roleLabel(value, t)}</option>)}
            </select>
            <select
              value={school}
              onChange={(event) => {
                setSchool(event.target.value);
                setPage(1);
              }}
              aria-label={tcol("school")}
              className="rounded-sm border border-default bg-card px-3 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              <option value="">{t("staffAllSchools")}</option>
              {schools.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </>
        }
        footer={
          <div className="px-3.5 pb-3.5">
            <p className="text-xs text-muted">{t("staffMfaUnavailable")}</p>
            {data ? <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} /> : null}
          </div>
        }
      />
      <InviteStaffModal open={inviteOpen} onClose={() => setInviteOpen(false)} onInvited={res.reload} />
    </div>
  );
}

function InviteStaffModal({ open, onClose, onInvited }: { open: boolean; onClose: () => void; onInvited: () => void }) {
  const t = useTranslations("admin.district.pages");
  const tcol = useTranslations("admin.cols");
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
    const result = await api.inviteDistrictStaff({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role,
      schoolId: schoolId || undefined,
    });
    setSaving(false);
    if (result.status === "success") {
      toast(t("staffInviteSent", { email: email.trim() }), { tone: "success" });
      onInvited();
      close();
    } else {
      toast(result.status === "error" ? errorText(result.error, tc("validation.saveFailed")) : tc("validation.saveFailed"), {
        tone: "error",
      });
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={t("staffInviteDialogTitle")}
      description={t("staffInviteDialogDescription")}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={submit}
            disabled={saving || !valid}
            className="rounded-sm bg-action hover:bg-action-hover px-5 py-2.5 text-sm font-extrabold text-action-fg  disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {saving ? tc("states.loading") : t("staffInviteSend")}
          </button>
          <button
            type="button"
            onClick={close}
            className="rounded-sm border border-subtle bg-card px-5 py-2.5 text-sm font-extrabold text-muted-strong hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {tc("actions.cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div>
          <Label htmlFor="staff-name">{t("staffFullName")}</Label>
          <Input id="staff-name" type="text" value={name} onChange={(event) => setName(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="staff-email">{t("email")}</Label>
          <Input id="staff-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </div>
        <div>
          <Label htmlFor="staff-role">{tcol("role")}</Label>
          <select
            id="staff-role"
            value={role}
            onChange={(event) => setRole(event.target.value as api.DistrictStaffRole)}
            className="w-full rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            {STAFF_INVITE_ROLES.map((value) => <option key={value} value={value}>{roleLabel(value, t)}</option>)}
          </select>
        </div>
        <div>
          <Label htmlFor="staff-school">{t("staffSchoolOptional")}</Label>
          <select
            id="staff-school"
            value={schoolId}
            onChange={(event) => setSchoolId(event.target.value)}
            className="w-full rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          >
            <option value="">{t("staffNoSpecificSchool")}</option>
            {(schools.data ?? []).map((school) => <option key={school.id} value={school.id}>{school.name}</option>)}
          </select>
        </div>
      </div>
    </Modal>
  );

}
