import { getTranslations } from "next-intl/server";
import { PageSkeleton } from "@/components/states/Skeleton";

export default async function Loading() {
  const tc = await getTranslations("common");
  return <PageSkeleton label={tc("states.loading")} />;
}
