import { useTranslations } from "next-intl";
export function ContentQualificationNotice() {
  const copy = useTranslations("paA.content");
  return <p className="my-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
    {" "}{copy("seedCoverageAndForecastCoverageAreNot")}{" "}</p>;
}
