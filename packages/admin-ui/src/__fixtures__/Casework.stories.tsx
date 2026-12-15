import { useId } from "react";
import { ComposeLog, Field, RecordHeader, Timeline } from "../Casework";

export default { title: "Admin/Casework" };

function CaseExample({ arabic }: { arabic: boolean }) {
  const id = useId();
  const subject = arabic ? "تحديث عنوان الفاتورة" : "Update the billing address";
  const note = arabic ? "ملاحظة داخلية للموظفين فقط" : "Internal note · staff only";
  const reply = arabic ? "رد يظهر للعميل" : "Reply visible to customer";
  const hint = arabic ? "لا تذكر تفاصيل الدفع." : "Leave out payment details.";
  return (
    <div lang={arabic ? "ar" : "en"} dir={arabic ? "rtl" : "ltr"}>
      <RecordHeader
        title={subject}
        eyebrow={<bdi>CASE-1042</bdi>}
        meta={arabic ? "مقدّمة الطلب سارة ناصر" : "Requested by Sara Nasser"}
      />
      <Timeline
        label={arabic ? "محادثة الحالة" : "Case conversation"}
        empty={arabic ? "لا توجد رسائل" : "No messages"}
        items={[
          {
            id: "1",
            kind: "request",
            label: arabic ? "طلب من العميل" : "Customer request",
            meta: arabic ? "سارة ناصر" : "Sara Nasser",
            body: arabic ? "أين أغيّر العنوان؟" : "Where can I change my address?",
          },
          {
            id: "2",
            kind: "note",
            label: note,
            meta: (
              <>
                {arabic ? "ريم حسن" : "Reem Hassan"}
                <time dateTime="2026-12-14T14:15:00Z">
                  {arabic ? "١٤ ديسمبر، ١٤:١٥ UTC" : "14 December, 14:15 UTC"}
                </time>
              </>
            ),
            body: arabic ? "طلبت من فريق الفوترة مراجعة الحالة." : "Asked Billing to review.",
          },
        ]}
      />
      <ComposeLog
        mode="reply"
        title={reply}
        description={arabic ? "المستلمة سارة ناصر" : "Recipient is Sara Nasser"}
        actions={<button type="button">{arabic ? "مراجعة الرد" : "Review reply"}</button>}
      >
        <Field label={arabic ? "الرسالة" : "Message"} htmlFor={id} hint={hint}>
          <textarea id={id} aria-describedby={`${id}-hint`} />
        </Field>
      </ComposeLog>
    </div>
  );
}

export function English() {
  return <CaseExample arabic={false} />;
}

export function Arabic() {
  return <CaseExample arabic />;
}
