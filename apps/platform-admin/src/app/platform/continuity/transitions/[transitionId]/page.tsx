import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/primitives";
import { requireConsole } from "@/lib/auth/console";
import ContinuityTransitionClient from "./ContinuityTransitionClient";

export default async function ContinuityTransitionPage({ params }: { params: Promise<{ transitionId: string }> }) {
  await requireConsole("continuity");
  const { transitionId } = await params;
  const t = await getTranslations("platformContinuity");
  return (
    <>
      <PageHeader title={t("detail.title")} subtitle={t("detail.subtitle")} />
      <ContinuityTransitionClient transitionId={transitionId} />
    </>
  );
}
