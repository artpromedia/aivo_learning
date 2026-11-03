import { useTranslations } from "next-intl";

type AivoLogoProps = {
  variant?: "purple" | "white" | "dark";
  className?: string;
};

export function AivoLogo({ variant = "purple", className }: AivoLogoProps) {
  const t = useTranslations("brand");
  return (
    <img
      src={`/assets/aivo-logo-${variant}-sm.png`}
      width={640}
      height={258}
      alt={t("logoAlt")}
      decoding="async"
      className={className}
    />
  );
}
