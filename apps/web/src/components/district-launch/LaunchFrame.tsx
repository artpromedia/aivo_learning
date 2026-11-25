import type { ReactNode } from "react";
import Link from "next/link";
import { launchAreaLabels, launchHref, launchMenu, launchScreens, type LaunchScreen } from "./launch-routes";
import "./launch.css";

const roleLabels = {
  district: "District administrator",
  school: "School administrator",
  teacher: "Teacher",
} as const;

export function LaunchFrame({ screen, school, classId, learnerId, actorName, children }: {
  screen: LaunchScreen;
  school?: string;
  classId?: string;
  learnerId?: string;
  actorName?: string;
  children: ReactNode;
}) {
  const { area, title, description } = launchScreens[screen];
  const role = roleLabels[area];
  const name = actorName?.trim();
  const initials = name?.split(/\s+/u).filter((_, i, words) => i === 0 || i === words.length - 1)
    .map(word => Array.from(word)[0]).join("").toLocaleUpperCase();
  const home = area === "teacher" ? "/teacher" : area === "district" ? "/admin/district/overview" :
    school ? "/admin?school=" + encodeURIComponent(school) : "/admin";
  const links = launchMenu[area].map(id => (
    <li key={id}>
      <Link aria-current={screen === id ? "page" : undefined} href={launchHref(id, { school, classId, learnerId })}>
        <span className="launch-rail-id" aria-hidden="true">{id}</span>
        <span>{launchScreens[id].title}</span>
      </Link>
    </li>
  ));
  const workspaceLink = <Link className="launch-role-home" href={home}>Back to my workspace</Link>;

  return (
    <section className="aivo-launch launch-workspace" data-launch-area={area} aria-labelledby="launch-heading">
      <a className="launch-skip" href="#launch-heading">Skip workspace navigation</a>
      <aside className="launch-rail" aria-label={role + " workspace"}>
        <div className="launch-rail-brand">
          <img src="/assets/aivo-logo-purple-sm.png" width={115} height={46} alt="Aivo Learning" />
        </div>
        <div className="launch-desktop">
          <div className="launch-role-label">{role}</div>
          <nav aria-label={launchAreaLabels[area] + " screens"}><ul>{links}</ul></nav>
          <div className="launch-account">
            {initials && <span className="launch-avatar" aria-hidden="true">{initials}</span>}
            <div>{name && <strong>{name}</strong>}<span>{role}</span></div>
          </div>
          {workspaceLink}
        </div>
        <details className="launch-phone-menu">
          <summary aria-label={"Choose screen. Current screen: " + title}>
            <span>Screen</span><strong>{title}</strong>
          </summary>
          <nav aria-label={role + " screen selection"}><ul>{links}</ul></nav>
          {workspaceLink}
        </details>
      </aside>
      <div className="launch-body">
        <div className="launch-meta">
          <span>{launchAreaLabels[area]}</span>
          <span className="launch-tag">{screen}</span>
        </div>
        <h1 id="launch-heading" tabIndex={-1}>{title}</h1>
        <p className="lead">{description}</p>
        {children}
      </div>
    </section>
  );
}
