"use client";

import type { ReactNode } from "react";
import { Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { Button } from "@/components/primitives/Button";
import styles from "./AssessmentFrame.module.css";

/** Presentation only. The instrument and request controller continue to own
 * authorization, saving, observation provenance and the submission receipt. */
export function AssessmentFrame({
  children, variant, identity, scopeName, onOwn, screen,
}: {
  children: ReactNode;
  variant: "runner" | "request";
  screen?: string;
  identity?: { name: string; actorRole: string };
  scopeName?: string;
  onOwn?: () => void;
}) {
  const t = useTranslations("assessmentEcosystem.preparation");
  const nav = useTranslations("nav");
  const runner = useTranslations("assessmentEcosystem.roleRunner");
  return (
    <div className={`theme-warm ${styles.frame}`} data-assessment-flow={variant}>
      <a href={variant === "request" ? "#preparation-view" : "#assessment-content"} className={styles.skip}>
        {nav("skipToContent")}
      </a>
      <header className={styles.header}>
        <div>
          <AivoLogo className={styles.logo} />
          <LanguageSwitcher />
        </div>
      </header>
      {variant === "request" && screen && (
        <div className={styles.context}>
          <strong>{t(`screens.${screen}`)}</strong>
          {scopeName && <bdi>{scopeName}</bdi>}
          {identity && <span><bdi>{identity.name}</bdi> · {t(`roles.${identity.actorRole}`)}</span>}
          {onOwn && (screen === "R3" || screen === "R4") && (
            <Button type="button" variant="secondary" onClick={onOwn}>{runner("saveExit")}</Button>
          )}
        </div>
      )}
      {variant === "runner" ? <div id="assessment-content" tabIndex={-1}>{children}</div> : children}
    </div>
  );
}

export function Invitation({ homeHref, loading, onOpen }: {
  homeHref: string;
  loading: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations("assessmentEcosystem");
  return (
    <section className={styles.invitation}>
      <Mail aria-hidden size={32} />
      <h1>{t("adultFlow.invitation")}</h1>
      <p>{t("adultFlow.description")}</p>
      <Button type="button" fullWidth disabled={loading} onClick={onOpen}>{t("adultFlow.open")}</Button>
      <Button href={homeHref} fullWidth variant="ghost">{t("roleRunner.back")}</Button>
    </section>
  );
}
