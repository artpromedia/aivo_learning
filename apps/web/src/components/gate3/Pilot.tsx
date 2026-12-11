'use client';

import { useEffect, useState } from 'react';
import { modeledAreas, observed, reports, weeks } from './pilotData';
import messages from './pilotMessages.json';
import styles from './Pilot.module.css';

type Copy = typeof messages.en;
type Pair = readonly [number, number];
type Week = readonly [number, number, number];
type Context = { t: Copy };
type PilotProps = { locale?: string; evidenceOnly?: boolean };

function number(value: number) {
  return String(value).replace(/^-/, '−');
}

function week(t: Copy, value: number) {
  return t.weekLabel.replace('{week}', String(value));
}

function Metrics({ t, values }: Context & { values: readonly Pair[] }) {
  const names = [t.mastery, t.gap, t.completion, t.support];
  const units = [t.scale, t.relative, t.percent, t.relative];
  return (
    <div className={styles.metrics}>
      {values.map((pair, i) => (
        <article key={names[i]} className={styles.metric}>
          <h3>{names[i]}</h3>
          <dl>
            {pair.map((value, j) => (
              <div key={j}>
                <dt>{week(t, j === 0 ? 1 : 12)}</dt>
                <dd>
                  <bdi dir="ltr">
                    {number(value)}
                    {i === 2 ? '%' : ''}
                  </bdi>
                </dd>
              </div>
            ))}
          </dl>
          <small>{units[i]}</small>
        </article>
      ))}
    </div>
  );
}

function point(i: number, value: number) {
  const angle = (2 * Math.PI * i) / 5 - Math.PI / 2;
  return [
    (110 + value * Math.cos(angle)).toFixed(2),
    (110 + value * Math.sin(angle)).toFixed(2),
  ] as const;
}

type Areas = { rows: readonly Pair[]; labels: string[] };

function Radar({ rows, labels }: Areas) {
  const polygon = (get: (pair: Pair) => number) =>
    rows.map((pair, i) => point(i, get(pair)).join(',')).join(' ');
  return (
    <div className={styles.radar} aria-hidden="true">
      <svg viewBox="0 0 220 200" fill="none">
        <g className={styles.grid}>
          {[20, 40, 60, 80, 100].map((level) => (
            <polygon key={level} points={polygon(() => level)} />
          ))}
          {labels.map((name, i) => {
            const [x, y] = point(i, 100);
            return <line key={name} x1="110" y1="110" x2={x} y2={y} />;
          })}
        </g>
        {([1, 0] as const).map((index) => (
          <polygon
            key={index}
            className={index ? styles.after : styles.before}
            points={polygon((pair) => pair[index])}
          />
        ))}
      </svg>
      {labels.map((name) => (
        <span key={name}>{name}</span>
      ))}
    </div>
  );
}

function Bars({ rows, labels }: Areas) {
  return (
    <div className={styles.bars} aria-hidden="true">
      {rows.map((pair, i) => (
        <div key={labels[i]}>
          {labels[i]}
          {pair.map((value, j) => (
            <div key={j} className={styles.bar} dir="ltr">
              <svg viewBox="0 0 100 10" preserveAspectRatio="none">
                <rect width={value} height="10" />
              </svg>
              <b>{number(value)}</b>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function AreaChart({ t, rows }: Context & { rows: readonly Pair[] }) {
  const [bars, setBars] = useState(false);
  const labels = [t.ela, t.math, t.science, t.sel, t.oral];
  return (
    <section className={styles.panel}>
      <span className={styles.modeled}>{t.example}</span>
      <h3>{t.five}</h3>
      <p>{t.explain}</p>
      <div role="group" aria-label={t.five} className={styles.buttons}>
        <button type="button" aria-pressed={!bars} onClick={() => setBars(false)}>
          {t.radar}
        </button>
        <button type="button" aria-pressed={bars} onClick={() => setBars(true)}>
          {t.bars}
        </button>
      </div>
      <div className={styles.legend}>
        <span>{week(t, 1)}</span>
        <span>{week(t, 12)}</span>
      </div>
      {bars ? <Bars rows={rows} labels={labels} /> : <Radar rows={rows} labels={labels} />}
      <details>
        <summary>{t.readValues}</summary>
        <table>
          <caption>
            {t.areas} · {t.example}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t.area}</th>
              <th scope="col">{week(t, 1)}</th>
              <th scope="col">{week(t, 12)}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([a, b], i) => (
              <tr key={labels[i]}>
                <th scope="row">{labels[i]}</th>
                <td>{number(a)}</td>
                <td>{number(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <small>{t.points}</small>
    </section>
  );
}

function Trend({ t }: Context) {
  const [measure, setMeasure] = useState<1 | 2>(1);
  const mastery = measure === 1;
  const x = (w: number) => 48 + (312 * (w - 1)) / 11;
  const y = (v: number) => (mastery ? 165 - (129 * v) / 100 : 36 - (129 * v) / 2);
  const text = t.summary
    .replace('{a}', number(weeks[0][1]))
    .replace('{b}', number(weeks[3][1]))
    .replace('{c}', number(weeks[0][2]))
    .replace('{d}', number(weeks[3][2]));
  return (
    <>
      <div className={styles.buttons} role="group" aria-label={t.legend}>
        <button type="button" aria-pressed={mastery} onClick={() => setMeasure(1)}>
          {t.mastery}
        </button>
        <button type="button" aria-pressed={!mastery} onClick={() => setMeasure(2)}>
          {t.support}
        </button>
      </div>
      <div className={styles.trend} dir="ltr" aria-hidden="true">
        <svg viewBox="0 0 400 205">
          {(mastery ? [0, 50, 100] : [0, -1, -2]).map((tick) => (
            <g key={tick}>
              <line x1="40" x2="375" y1={y(tick)} y2={y(tick)} className={styles.grid} />
              <text x="32" y={y(tick) + 5} textAnchor="end">
                {number(tick)}
              </text>
            </g>
          ))}
          <polyline
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            points={weeks.map((row) => x(row[0]) + ',' + y(row[measure])).join(' ')}
          />
          {weeks.map((row) => (
            <g key={row[0]} textAnchor="middle">
              <circle
                cx={x(row[0])}
                cy={y(row[measure])}
                r="5"
                stroke="currentColor"
                fill="white"
                strokeWidth="3"
              />
              <text x={x(row[0])} y={y(row[measure]) - 14}>
                {number(row[measure])}
              </text>
              <text x={x(row[0])} y="192">
                {row[0]}
              </text>
            </g>
          ))}
        </svg>
        {t.week}
      </div>
      <p>{text}</p>
    </>
  );
}

function Milestones({ t, rows, modeled }: Context & { rows: readonly Week[]; modeled: boolean }) {
  const kind = modeled ? t.example : t.measured;
  return (
    <section className={styles.panel} id={modeled ? undefined : 'pilot-weeks'}>
      <span className={modeled ? styles.modeled : styles.measured}>{kind}</span>
      <h3>{t.weeks}</h3>
      <p>{modeled ? t.explain : t.scope}</p>
      <table aria-label={kind + ' · ' + t.weeks}>
        <thead>
          <tr>
            <th scope="col">{t.week}</th>
            <th scope="col">{t.mastery}</th>
            <th scope="col">{t.support}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([w, mastery, support]) => (
            <tr key={w}>
              <th scope="row">{w}</th>
              <td>{number(mastery)}</td>
              <td>
                <bdi dir="ltr">{number(support)}</bdi>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{t.units}</p>
      {!modeled && <Trend t={t} />}
    </section>
  );
}

function Method({ t }: Context) {
  return (
    <aside id="reporting-method" tabIndex={-1} className={styles.method}>
      <h3>{t.method}</h3>
      <div>
        {[t.join, t.measurement, t.comparison, t.english].map((item) => (
          <p key={item}>{item}</p>
        ))}
      </div>
    </aside>
  );
}

export default function Pilot({ locale = 'en', evidenceOnly = false }: PilotProps) {
  const tag = locale.toLowerCase().split(/[-_]/)[0] ?? 'en';
  const lang = Object.prototype.hasOwnProperty.call(messages, tag)
    ? (tag as keyof typeof messages)
    : 'en';
  const t = messages[lang];
  const [selected, setSelected] = useState<number | null>(null);
  const index = evidenceOnly ? null : selected;
  const report = index === null ? undefined : reports[index];
  const example = index === null ? undefined : t.examples[index];

  useEffect(() => {
    if (evidenceOnly) return;
    function reveal() {
      const id = window.location.hash.slice(1);
      if (id === 'example-reports') setSelected(0);
      else if (['pilot-averages', 'reporting-method', 'pilot-weeks'].includes(id)) setSelected(null);
      else return;
      window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    }
    reveal();
    window.addEventListener('hashchange', reveal);
    return () => window.removeEventListener('hashchange', reveal);
  }, [evidenceOnly]);

  return (
    <div className={styles.pilot} lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {!evidenceOnly && (
        <div className={styles.heading}>
          <h1>{t.inside}</h1>
          <p>{t.dataIntro}</p>
        </div>
      )}
      <section className={styles.board} aria-label={t.title}>
        {!evidenceOnly && (
          <div className={styles.switcher} role="group" aria-label={t.title}>
            <button type="button" aria-pressed={!!report} onClick={() => setSelected(index ?? 0)}>
              {t.featured} ({reports.length})
            </button>
            <button type="button" aria-pressed={!report} onClick={() => setSelected(null)}>
              {t.cohort}
            </button>
          </div>
        )}
        {report && (
          <div id="example-reports" className={styles.picker}>
            <p>{t.choose}</p>
            <div role="group" aria-label={t.choose}>
              {t.examples.map(({ name }, i) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={i === index}
                  onClick={() => setSelected(i)}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div
          className={styles.intro}
          id={report ? undefined : 'pilot-averages'}
          aria-live="polite"
          aria-atomic="true"
        >
          <span className={report ? styles.modeled : styles.measured}>
            {report ? t.example : t.measured}
          </span>
          <h2>{example?.name ?? t.across}</h2>
          <p>{example?.summary ?? t.scope}</p>
          {report ? <p>{t.explain}</p> : <a href="#reporting-method">{t.method}</a>}
        </div>
        <div className={styles.body}>
          <Metrics t={t} values={report?.pairs ?? observed} />
          <div className={styles.columns}>
            {!evidenceOnly && <AreaChart t={t} rows={report?.areas ?? modeledAreas} />}
            <Milestones t={t} rows={report?.wk ?? weeks} modeled={!!report} />
            {evidenceOnly && <Method t={t} />}
          </div>
          {!evidenceOnly && !report && <Method t={t} />}
        </div>
      </section>
    </div>
  );
}
