import type { ReactNode } from "react";
import { BookOpen, Clock, DoorClosed, FileQuestion, Link2Off, LockKeyhole, ShieldCheck } from "lucide-react";
import { coerceToSupported, type SupportedLocale } from "@aivo/i18n-contract";
import { getLocale } from "next-intl/server";
import { AivoLogo } from "@/components/brand/AivoLogo";
import { AccessFrame, AccessSkipLink } from "./AccessFrame";
import { AuthLanguageControl } from "./AuthLanguageControl";
import messages from "./access-status.json";

const labels: Record<SupportedLocale, typeof messages.en> = messages;

export async function accessStatusLabels() {
  return labels[coerceToSupported(await getLocale())];
}

const icons = {
  expired: Clock,
  setup: DoorClosed,
  denied: LockKeyhole,
  handoff: ShieldCheck,
  course: BookOpen,
  refused: Link2Off,
  missing: FileQuestion,
};

export const statusAction =
  "aivo-access-primary inline-flex w-full items-center justify-center px-5 py-3 text-center hover:underline";
export const statusLink =
  "inline-flex w-full items-center justify-center text-center font-bold underline underline-offset-4";

/** Destinations and session checks stay with the route. Inside (auth) the
 * layout already supplies the logo and language control. */
export function AccessStatus({
  kind,
  title,
  body,
  children,
  testId,
  errorCode,
  learner,
  embedded,
}: {
  kind: keyof typeof icons;
  title: string;
  body: string;
  children?: ReactNode;
  testId?: string;
  errorCode?: string;
  learner?: boolean;
  embedded?: boolean;
}) {
  const Icon = icons[kind];
  const card = (
    <AccessFrame learner={learner}>
      <div
        data-testid={testId}
        data-error-code={errorCode}
        role={errorCode || kind === "setup" || kind === "denied" ? "alert" : undefined}
        className={learner ? "text-lg" : undefined}
      >
        <span className="mb-4 grid size-[3.75rem] place-items-center rounded-card bg-[var(--access-soft)]" aria-hidden>
          <Icon />
        </span>
        <h1 className="aivo-access-heading">{title}</h1>
        <p className="aivo-access-lede mt-3">{body}</p>
        {children && <div className="mt-6 flex flex-col gap-2">{children}</div>}
      </div>
    </AccessFrame>
  );
  if (embedded) return card;
  return (
    <div data-aivo-surface="auth" className="theme-warm aivo-access aivo-access-stage">
      <header className="aivo-access-header">
        <AccessSkipLink />
        <AivoLogo className="h-auto min-w-0" />
        <AuthLanguageControl />
      </header>
      {card}
    </div>
  );
}
