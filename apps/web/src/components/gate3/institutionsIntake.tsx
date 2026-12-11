"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { IntakeForm } from "../marketing/intake/IntakeForm";
import { goals, partners, support } from "./institutionsContent";

// Only known topic keys are accepted. Free text never travels in the URL.
export default function InstitutionsIntake({ partner }: { partner: boolean }) {
  const params = useSearchParams();
  const t = useTranslations(partner ? "marketing.gtm.enquiry" : "marketing.gtm.discovery");
  const topic = params.get("topic");
  const partnerTopic = partners.find((item) => item.id === topic);
  const pilotTopic = goals.find((item) => item.id === topic);
  const selected = new Set(params.get("questions")?.split(","));
  const questions = support.filter(({ id }) => selected.has(id)).map(({ question }) => question);
  const schoolMessage = pilotTopic?.message ?? questions.join("\n\n");
  const message = partner ? (partnerTopic?.message ?? "") : schoolMessage;
  const role = partner ? (partnerTopic?.role ?? "") : schoolMessage ? "school" : "";

  return (
    <IntakeForm
      key={JSON.stringify([partner, role, message])}
      kind={partner ? "partner" : "discovery"}
      initialDraft={{ role, message }}
      fallbackEmail="hello@aivolearning.com"
      subjectLine={t("emailSubject")}
      review={{
        button: partner ? "Review enquiry" : "Review request",
        title: partner ? "Review your partnership enquiry" : "Review your school request",
        edit: "Edit details",
      }}
    />
  );
}
