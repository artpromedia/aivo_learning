"use client";

import { useId, type ReactNode } from "react";
import {
  CountTiles,
  DashboardState,
  StatusPill,
  TableHeader,
  Tabs,
  type CountTilesProps,
  type DashboardStateProps,
  type SourceProps,
  type StatusPillProps,
  type TableHeaderProps,
  type TabsProps,
} from "@aivo/admin-ui";
import styles from "./patterns.module.css";

export function Provenance({ source, period, asOf }: SourceProps) {
  return (
    <footer className={styles.source}>
      <span>{source}</span>
      <span>{period}</span>
      <time dateTime={asOf.at}>{asOf.label}</time>
    </footer>
  );
}

type ReadState =
  | DashboardStateProps
  | { state: "not_enabled"; message: string; action?: ReactNode }
  | { state: "not_measured"; message: string; action?: ReactNode };

/** A goal without an observation remains distinct from an empty search or a failed read. */
export function WorkspaceState(props: ReadState) {
  if (props.state === "not_measured") {
    return (
      <div className={styles.card} data-state={props.state}>
        <p role="status">{props.message}</p>
        {props.action}
      </div>
    );
  }
  if (props.state === "not_enabled") {
    return <DashboardState state="not_configured" message={props.message} action={props.action} />;
  }
  return <DashboardState {...props} />;
}

export function LearnerIdentity({
  name,
  portrait,
}: {
  name: string;
  portrait: { initials: string; picture?: string };
}) {
  return (
    <div className={styles.identity}>
      <span aria-hidden="true" className={styles.portrait}>
        {portrait.picture ? (
          <img src={portrait.picture} alt="" width={48} height={48} />
        ) : (
          <bdi>{portrait.initials}</bdi>
        )}
      </span>
      <bdi>{name}</bdi>
    </div>
  );
}

/** The host supplies permitted panels only and owns the selected URL tab. */
export function LearnerRecord({ identity, ...tabs }: TabsProps & { identity: ReactNode }) {
  return (
    <article className={styles.card}>
      {identity}
      {tabs.items.length > 0 && <Tabs {...tabs} />}
    </article>
  );
}

export function ReviewQueue({
  header,
  filters,
  source,
  children,
}: {
  header: TableHeaderProps;
  filters?: CountTilesProps;
  source: SourceProps;
  children: ReactNode;
}) {
  return (
    <section className={styles.card} aria-label={header.title}>
      <TableHeader {...header} />
      {filters && <CountTiles {...filters} />}
      {children}
      <Provenance {...source} />
    </section>
  );
}

export function Notice({
  status,
  children,
  source,
  action,
}: {
  status: StatusPillProps;
  children: ReactNode;
  source?: SourceProps;
  action?: ReactNode;
}) {
  return (
    <div className={styles.notice}>
      <StatusPill {...status} />
      <div>{children}</div>
      {source && <Provenance {...source} />}
      {action}
    </div>
  );
}

export function StatusCard({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className={styles.card} aria-label={title}>
      <h3>{title}</h3>
      <div role="status">{children}</div>
      {action}
    </section>
  );
}

export function Stepper({
  label,
  steps,
  current,
}: {
  label: string;
  steps: readonly { id: string; label: string }[];
  current: string;
}) {
  return (
    <ol aria-label={label} className={styles.steps}>
      {steps.map((item) => (
        <li key={item.id} aria-current={item.id === current ? "step" : undefined}>
          {item.label}
        </li>
      ))}
    </ol>
  );
}

type SaveState =
  | { state: "dirty" | "saving" | "saved"; message: string }
  | { state: "failed"; message: string; retry: ReactNode }
  | {
      state: "conflict";
      message: string;
      saved: ReactNode;
      draft: ReactNode;
      actions: ReactNode;
    };

/** The host owns the draft, version precondition and persistence. Both versions
 * remain visible until the user explicitly resolves a conflict. */
export function FormSection({
  title,
  save,
  errors,
  children,
}: {
  title: string;
  save: SaveState;
  errors?: { summary: string; fields: readonly { id: string; message: string }[] };
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={styles.card}>
      <h3 id={id}>{title}</h3>
      {errors && errors.fields.length > 0 && (
        <div className={styles.error} role="alert">
          <strong>{errors.summary}</strong>
          <ul>
            {errors.fields.map((field) => (
              <li key={field.id}>
                <a href={`#${field.id}`}>{field.message}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {children}
      <p role={save.state === "failed" || save.state === "conflict" ? "alert" : "status"}>
        {save.message}
      </p>
      {save.state === "failed" && save.retry}
      {save.state === "conflict" && (
        <>
          <div className={styles.split}>
            <div>{save.saved}</div>
            <div>{save.draft}</div>
          </div>
          <div className={styles.actions}>{save.actions}</div>
        </>
      )}
    </section>
  );
}
