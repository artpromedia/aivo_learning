"use client";

/**
 * Invite-a-parent modal for the recomposed teacher home (Wave 4, board 1d).
 *
 * Faithful extraction of the module-private `InviteParentModal` inside
 * `TeacherHome.tsx` — that legacy file stays byte-identical for flag-off
 * rollback, so the modal is duplicated here instead of exported from it.
 * Same `teacher.invite` catalog keys, same learner-scoped
 * `api.inviteParent` write, same honest email-delivery toasts. The W6
 * cleanup wave retires the legacy copy along with the legacy home.
 */

import * as React from "react";
import { useTranslations } from "next-intl";
import type { RosterStudent } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { Modal } from "@/components/primitives/Modal";
import { Input, Label } from "@/components/primitives/Input";
import { useToast } from "@/components/primitives/Toast";

export function InviteParentModal({
  open,
  onClose,
  students,
}: {
  open: boolean;
  onClose: () => void;
  students: RosterStudent[];
}) {
  const t = useTranslations("teacher.invite");
  const tc = useTranslations("common");
  const { toast } = useToast();
  const [parentName, setParentName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [learnerId, setLearnerId] = React.useState("");
  const [sending, setSending] = React.useState(false);

  const reset = () => {
    setParentName("");
    setEmail("");
    setLearnerId("");
  };
  const close = () => {
    reset();
    onClose();
  };

  const invite = async () => {
    const value = email.trim();
    if (!value || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      toast(tc("validation.email"), { tone: "error" });
      return;
    }
    // family-svc invite-parent is learner-scoped: the teacher must say whose parent this is.
    if (!learnerId) {
      toast(tc("validation.required"), { tone: "error" });
      return;
    }
    setSending(true);
    const r = await api.inviteParent({
      learnerId,
      parentEmail: value,
      notes: parentName.trim() ? `Parent name: ${parentName.trim()}` : undefined,
    });
    setSending(false);
    if (r.status === "success") {
      // The invite row exists either way; when comms-svc couldn't deliver the
      // email, say so instead of implying the parent received it.
      if (r.data?.emailDelivery === "failed") toast(t("sentNoEmail", { email: value }), { tone: "error" });
      else toast(t("sent", { email: value }), { tone: "success" });
      close();
    } else {
      toast(tc("validation.saveFailed"), { tone: "error" });
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={t("title")}
      description={t("subtitle")}
      size="md"
      footer={
        <>
          <button
            type="button"
            onClick={invite}
            disabled={sending}
            className="rounded-xl bg-gradient-primary px-5 py-2.5 text-[13.5px] font-extrabold text-white shadow-purple disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("send")}
          </button>
          <button
            type="button"
            onClick={close}
            className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("cancel")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div>
          <Label htmlFor="invite-parent-name">{t("parentName")}</Label>
          <Input
            id="invite-parent-name"
            type="text"
            placeholder={t("parentNamePlaceholder")}
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="invite-parent-email">{t("email")}</Label>
          <Input
            id="invite-parent-email"
            type="email"
            placeholder={t("emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="invite-parent-learner">{t("learner")}</Label>
          {students.length > 0 ? (
            <select
              id="invite-parent-learner"
              value={learnerId}
              onChange={(e) => setLearnerId(e.target.value)}
              className="h-[48px] w-full rounded-input border-[1.5px] border-default bg-card px-3.5 text-[15px] font-semibold text-ink outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
            >
              <option value="">—</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            // The invite is learner-scoped; without a roster there is nothing
            // to attach the parent to — say so instead of hiding the field and
            // letting the submit fail with a generic validation error.
            <p id="invite-parent-learner" className="rounded-input border-[1.5px] border-dashed border-default bg-surface px-3.5 py-3 text-[13px] font-semibold text-muted">
              {t("noStudents")}
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
