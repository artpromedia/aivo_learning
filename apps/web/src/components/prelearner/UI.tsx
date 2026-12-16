import * as React from "react";
import { BookOpen, ClipboardList, FileText, Leaf, Lock } from "lucide-react";
import { AssessmentFrame } from "@/components/assessment/AssessmentFrame";
import { AivoLogo } from "@/components/brand/AivoLogo";
import {
  roleLabels,
  statusLabels,
  type Person,
  type ScreenId,
  type RequestRow,
} from "@aivo/prelearner";
import type { usePreparation } from "@aivo/prelearner/controller";

export type Flow = ReturnType<typeof usePreparation>;
export function Button({
  children,
  onClick,
  primary = false,
  danger = false,
  disabled = false,
  ...rest
}: {
  children: React.ReactNode;
  onClick: () => void;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type">) {
  return (
    <button
      {...rest}
      type="button"
      className={
        "btn " + (danger ? "danger" : primary ? "primary" : "secondary")
      }
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function Heading({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {subtitle && <p className="lede">{subtitle}</p>}
      </div>
    </div>
  );
}
export function Card({ children }: { children: React.ReactNode }) {
  return <section className="card pf-card">{children}</section>;
}
export function Actions({ children }: { children: React.ReactNode }) {
  return <div className="actions pf-actions">{children}</div>;
}
export function Avatar({ person }: { person: Pick<Person, "name" | "role"> }) {
  const color = {
    primary: "peach",
    second: "blue",
    caregiver: "teal",
    teacher: "blue",
    therapist: "teal",
    support: "sand",
  }[person.role];
  return (
    <span className={"avatar av-" + color} aria-hidden="true">
      {person.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((n) => n[0])
        .join("")}
    </span>
  );
}
export function Tag({ status }: { status: RequestRow["status"] }) {
  const tone =
    status === "submitted"
      ? "ok"
      : status === "draft"
        ? "purple"
        : ["declined", "expired"].includes(status)
          ? "attn"
          : "";
  return <span className={"tag " + tone}>{statusLabels[status]}</span>;
}
export function Time({ value }: { value: string }) {
  const d = new Date(value);
  return (
    <time dateTime={value}>
      {Number.isNaN(d.getTime())
        ? "Unavailable"
        : d.toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })}
    </time>
  );
}
export function Note({ children }: { children: React.ReactNode }) {
  return <p className="note">{children}</p>;
}
export function Recovery({
  title = "This request is unavailable",
  description = "Open the latest message or go back to your current workspace.",
  homeHref,
  retry,
}: {
  title?: string;
  description?: string;
  homeHref: string;
  retry?: () => void;
}) {
  return (
    <>
      <Heading eyebrow="Account access" title={title} subtitle={description} />
      <Card>
        <span className="empty-icon">
          <Lock aria-hidden />
        </span>
        <h2>Available actions</h2>
        <Actions>
          <a className="btn primary recovery-link" href={homeHref}>
            Return to my workspace
          </a>
          {retry && <Button onClick={retry}>Check again</Button>}
        </Actions>
      </Card>
    </>
  );
}
export function Shell({
  adultFlow = false,
  screen,
  identity,
  scopeName,
  nav,
  onBoard,
  onOwn,
  onPlan,
  onLearner,
  children,
}: {
  adultFlow?: boolean;
  screen: ScreenId;
  identity?: { name: string; role: string; actorRole: Person["role"] };
  scopeName?: string;
  nav?: "coordinator" | "respondent" | "learner";
  onBoard?: () => void;
  onOwn?: () => void;
  onPlan?: () => void;
  onLearner?: () => void;
  children: React.ReactNode;
}) {
  const main = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    main.current?.focus({ preventScroll: true });
  }, [screen]);
  function links() {
    const rows =
      nav === "coordinator"
        ? ([
            [
              ClipboardList,
              "Preparation board",
              onBoard,
              screen.startsWith("CO") && screen !== "CO4",
            ],
            [FileText, "My assessment", onOwn, screen.startsWith("R")],
            [BookOpen, "Discovery plan", onPlan, screen === "CO4"],
          ] as const)
        : nav === "learner"
          ? ([[Leaf, "My discovery", onLearner, true]] as const)
          : nav === "respondent"
            ? ([[FileText, "My assessment", onOwn, true]] as const)
            : [];
    return rows
      .filter(([, , action]) => action)
      .map(([Icon, name, action, active]) => (
        <button
          type="button"
          key={name}
          className={"nav-link" + (active ? " current" : "")}
          aria-current={active ? "page" : undefined}
          onClick={action}
        >
          <Icon aria-hidden />
          {name}
        </button>
      ));
  }
  if (adultFlow) {
    return (
      <AssessmentFrame variant="request" screen={screen} identity={identity} scopeName={scopeName}
        onOwn={nav === "respondent" ? onOwn : undefined}>
        <main ref={main} id="preparation-view" tabIndex={-1} className="preparation">
          {children}
        </main>
      </AssessmentFrame>
    );
  }
  return (
    <div className="preparation">
      <a className="skip" href="#preparation-view">
        Skip to current screen
      </a>
      <div className="prep-stage">
        <div className="app">
          <aside className="prep-rail" aria-label="Aivo Learning">
            <div className="brand-inset">
              <AivoLogo className="brand" />
            </div>
            <div className="rail-group">
              <p className="rail-kicker">{nav ? "Workspace" : "Account"}</p>
              {nav ? (
                <nav aria-label="Workspace">{links()}</nav>
              ) : (
                <span className="nav-link current">
                  <Lock aria-hidden />
                  Account access
                </span>
              )}
            </div>
            {identity && (
              <div className="rail-person">
                <Avatar
                  person={{ name: identity.name, role: identity.actorRole }}
                />
                <div>
                  <strong>{identity.name}</strong>
                  <small>{identity.role}</small>
                </div>
              </div>
            )}
          </aside>
          <div className="workspace">
            <header className="top">
              <div className="crumb">
                <span>Aivo Learning</span>
                <span aria-hidden>/</span>
                <strong>{scopeName || "Account access"}</strong>
              </div>
              <div className="mobilebar">
                <AivoLogo className="brand" />
              </div>
              <div className="screen-id">
                <b>{screen}</b> · {screen === "CO4" ? "New" : "Edited"}
              </div>
            </header>
            {nav && (
              <nav className="phonenav" aria-label="Workspace">
                {links()}
              </nav>
            )}
            <main
              id="preparation-view"
              className="prep-view"
              ref={main}
              tabIndex={-1}
            >
              {children}
            </main>
            <footer className="product-foot">
              Aivo Learning <span>·</span> Discovery preparation
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
export { roleLabels };
