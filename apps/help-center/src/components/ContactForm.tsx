"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertCircle } from "lucide-react";
import { SUPPORT_TOPICS, SUPPORT_ROLES } from "@/lib/support-constants";
import { track } from "@/lib/analytics";
import { AttachmentUploader } from "@/components/AttachmentUploader";

type Errors = Record<string, string>;

/**
 * Contact Support form. Collects only what's needed (no passwords, card
 * numbers, or sensitive medical/disability detail). Attachments upload on
 * selection (upload-first, D-06) so the submit carries durable attachmentIds
 * — success never implies a file went through when it didn't. Field-level
 * validation errors render inline; success routes to the confirmation page
 * with the request ID.
 */
export function ContactForm({ defaults }: { defaults?: { name?: string; email?: string; role?: string } }) {
  const t = useTranslations("help.contact");
  const ta = useTranslations("help.contact.attachments");
  const router = useRouter();
  const [errors, setErrors] = React.useState<Errors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [attachmentIds, setAttachmentIds] = React.useState<string[]>([]);
  const [uploadsPending, setUploadsPending] = React.useState(false);
  const [uploaderDown, setUploaderDown] = React.useState<string | null>(null);
  const [filesStillAttached, setFilesStillAttached] = React.useState(false);
  const errorRef = React.useRef<HTMLDivElement>(null);

  // Health probe (HC-ATT-06): a down attachment service renders the honest
  // disabled state up front; the form itself still submits without files.
  React.useEffect(() => {
    let cancelled = false;
    void fetch("/api/support/attachments", { method: "GET" })
      .then((res) => {
        if (!cancelled && !res.ok) setUploaderDown(ta("unavailable"));
      })
      .catch(() => {
        if (!cancelled) setUploaderDown(ta("unavailable"));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onAttachmentsChange = React.useCallback((ids: string[], uploading: boolean) => {
    setAttachmentIds(ids);
    setUploadsPending(uploading);
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (uploadsPending) return; // guarded by the disabled button; belt + braces
    setSubmitting(true);
    setErrors({});
    setFormError(null);
    setFilesStillAttached(false);
    const form = e.currentTarget;
    const data = new FormData(form);
    data.set("attachmentIds", JSON.stringify(attachmentIds));
    try {
      const res = await fetch("/api/support/requests", { method: "POST", body: data });
      const json = await res.json();
      if (res.ok && json.ok) {
        track({ type: "contact_support_submitted", topic: String(data.get("topic") ?? "") });
        router.push(`/contact/success?id=${encodeURIComponent(json.requestId)}`);
        return;
      }
      if (res.status === 429) {
        setFormError(t("rateLimited"));
      } else if (json.errors) {
        setErrors(json.errors);
        setFormError(t("fixErrors"));
      } else {
        setFormError(json.message ?? t("genericError"));
      }
      // Uploaded files stay durable across a failed submit — their ids are
      // stable, so the user just resubmits (HC-ATT-05 spec).
      if (attachmentIds.length > 0) setFilesStillAttached(true);
      errorRef.current?.focus();
    } catch {
      setFormError(t("genericError"));
      if (attachmentIds.length > 0) setFilesStillAttached(true);
      errorRef.current?.focus();
    } finally {
      setSubmitting(false);
    }
  }

  const field = (name: string) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
    className: `w-full rounded-[12px] border bg-white px-3.5 py-2.5 text-[15px] outline-none transition focus-visible:ring-2 focus-visible:ring-primary/30 ${errors[name] ? "border-error focus-visible:border-error" : "border-[#E6E0F4] focus-visible:border-primary"}`,
  });

  const Err = ({ name }: { name: string }) =>
    errors[name] ? <p id={`${name}-error`} className="mt-1 flex items-center gap-1 text-[13px] font-semibold text-error"><AlertCircle className="size-3.5" aria-hidden /> {errors[name]}</p> : null;

  const submitBlocked = submitting || uploadsPending;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {formError ? (
        <div ref={errorRef} tabIndex={-1} role="alert" className="rounded-[12px] border border-[#FBD5D5] bg-[#FEF2F2] px-4 py-3 text-[14px] font-semibold text-error">
          {formError}
          {filesStillAttached ? <span className="mt-1 block font-normal text-[#7F1D1D]">{ta("stillAttached")}</span> : null}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="mb-1.5 block text-[14px] font-bold text-[#1C1733]">{t("name")}</label>
          <input id="name" name="name" type="text" autoComplete="name" defaultValue={defaults?.name} required {...field("name")} />
          <Err name="name" />
        </div>
        <div>
          <label htmlFor="email" className="mb-1.5 block text-[14px] font-bold text-[#1C1733]">{t("email")}</label>
          <input id="email" name="email" type="email" autoComplete="email" defaultValue={defaults?.email} required {...field("email")} />
          <Err name="email" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="role" className="mb-1.5 block text-[14px] font-bold text-[#1C1733]">{t("role")}</label>
          <select id="role" name="role" defaultValue={defaults?.role ?? "parent"} {...field("role")}>
            {SUPPORT_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <Err name="role" />
        </div>
        <div>
          <label htmlFor="topic" className="mb-1.5 block text-[14px] font-bold text-[#1C1733]">{t("topic")}</label>
          <select id="topic" name="topic" defaultValue="getting-started" {...field("topic")}>
            {SUPPORT_TOPICS.map((tp) => <option key={tp.id} value={tp.id}>{tp.label}</option>)}
          </select>
          <Err name="topic" />
        </div>
      </div>

      <div>
        <label htmlFor="subject" className="mb-1.5 block text-[14px] font-bold text-[#1C1733]">{t("subject")}</label>
        <input id="subject" name="subject" type="text" required {...field("subject")} />
        <Err name="subject" />
      </div>

      <div>
        <label htmlFor="description" className="mb-1.5 block text-[14px] font-bold text-[#1C1733]">{t("description")}</label>
        <textarea id="description" name="description" rows={6} required {...field("description")} />
        <Err name="description" />
        <p className="mt-1 text-[13px] text-[#6B6485]">{t("descriptionHint")}</p>
      </div>

      <div>
        <label htmlFor="orgId" className="mb-1.5 block text-[14px] font-bold text-[#1C1733]">{t("orgId")} <span className="font-normal text-[#6B6485]">{t("optional")}</span></label>
        <input id="orgId" name="orgId" type="text" {...field("orgId")} />
        <Err name="orgId" />
      </div>

      <div>
        <AttachmentUploader onChange={onAttachmentsChange} disabledReason={uploaderDown} />
        <Err name="attachment" />
      </div>

      {/* Honeypot — visually hidden, off-screen; bots fill it, humans don't. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="company">Company</label>
        <input id="company" name="company" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      <div className="rounded-[12px] border border-[#EAE4F7] bg-[#F8F5FD] p-4">
        <label className="flex items-start gap-2.5 text-[14px] text-[#5B5470]">
          <input type="checkbox" name="consent" value="true" required className="mt-1 size-4 accent-[#7C3AED]" {...(errors.consent ? { "aria-invalid": true, "aria-describedby": "consent-error" } : {})} />
          <span>{t("consent")}</span>
        </label>
        <Err name="consent" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={submitBlocked} className="self-start rounded-pill bg-gradient-primary px-7 py-3 text-base font-semibold text-white shadow-purple disabled:opacity-60">
          {submitting ? t("submitting") : t("submit")}
        </button>
        {/* Disabled-with-reason: the wait is explained, never a dead button. */}
        {uploadsPending && !submitting ? (
          <span role="status" className="text-[13.5px] font-semibold text-[#6B6485]">{ta("waitingForUploads")}</span>
        ) : null}
      </div>
    </form>
  );
}
