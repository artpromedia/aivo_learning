import * as React from "react";
import { View } from "react-native";
import type { IepOfficialEvidenceResult } from "@/lib/api";
import { Text } from "@mobile/components/ApprovedType";
import { Card, OutlineButton } from "@mobile/components/ui";
import { useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { IepImport } from "@mobile/screens/IepImport";

type Props = {
  learnerId: string;
  name?: string;
  onRecorded?: () => void;
};

export function OfficialRecordPanel(props: Props) {
  const { currentUser, role } = useApp();
  return <ScopedRecordPanel {...props} key={JSON.stringify([currentUser?.tenantId, currentUser?.userId, role, props.learnerId])} />;
}

function ScopedRecordPanel({ learnerId, name, onRecorded }: Props) {
  const t = useTranslations("onboarding.officialRecord");
  const [open, setOpen] = React.useState(false);
  const [receipt, setReceipt] = React.useState<IepOfficialEvidenceResult | null>(null);
  return (
    <Card>
      {name && <Text>{t("subtitle", { name })}</Text>}
      {name && <Text>{t("neverAutoTitle")}</Text>}
      {receipt && (
        <View accessibilityLiveRegion="polite">
          <Text>{t("onFileTitle")}</Text>
          <Text>{t("receiptEvidence", { inserted: receipt.inserted, superseded: receipt.superseded, replayed: receipt.replayed, rejected: receipt.rejected })}</Text>
          <Text>{t("notLegalIep")}</Text>
        </View>
      )}
      {open ? (
        <IepImport officialRecord={{ learnerId, onRecorded: (evidence) => {
          setOpen(false);
          setReceipt(evidence);
          onRecorded?.();
        } }} />
      ) : (
        <OutlineButton label={t(receipt ? "addAnother" : "title")} onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}
