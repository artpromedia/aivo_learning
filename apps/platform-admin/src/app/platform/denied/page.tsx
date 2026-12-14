import { getTranslations } from "next-intl/server";
import { DeniedState } from "@/components/ui/DeniedState";

/** Permission-denied state for an authenticated platform user lacking a grant. */
export default async function DeniedPage() {
  const [errors, boundary] = await Promise.all([
    getTranslations("errors"),
    getTranslations("errorBoundary"),
  ]);
  return (
    <DeniedState
      title={errors("deniedTitle")}
      subtitle={errors("deniedSubtitle")}
      body={errors("deniedBody")}
      backLabel={boundary("backToOverview")}
    />
  );
}
