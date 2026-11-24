'use client';

import { ScreenBrand } from './AivoBrand';
import * as React from 'react';
import { grades } from '../core/types';
import type { Grade, Studio } from '../core/types';
import { gradeLabel, studioAppearance } from '../core/appearance';
import './Gallery.css';

export { gradeLabel, studioAppearance };

export function StudioGlyph({ slug }: { slug: string }) {
  const { accent, tint, path } = studioAppearance(slug);
  return (
    <span
      className="aivo-studio-glyph"
      style={{ color: accent, backgroundColor: tint }}
      aria-hidden="true"
    >
      <svg
        focusable="false"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={path} />
      </svg>
    </span>
  );
}

export interface StudioLibraryScreenProps {
  catalog: Studio[];
  grade: Grade;
  onGradeChange: (grade: Grade) => void;
  onOpen: (studio: Studio) => void;
  heroSrc?: string;
  onOpenToday?: (grade: Grade) => void;
}

export function StudioLibraryScreen({
  catalog,
  grade,
  onGradeChange,
  onOpen,
  onOpenToday,
  heroSrc = '/aivo-studios/studio-table.webp',
}: StudioLibraryScreenProps) {
  const [query, setQuery] = React.useState('');
  const searchRef = React.useRef<HTMLInputElement>(null);
  const groupId = React.useId();
  const listId = React.useId();
  const countByGrade = React.useMemo(() => {
    const counts = new Map<Grade, number>();
    for (const studio of catalog)
      counts.set(studio.grade, (counts.get(studio.grade) ?? 0) + 1);
    return counts;
  }, [catalog]);
  const needle = query.trim().toLocaleLowerCase();
  const inGrade = catalog.filter((studio) => studio.grade === grade);
  const visible = inGrade.filter((studio) =>
    [studio.subject, studio.title, studio.course ?? ''].some((text) =>
      text.toLocaleLowerCase().includes(needle),
    ),
  );
  const label = gradeLabel(grade);

  function chooseGrade(next: Grade) {
    if (next !== grade) {
      setQuery('');
      onGradeChange(next);
    }
  }

  function clearSearch() {
    setQuery('');
    searchRef.current?.focus();
  }

  return (
    <section className="aivo-gallery" aria-label="Studio library">
      <ScreenBrand />
      <header className="aivo-gallery-hero">
        {heroSrc && (
          <img src={heroSrc} alt="" className="aivo-gallery-hero-image" />
        )}
        <div className="aivo-gallery-hero-copy">
          <h1>Learning studios</h1>
          <p>Choose your grade and open a studio.</p>
          {onOpenToday && (
            <button
              className="aivo-gallery-today"
              type="button"
              onClick={() => onOpenToday(grade)}
            >
              Today
            </button>
          )}
        </div>
      </header>
      <section className="aivo-gallery-grades" aria-labelledby={groupId}>
        <h2 id={groupId}>Grade</h2>
        <div
          className="aivo-gallery-grade-options"
          role="group"
          aria-labelledby={groupId}
        >
          {grades.map((value) => (
            <button
              key={value}
              type="button"
              aria-label={gradeLabel(value)}
              aria-pressed={value === grade}
              disabled={!countByGrade.has(value) && value !== grade}
              onClick={() => chooseGrade(value)}
            >
              {value}
            </button>
          ))}
        </div>
      </section>
      <section aria-labelledby={listId}>
        <div className="aivo-gallery-searchbar">
          <h2 id={listId}>{label} studios</h2>
          <label className="aivo-gallery-search">
            <span>Find a studio</span>
            <input
              type="search"
              ref={searchRef}
              placeholder="Search this grade"
              value={query}
              onChange={(event) => setQuery(event.currentTarget.value)}
            />
          </label>
        </div>
        {visible.length > 0 ? (
          <ul className="aivo-gallery-grid">
            {visible.map((studio) => (
              <li
                key={JSON.stringify([
                  studio.id,
                  studio.version,
                  studio.instanceKey,
                ])}
              >
                <button
                  type="button"
                  className="aivo-gallery-card"
                  data-studio-id={studio.id}
                  data-studio-version={studio.version}
                  data-studio-instance={studio.instanceKey || ''}
                  onClick={() => onOpen(studio)}
                  style={
                    {
                      '--studio-accent': studioAppearance(studio.slug).accent,
                    } as React.CSSProperties
                  }
                >
                  <StudioGlyph slug={studio.slug} />
                  <span className="aivo-gallery-card-copy">
                    <span>{studio.subject}</span>
                    <strong>{studio.title}</strong>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="aivo-gallery-empty">
            <p>
              {inGrade.length
                ? 'No studios match your search in this grade.'
                : 'There are no studios for this grade yet.'}
            </p>
            {needle && (
              <button type="button" onClick={clearSearch}>
                Clear search
              </button>
            )}
          </div>
        )}
        <p className="aivo-gallery-count" role="status">
          {visible.length} of {inGrade.length}{' '}
          {inGrade.length === 1 ? 'studio' : 'studios'}
        </p>
      </section>
    </section>
  );
}
