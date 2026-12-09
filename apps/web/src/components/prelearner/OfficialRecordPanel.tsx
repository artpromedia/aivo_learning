import * as React from "react";
import { useTranslations } from "next-intl";
import type { IepOfficialEvidenceResult } from "@/lib/api";
import { IepIngestionFlow } from "@/components/iep/IepIngestionFlow";
import { Button, Card } from "./UI";

/** Optional, once contributor receipts are in. Discovery remains available. */
export function OfficialRecordPanel({ learnerId, name, homeHref }: { learnerId: string; name: string; homeHref: string }) {
  const t = useTranslations("onboarding.officialRecord");
  const [open, setOpen] = React.useState(false);
  const [receipt, setReceipt] = React.useState<IepOfficialEvidenceResult | null>(null);
  return (
    <Card>
      <p>{t("subtitle", { name })}</p>
      <p>{t("neverAutoTitle")}</p>
      {receipt && (
        <div role="status">
          <h3>{t("onFileTitle")}</h3>
          <p>{t("receiptEvidence", { inserted: receipt.inserted, superseded: receipt.superseded, replayed: receipt.replayed, rejected: receipt.rejected })}</p>
          <p>{t("notLegalIep")}</p>
        </div>
      )}
      {open ? (
        <IepIngestionFlow
          variant="embedded"
          finalizeVia="officialRecord"
          backHref={homeHref}
          learnerId={learnerId}
          onFinalized={(_, evidence) => {
            setReceipt(evidence);
            setOpen(false);
          }}
        />
      ) : (
        <Button onClick={() => setOpen(true)}>{t(receipt ? "addAnother" : "title")}</Button>
      )}
    </Card>
  );
}
