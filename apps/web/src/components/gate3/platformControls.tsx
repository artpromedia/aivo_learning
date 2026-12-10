"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import s from "./Platform.module.css";

const entries = [
  {
    label: "What Alex tried",
    title: "Two equal shares",
    body: "Alex divided the sandwich into two equal parts without a hint.",
    source: "Lesson activity",
    next: "Try dividing a different shape into halves.",
  },
  {
    label: "Where a hint helped",
    title: "Four equal shares",
    body: "After seeing a guide line, Alex placed the second cut through the middle.",
    source: "Lesson activity",
    next: "Ask Alex to draw the next cut before showing the guide.",
  },
  {
    label: "What to check",
    title: "A note from home",
    body: "Alex also divided an apple into quarters at home. That observation came from a parent, outside the lesson.",
    source: "Parent note",
    next: "Ask whether the same approach worked with the apple.",
  },
];

export function ProfileExample() {
  const [selected, select] = useState(entries[0]);
  return (
    <div className={s.record}>
      <div className={s.pills} role="group" aria-label="Sample profile entries">
        {entries.map((entry) => (
          <button
            type="button"
            key={entry.label}
            aria-pressed={selected === entry}
            onClick={() => select(entry)}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <div className={s.sheet} aria-live="polite" aria-atomic="true">
        <div>
          <small>Sample entry / {selected.source}</small>
          <h3>{selected.title}</h3>
          <p>{selected.body}</p>
        </div>
        <div>
          <strong className={s.kicker}>Try this next</strong>
          <p>{selected.next}</p>
        </div>
      </div>
    </div>
  );
}

function Pizza({ pieces }: { pieces: number }) {
  function point(i: number, r: number) {
    const angle = (2 * Math.PI * i) / pieces;
    // Round coordinates for deterministic hydration across JS engines.
    return [
      (90 + r * Math.sin(angle)).toFixed(3),
      (90 - r * Math.cos(angle)).toFixed(3),
    ];
  }
  return (
    <svg width="175" height="175" viewBox="0 0 180 180" aria-hidden="true">
      <circle cx="90" cy="90" r="89" fill="#af5834" />
      {Array.from({ length: pieces }, (_, i) => (
        <path
          key={i}
          fill={i < pieces - 1 ? "#ffd677" : "#fbf4e9"}
          stroke="white"
          strokeWidth={3}
          d={`M90 90 L${point(i, 84)} A84 84 0 0 1 ${point(i + 1, 84)} Z`}
        />
      ))}
      {Array.from({ length: (pieces - 1) * 3 }, (_, i) => {
        const [x, y] = point(
          Math.floor(i / 3) + [0.28, 0.7, 0.52][i % 3],
          [60, 58, 32][i % 3],
        );
        return <circle key={i} r="8" cx={x} cy={y} fill="#bc4e32" />;
      })}
    </svg>
  );
}

export function CompareFractions() {
  const [choice, choose] = useState<number | null>(null);
  return (
    <div className={s.center}>
      <p>
        The pizzas started out the same size. Choose the one with more pizza
        remaining.
      </p>
      <div
        className={s.fractions}
        role="group"
        aria-label="Compare the fractions left"
      >
        {[4, 3].map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={choice === n}
            aria-label={n === 4 ? "Three quarters" : "Two thirds"}
            onClick={() => choose(n)}
          >
            <Pizza pieces={n} />
            <strong>
              {n - 1} / {n}
            </strong>
          </button>
        ))}
      </div>
      <p role="status">
        {choice === null && "The pale slices are missing."}
        {choice === 4 && (
          <>
            <strong>Three quarters is more.</strong> Imagine each pizza cut into
            twelve equal pieces. You would get nine pieces instead of eight.
          </>
        )}
        {choice === 3 && (
          <>
            <strong>Compare the empty spaces.</strong> A third is missing from
            this pizza. The other pizza is missing only a quarter. Which has
            more left?
          </>
        )}
      </p>
    </div>
  );
}

const topics = [
  "All tutors",
  "Math & science",
  "Language",
  "Everyday skills",
  "Arts & society",
];

export type TutorCard = {
  slug: string;
  name: string;
  subject: string;
  group: number;
  title: string;
  tone: number;
};

export function Portrait({ slug, tone }: Pick<TutorCard, "slug" | "tone">) {
  return (
    <span className={s.art} data-tone={tone}>
      <Image
        unoptimized
        src={`/gate3/tutors/${slug}.webp`}
        width={225}
        height={322}
        alt=""
      />
    </span>
  );
}

export function Directory({ profiles }: { profiles: TutorCard[] }) {
  const [group, setGroup] = useState(0);
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const match = query.trim().toLowerCase();
  const visible = profiles.filter(
    (item) =>
      (!group || item.group === group) &&
      [item.name, item.subject, item.title]
        .join(" ")
        .toLowerCase()
        .includes(match),
  );
  function reset() {
    setGroup(0);
    setQuery("");
    input.current?.focus();
  }
  return (
    <>
      <div className={s.filters}>
        <div className={s.pills} role="group" aria-label="Filter by topic">
          {topics.map((topic, index) => (
            <button
              type="button"
              key={topic}
              aria-pressed={group === index}
              onClick={() => setGroup(index)}
            >
              {topic}
            </button>
          ))}
        </div>
        <label className={s.find}>
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            stroke="currentColor"
            fill="none"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="10" cy="10" r="7.5" />
            <path d="m16 16 6 6" />
          </svg>
          <input
            ref={input}
            type="search"
            value={query}
            aria-label="Find a tutor by name or subject"
            placeholder="Name or subject"
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
      </div>
      <span className={s.sr} role="status">
        {visible.length} matching profiles
      </span>
      {visible.length ? (
        <div className={s.entries}>
          {visible.map(({ slug, tone, name, subject }) => (
            <Link key={slug} className={s.entry} href={`/tutors/${slug}`}>
              <Portrait slug={slug} tone={tone} />
              <span>
                <strong>{name}</strong>
                {subject}
              </span>
              <span aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      ) : (
        <div className={s.empty}>
          <h2>No matching profiles</h2>
          <p>Try another subject or clear the filters to see everyone.</p>
          <button type="button" className={s.link} onClick={reset}>
            Clear filters
          </button>
        </div>
      )}
      <p className={s.note}>
        These are examples for families and educators. Check your learner’s
        account for available lessons.
      </p>
    </>
  );
}

export type PadFinish = {
  id: string;
  name: string;
  image: string;
  swatch: string;
  alias: string;
};
export function PadChooser({
  finishes,
  waitlist,
}: {
  finishes: PadFinish[];
  waitlist: boolean;
}) {
  const [finish, setFinish] = useState(finishes[0]);
  useEffect(() => {
    function readColor() {
      const color = new URLSearchParams(window.location.search).get("color");
      setFinish(
        finishes.find((f) => f.id === color || f.alias === color) ??
          finishes[0],
      );
    }
    readColor();
    window.addEventListener("popstate", readColor);
    return () => window.removeEventListener("popstate", readColor);
  }, [finishes]);

  function select(next: PadFinish) {
    setFinish(next);
    const url = new URL(window.location.href);
    url.searchParams.set("color", next.id);
    window.history.replaceState(null, "", url);
  }
  return (
    <>
      <div>
        <p className={s.kicker}>Hardware preview</p>
        <h1>
          Aivo <em>Pad.</em>
        </h1>
        <p className={s.intro}>
          A learning tablet in development. Explore the proposed colors and see
          how to request updates.
        </p>
        <p className={s.color}>
          Color &nbsp; <strong aria-live="polite">{finish.name}</strong>
        </p>
        <div className={s.finishes} role="group" aria-label="Choose a color">
          {finishes.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-label={f.name}
              title={f.name}
              aria-pressed={finish.id === f.id}
              onClick={() => select(f)}
            >
              <span style={{ background: f.swatch }} />
            </button>
          ))}
        </div>
        <div className={s.actions}>
          {waitlist && (
            <Link
              className={s.cta}
              href={`/aivo-pad/reserve?color=${encodeURIComponent(finish.id)}`}
            >
              Join the free waitlist
            </Link>
          )}
          <a className={s.link} href="#questions">
            Common questions
          </a>
        </div>
      </div>
      <figure>
        <Image
          priority
          unoptimized
          src={finish.image}
          width={900}
          height={675}
          alt={`Aivo Pad pre-production design in ${finish.name}`}
        />
        <figcaption>
          Pre-production design. Final details may change.
        </figcaption>
      </figure>
    </>
  );
}
