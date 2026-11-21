"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { DistrictSchoolRow } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { AdminDataGrid, type AdminGridColumn } from "@/components/admin/ui/AdminDataGrid";
import { AdminPageHeader } from "@/components/admin/ui/AdminPageHeader";
import { gridStateFrom } from "@/lib/admin-dashboard/grid-state";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";

/**
 * District schools — real, tenant-scoped GET /api/district/schools plus an
 * "Add school" dialog over POST /api/district/schools (identity-svc, guarded
 * by Permission.SchoolCreate). The dialog stays OPEN while the create is
 * in-flight so a server error is never swallowed by a closing modal.
 */
export default function DistrictSchoolsPage() {
  const t = useTranslations("admin.district.pages");
  const errorText = useErrorText();
  const tcol = useTranslations("admin.cols");
  const tc = useTranslations("common");
  const locale = useLocale();
  const { toast } = useToast();
  const [input, setInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  React.useEffect(() => {
    const id = setTimeout(() => setSearch(input.trim()), 300);
    return () => clearTimeout(id);
  }, [input]);
  const schools = useResult(() => api.listDistrictSchools(search || undefined), [search]);
  const state = gridStateFrom(schools, (rows) => ({ rows }));
  const numberFormat = new Intl.NumberFormat(locale);
  const columns: AdminGridColumn<DistrictSchoolRow>[] = [
    { key: "school", label: tcol("school"), cell: (school) => school.name, cardRole: "title" },
    {
      key: "status",
      label: t("schoolsStatus"),
      cell: (school) => {
        const status = school.status?.toLowerCase();
        const label = status === "active"
          ? t("schoolStatusActive")
          : status === "inactive"
            ? t("schoolStatusInactive")
            : t("schoolStatusOther");
        return <span className="inline-flex rounded-chip bg-ws-panel px-2 py-1 text-xs font-bold text-ink-2">{label}</span>;
      },
      cardRole: "badge",
    },
    {
      key: "location",
      label: t("schoolsLocation"),
      cell: (school) => [school.city, school.state].filter(Boolean).join(", ") || t("notRecorded"),
    },
    {
      key: "learners",
      label: tcol("learners"),
      align: "end",
      cell: (school) => numberFormat.format(school.learnerCount),
    },
    {
      key: "staff",
      label: t("staffCol"),
      align: "end",
      cell: (school) => numberFormat.format(school.staffCount),
    },
  ];

  // ── Add-school dialog state ────────────────────────────────────────────
  const [addOpen, setAddOpen] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [name, setName] = React.useState("");
  const [city, setCity] = React.useState("");
  const [stateField, setStateField] = React.useState("");
  const [principalName, setPrincipalName] = React.useState("");
  const [principalEmail, setPrincipalEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");

  const resetForm = () => {
    setName("");
    setCity("");
    setStateField("");
    setPrincipalName("");
    setPrincipalEmail("");
    setPhone("");
  };

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adding || !name.trim()) return;
    setAdding(true);
    try {
      const r = await api.createDistrictSchool({
        name: name.trim(),
        ...(city.trim() ? { city: city.trim() } : {}),
        ...(stateField.trim() ? { state: stateField.trim() } : {}),
        ...(principalName.trim() ? { principalName: principalName.trim() } : {}),
        ...(principalEmail.trim() ? { principalEmail: principalEmail.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
      if (r.status === "success") {
        toast(t("schoolsAdded", { name: name.trim() }), { tone: "success" });
        resetForm();
        setAddOpen(false);
        schools.reload();
      } else {
        // Server message verbatim — step-up or validation reasons must reach
        // the admin; the dialog stays open so they can act on it.
        toast(errorText(r.error, t("schoolsAddFailed")), { tone: "error" });
      }
    } catch {
      toast(t("schoolsAddFailed"), { tone: "error" });
    } finally {
      setAdding(false);
    }
  };

  const inputCls =
    "mt-1 w-full rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

  return (
    <div>
      <AdminPageHeader
        title={t("schoolsTitle")}
        description={t("schoolsSub")}
        actions={
          <>
            <Link
              href="/admin/district/schools/import"
              className="inline-flex min-h-9 items-center rounded-sm border border-default bg-card px-3 text-sm font-semibold text-ink hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
            >
              {t("schoolsImport")}
            </Link>
            <Button className="admin-primary-action" onClick={() => setAddOpen(true)} variant="dark" size="sm">{t("schoolsAdd")}</Button>
          </>
        }
      />
      <AdminDataGrid
        heading={t("schoolsTitle")}
        columns={columns}
        state={state}
        rowName={(school) => school.name}
        rowHref={(school) => `/admin/district/schools/${school.id}`}
        onRetry={schools.reload}
        emptyTitle={t("schoolsEmptyTitle")}
        emptyBody={t("schoolsEmptyBody")}
        toolbar={
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t("search")}
            aria-label={t("search")}
            className="w-full max-w-sm rounded-sm border border-default bg-card px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
          />
        }
      />

      <Modal open={addOpen} onClose={() => !adding && setAddOpen(false)} title={t("schoolsAdd")}>
        <form onSubmit={submitAdd} className="space-y-4">
          <div>
            <label htmlFor="school-name" className="block text-sm font-bold text-ink">
              {t("schoolsFieldName")}
            </label>
            <input
              id="school-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={200}
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="school-city" className="block text-sm font-bold text-ink">
                {t("schoolsFieldCity")}
              </label>
              <input
                id="school-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={120}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="school-state" className="block text-sm font-bold text-ink">
                {t("schoolsFieldState")}
              </label>
              <input
                id="school-state"
                value={stateField}
                onChange={(e) => setStateField(e.target.value)}
                maxLength={60}
                className={inputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="school-principal" className="block text-sm font-bold text-ink">
                {t("schoolsFieldPrincipal")}
              </label>
              <input
                id="school-principal"
                value={principalName}
                onChange={(e) => setPrincipalName(e.target.value)}
                maxLength={200}
                className={inputCls}
              />
            </div>
            <div>
              <label
                htmlFor="school-principal-email"
                className="block text-sm font-bold text-ink"
              >
                {t("schoolsFieldPrincipalEmail")}
              </label>
              <input
                id="school-principal-email"
                type="email"
                value={principalEmail}
                onChange={(e) => setPrincipalEmail(e.target.value)}
                maxLength={256}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label htmlFor="school-phone" className="block text-sm font-bold text-ink">
              {t("schoolsFieldPhone")}
            </label>
            <input
              id="school-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={40}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={adding}
              onClick={() => setAddOpen(false)}
            >
              {tc("actions.cancel")}
            </Button>
            <Button className="admin-primary-action" type="submit" variant="dark" size="sm" disabled={adding || !name.trim()}>
              {adding ? t("schoolsAdding") : t("schoolsAdd")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
