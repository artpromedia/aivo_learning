"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { Plus, MessageSquare, Sparkles, Mail, Bell } from "lucide-react";
import { AppShell } from "@/components/shell/AppShell";
import AdaptiveApprovalsSection from "./adaptive-approvals/AdaptiveApprovalsSection";
import {
  Button,
  Card,
  Input,
  Label,
  Badge,
  Eyebrow,
  Avatar,
  Tabs,
  Modal,
  useToast,
} from "@/components/primitives";
import {
  SkeletonCard,
  Loading,
  EmptyState,
  ErrorState,
  OfflineBanner,
  PermissionDenied,
  NotFound,
  FieldError,
  FieldSuccess,
  FormErrorBanner,
  ConfirmDialog,
  SavedBanner,
  PaymentFailed,
  SessionExpired,
} from "@/components/states";
import LearningPatternsGallery from "./learning-patterns/LearningPatternsGallery";
import { AdultPatternsGallery } from "./adult-patterns/AdultPatternsGallery";

const BRAND_SWATCHES = [
  { name: "primary", cls: "bg-primary" },
  { name: "primary-light", cls: "bg-primary-light" },
  { name: "primary-dark", cls: "bg-primary-dark" },
  { name: "secondary", cls: "bg-secondary" },
  { name: "accent", cls: "bg-accent" },
  { name: "success", cls: "bg-success" },
  { name: "warning", cls: "bg-warning" },
  { name: "error", cls: "bg-error" },
  { name: "info", cls: "bg-info" },
];

const TUTOR_SWATCHES = [
  { name: "nova", cls: "bg-tutor-nova" },
  { name: "sage", cls: "bg-tutor-sage" },
  { name: "spark", cls: "bg-tutor-spark" },
  { name: "chrono", cls: "bg-tutor-chrono" },
  { name: "pixel", cls: "bg-tutor-pixel" },
  { name: "echo", cls: "bg-tutor-echo" },
  { name: "harmony", cls: "bg-tutor-harmony" },
  { name: "atlas", cls: "bg-tutor-atlas" },
  { name: "cadence", cls: "bg-tutor-cadence" },
  { name: "vigor", cls: "bg-tutor-vigor" },
  { name: "lingua", cls: "bg-tutor-lingua" },
  { name: "forge", cls: "bg-tutor-forge" },
  { name: "compass", cls: "bg-tutor-compass" },
  { name: "muse", cls: "bg-tutor-muse" },
];

function PanelLabel({ children }: { children: React.ReactNode }) {
  return <div className="mb-2.5 text-sm font-extrabold text-muted-strong">{children}</div>;
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-5 font-heading text-2xl font-bold text-ink">{children}</h2>;
}

export default function DesignSystemView() {
  const t = useTranslations("demo");
  const tc = useTranslations("common");
  const tp = useTranslations("parent");
  const tPatterns = useTranslations("learningPatterns");
  const locale = useLocale();
  const { toast } = useToast();

  const [tab, setTab] = React.useState("all");
  const [modalOpen, setModalOpen] = React.useState(false);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  return (
    <AppShell
      right={
        <span className="mr-1 hidden text-xs font-bold text-muted sm:inline">{t("shellNote")}</span>
      }
    >
      {/* Hero */}
      <div className="mb-10 max-w-3xl">
        <Eyebrow className="mb-2">{t("eyebrow")}</Eyebrow>
        <h1 className="font-heading text-4xl font-bold tracking-tight text-ink">{t("title")}</h1>
        <p className="mt-2 text-lg leading-relaxed text-muted">{t("subtitle")}</p>
      </div>

      {/* ============================ TOKENS ============================ */}
      <AdaptiveApprovalsSection />
      <section className="mb-14">
        <SectionHeading>{t("tokensTitle")}</SectionHeading>
        <p className="mb-5 max-w-2xl text-muted">{t("tokensBody")}</p>

        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <PanelLabel>Brand</PanelLabel>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
              {BRAND_SWATCHES.map((s) => (
                <div key={s.name} className="text-center">
                  <div className={`${s.cls} mb-1.5 h-14 w-full rounded-xl shadow-card`} />
                  <div className="font-mono text-xs text-muted">{s.name}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <PanelLabel>Tutor palette</PanelLabel>
            <div className="grid grid-cols-5 gap-3 sm:grid-cols-7">
              {TUTOR_SWATCHES.map((s) => (
                <div key={s.name} className="text-center">
                  <div className={`${s.cls} mb-1.5 h-10 w-full rounded-lg shadow-card`} />
                  <div className="font-mono text-xs text-muted">{s.name}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <PanelLabel>Type</PanelLabel>
            <p className="font-heading text-3xl font-bold text-ink">Fredoka — display</p>
            <p className="mt-1 font-body text-base text-ink-2">
              Nunito — body copy for the parent and admin apps.
            </p>
            <p className="mt-1 font-mono text-sm text-muted">JetBrains Mono — refs &amp; codes</p>
          </Card>

          <Card>
            <PanelLabel>Radii &amp; shadow</PanelLabel>
            <div className="flex flex-wrap items-end gap-4">
              <div className="text-center">
                <div className="size-16 rounded-md border border-default bg-surface" />
                <div className="mt-1.5 font-mono text-xs text-muted">md</div>
              </div>
              <div className="text-center">
                <div className="size-16 rounded-xl border border-default bg-surface" />
                <div className="mt-1.5 font-mono text-xs text-muted">xl</div>
              </div>
              <div className="text-center">
                <div className="size-16 rounded-card border border-default bg-surface" />
                <div className="mt-1.5 font-mono text-xs text-muted">card</div>
              </div>
              <div className="text-center">
                <div className="size-16 rounded-card bg-card shadow-purple" />
                <div className="mt-1.5 font-mono text-xs text-muted">purple</div>
              </div>
            </div>
          </Card>
        </div>
      </section>

      {/* ========================== PRIMITIVES ========================== */}
      <section className="mb-14">
        <SectionHeading>{t("primitivesTitle")}</SectionHeading>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[repeat(2,minmax(0,1fr))]">
          {/* Buttons */}
          <Card className="min-w-0">
            <PanelLabel>{t("card.buttons")}</PanelLabel>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button leftIcon={<Plus className="size-[18px]" aria-hidden />}>
                {tc("empty.addLearner")}
              </Button>
              <Button variant="secondary">{tc("actions.manage")}</Button>
              <Button variant="ghost">{tc("actions.getHelp")}</Button>
              <Button variant="dark">{tc("actions.tryAgain")}</Button>
              <Button variant="danger">{tc("actions.remove")}</Button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <Button size="sm">{tc("actions.save")}</Button>
              <Button size="md">{tc("actions.save")}</Button>
              <Button size="lg">{tc("actions.save")}</Button>
              <Button loading>{tc("actions.save")}</Button>
            </div>
          </Card>

          {/* Inputs */}
          <Card className="min-w-0">
            <PanelLabel>{t("card.inputs")}</PanelLabel>
            <Label htmlFor="ds-email">{t("card.emailLabel")}</Label>
            <Input
              id="ds-email"
              leftIcon={<Mail className="size-[18px]" aria-hidden />}
              defaultValue={t("card.emailValue")}
              state="error"
              aria-describedby="ds-email-err"
            />
            <FieldError id="ds-email-err">{tc("validation.email")}</FieldError>

            <Label htmlFor="ds-name" className="mt-4">
              {t("card.nameLabel")}
            </Label>
            <Input id="ds-name" defaultValue={t("card.nameValue")} state="success" />
            <FieldSuccess>{tc("validation.looksGood")}</FieldSuccess>
          </Card>

          {/* Badges */}
          <Card className="min-w-0">
            <PanelLabel>{t("card.badges")}</PanelLabel>
            <div className="flex flex-wrap gap-2">
              <Badge tone="primary" dot>
                {tp("home.live")}
              </Badge>
              <Badge tone="success">{tc("validation.looksGood")}</Badge>
              <Badge tone="warning">{tp("settings.billing.paymentFailed")}</Badge>
              <Badge tone="error">{tc("actions.delete")}</Badge>
              <Badge tone="info">{tp("nav.reports")}</Badge>
              <Badge tone="teal">{tp("nav.calendar")}</Badge>
              <Badge tone="neutral">{tp("nav.settings")}</Badge>
            </div>
          </Card>

          {/* Eyebrow + Avatars + Tabs + Toast + Modal */}
          <Card className="min-w-0">
            <PanelLabel>{t("card.avatars")}</PanelLabel>
            <div className="mb-4 flex items-center gap-3">
              <Avatar src="/assets/avatar-maya.png" alt="Maya" size="lg" />
              <Avatar initials="AT" background="linear-gradient(135deg,var(--brand-400),var(--brand-600))" />
              <Avatar initials="MJ" background="linear-gradient(135deg,#5EEAD4,#0D9488)" />
              <Avatar initials="DR" background="linear-gradient(135deg,#F0ABFC,#C026D3)" size="sm" />
            </div>
            <Tabs
              aria-label={t("card.tabsAria")}
              value={tab}
              onValueChange={setTab}
              items={[
                { id: "all", label: tp("messages.tabs.all") },
                { id: "unread", label: tp("messages.tabs.unread", { count: 2 }) },
                { id: "archived", label: tp("messages.tabs.archived") },
              ]}
            />
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Bell className="size-4" aria-hidden />}
                onClick={() => toast(tc("states.savedToast"), { tone: "success" })}
              >
                {t("card.showToast")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                leftIcon={<Sparkles className="size-4" aria-hidden />}
                onClick={() => setModalOpen(true)}
              >
                {t("card.openModal")}
              </Button>
            </div>
          </Card>
        </div>
      </section>

      {/* ============================ STATES ============================ */}
      <section>
        <SectionHeading>{t("statesTitle")}</SectionHeading>
        <div className="grid items-start gap-x-8 gap-y-8 sm:grid-cols-2 xl:grid-cols-3">
          {/* 01 Loading */}
          <div>
            <PanelLabel>{t("panels.loading")}</PanelLabel>
            <SkeletonCard className="mb-3.5" />
            <Loading label={tc("states.loadingDashboard")} />
          </div>

          {/* 02 Empty */}
          <div>
            <PanelLabel>{t("panels.empty")}</PanelLabel>
            <EmptyState
              className="mb-3.5"
              title={tc("empty.noLearnersTitle")}
              body={tc("empty.noLearnersBody")}
              action={
                <Button leftIcon={<Plus className="size-[18px]" aria-hidden />}>
                  {tc("empty.addLearner")}
                </Button>
              }
            />
            <EmptyState
              variant="compact"
              icon={<MessageSquare className="size-7" aria-hidden />}
              title={tc("empty.noMessagesTitle")}
              body={tc("empty.noMessagesBody")}
            />
          </div>

          {/* 03 Error */}
          <div>
            <PanelLabel>{t("panels.error")}</PanelLabel>
            <ErrorState
              className="mb-3.5"
              title={tc("states.errorTitle")}
              body={tc("states.errorBody")}
              retryLabel={tc("actions.tryAgain")}
              helpLabel={tc("actions.getHelp")}
              refText={tc("states.errorRef", { ref: "AIVO-5XX-8e2a1" })}
              onRetry={() => toast(tc("states.errorTitle"), { tone: "error" })}
              onGetHelp={() => toast(tc("actions.getHelp"))}
            />
            <OfflineBanner title={tc("states.offlineTitle")} body={tc("states.offlineBody")} />
          </div>

          {/* 04 Permission */}
          <div>
            <PanelLabel>{t("panels.permission")}</PanelLabel>
            <PermissionDenied
              className="mb-3.5"
              title={tc("states.deniedTitle")}
              body={tc("states.deniedBody")}
              actionLabel={tc("actions.backToDashboard")}
              onAction={() => toast(tc("actions.backToDashboard"))}
            />
            <NotFound
              title={tc("states.notFoundTitle")}
              body={tc("states.notFoundBody")}
              actionLabel={tc("states.goHome")}
              onAction={() => toast(tc("states.goHome"))}
            />
          </div>

          {/* 05 Validation */}
          <div>
            <PanelLabel>{t("panels.validation")}</PanelLabel>
            <Card>
              <Label htmlFor="v-email">{t("card.emailLabel")}</Label>
              <Input
                id="v-email"
                defaultValue={t("card.emailValue")}
                state="error"
                aria-describedby="v-email-err"
              />
              <FieldError id="v-email-err">{tc("validation.email")}</FieldError>

              <Label htmlFor="v-name" className="mt-4">
                {t("card.nameLabel")}
              </Label>
              <Input id="v-name" defaultValue={t("card.nameValue")} state="success" />
              <FieldSuccess>{tc("validation.looksGood")}</FieldSuccess>

              <div className="mt-5">
                <FormErrorBanner>{tc("validation.saveFailed")}</FormErrorBanner>
              </div>
            </Card>
          </div>

          {/* 06 Billing + session edges */}
          <div>
            <PanelLabel>{t("panels.edges")}</PanelLabel>
            <PaymentFailed
              className="mb-3.5"
              title={tc("billing.paymentFailedTitle")}
              cardLabel={tc("billing.paymentFailedCard", { brand: "Visa", last4: "4242" })}
              body={tc("billing.paymentFailedBody", { learner: "Liam" })}
              actionLabel={tc("billing.updatePayment")}
              onAction={() => toast(tc("billing.updatePayment"))}
            />
            <SessionExpired
              title={tc("states.sessionTimeoutTitle")}
              body={tc("states.sessionTimeoutBody")}
              actionLabel={tc("states.signBackIn")}
              onAction={() => toast(tc("states.signBackIn"))}
            />
          </div>

          {/* 07 Destructive confirm */}
          <div>
            <PanelLabel>{t("panels.confirm")}</PanelLabel>
            <Card className="mb-3.5">
              <p className="mb-4 text-base leading-relaxed text-muted">
                {tc("confirm.removeMemberBody", { learner: "Liam" })}
              </p>
              <Button
                variant="danger"
                shape="rounded"
                onClick={() => setConfirmOpen(true)}
              >
                {t("card.confirmRemove")}
              </Button>
            </Card>
            <SavedBanner>{tc("states.savedToast")}</SavedBanner>
          </div>
        </div>
      </section>

      <AdultPatternsGallery locale={locale} />

      <section id="learning-patterns" className="mb-8">
        <SectionHeading>{tPatterns("title")}</SectionHeading>
        <p className="mb-4">
          <Link href="/design-system/learning-patterns" className="text-link underline">
            {tPatterns("openRoute")}
          </Link>
        </p>
        <LearningPatternsGallery initialState={{ locale }} />
      </section>

      {/* Interactive overlays */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        icon={
          <div className="grid size-12 place-items-center rounded-2xl bg-primary/10">
            <Sparkles className="size-6 text-primary" aria-hidden />
          </div>
        }
        title={t("card.modalTitle")}
        description={t("card.modalBody")}
        footer={
          <Button fullWidth onClick={() => setModalOpen(false)}>
            {t("card.gotIt")}
          </Button>
        }
      />

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          toast(tc("states.savedToast"), { tone: "success" });
        }}
        title={tc("confirm.removeMemberTitle", { name: "Ms. Johnson" })}
        body={tc("confirm.removeMemberBody", { learner: "Liam" })}
        confirmLabel={tc("confirm.remove")}
        cancelLabel={tc("actions.cancel")}
      />
    </AppShell>
  );
}
