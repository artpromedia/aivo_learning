"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import LessonButton from "./LessonButton";
import css from "./Family.module.css";

type Stage = { name: string; title: string; body: string; photo: string; alt: string };

export function PracticeStages({ stages, example, parent, demo, rtl }: {
  stages: Stage[];
  example: string;
  parent: string;
  demo: string;
  rtl: boolean;
}) {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = rtl ? -1 : 1;
    const last = stages.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = (index + step + stages.length) % stages.length; break;
      case "ArrowLeft": next = (index - step + stages.length) % stages.length; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    setSelected(next);
    tabs.current[next]?.focus();
  }
  return (
    <>
      <div className={css.tabs} role="tablist" aria-labelledby="stageHeading">
        {stages.map((stage, i) => (
          <button type="button" key={stage.photo} role="tab" id={`stage-${i}`}
            aria-controls={`activity-${i}`} aria-selected={i === selected}
            tabIndex={i === selected ? 0 : -1} ref={(el) => { tabs.current[i] = el; }}
            onClick={() => setSelected(i)} onKeyDown={(e) => navigate(e, i)}>
            {stage.name}
          </button>
        ))}
      </div>
      {stages.map((stage, i) => (
        <div key={stage.photo} role="tabpanel" id={`activity-${i}`} tabIndex={0}
          aria-labelledby={`stage-${i}`} hidden={selected !== i}>
          {selected === i && (
            <div className={css.pair}>
              <div className={css.stagePhoto}>
                <Image src={`/gate3/${stage.photo}.webp`} alt={stage.alt} fill sizes="(max-width: 760px) 90vw, 540px" />
              </div>
              <div className={css.task}>
                <p className={css.kicker}>{example}</p>
                <h3>{stage.title}</h3>
                <p>{stage.body}</p>
                {i === 2 ? <LessonButton className={css.cta}>{demo}</LessonButton>
                  : i === 3 ? <Link className={css.cta} href="/platform/tour#compare-fractions">{demo}</Link>
                  : <Link className={css.link} href="/families">{parent}</Link>}
              </div>
            </div>
          )}
        </div>
      ))}
    </>
  );
}

export function FamilyPreview({ panels }: {panels: Array<{label: string; body: ReactNode}>}) {
  const [view, setView] = useState(0);
  return (
    <div>
      <div className={css.views}>
        {panels.map(({label}, i) => (
          <button type="button" key={label} aria-controls="family-preview"
            aria-pressed={view === i} onClick={() => setView(i)}>{label}</button>
        ))}
      </div>
      <div id="family-preview" aria-live="polite">{panels[view].body}</div>
    </div>
  );
}

/** Preserve deep links from the legacy IEP and homeschool routes. */
export function Questions({ children, className = css.questions }: {children: ReactNode; className?: string}) {
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function reveal() {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target instanceof HTMLDetailsElement && group.current?.contains(target)) {
        target.open = true;
        target.scrollIntoView({block: "start"});
      }
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, []);
  return <div ref={group} className={className}>{children}</div>;
}
