import * as React from "react";
import type { ChronoKind, Display, Translate } from "./types";

const card = "min-w-0 space-y-2 rounded-lg border border-ink/20 bg-surface p-4";
interface Props { display: Display; t: Translate; task?: boolean }
function Notes({ display }: Props) { return <div className="space-y-2">{display.notes.map((note, index) => <p key={index} className="whitespace-pre-wrap break-words">{note}</p>)}</div>; }
function Rows({ display, ordered = false }: Props & { ordered?: boolean }) {
  const entries = display.rows.map((row, index) => <li key={index} className={card}><p className="font-bold">{row.label}</p>{row.detail && <p className="break-words">{row.detail}</p>}</li>);
  return ordered ? <ol className="list-inside list-decimal space-y-2">{entries}</ol> : <ul className="space-y-2">{entries}</ul>;
}
function Sources({ display, t }: Props) {
  return <div className="grid min-w-0 gap-4">{display.sources.map((source, index) => <article key={index} className={card}>
    <h4 className="font-bold">{source.title}</h4>
    {!!source.byline && <p>{source.byline}</p>}{source.provenance && <p>{source.provenance}</p>}{!!source.citation && <><p className="font-semibold">{t("provenance")}</p><p className="break-words">{source.citation}</p></>}
    <p className="font-semibold">{t("original")}</p><blockquote className="whitespace-pre-wrap break-words border-l-4 border-ink/20 pl-3" data-testid="chrono-original">{source.original}</blockquote>
    {source.supportedReading && <aside className="space-y-1 border-t border-ink/20 pt-3"><h5 className="font-bold">{t("supportedReading")}</h5><p className="whitespace-pre-wrap break-words">{source.supportedReading}</p></aside>}
    {source.bridge && <aside className="space-y-1 border-t border-ink/20 pt-3"><h5 className="font-bold">{t("bridge")}</h5><p>{source.bridge}</p></aside>}
  </article>)}</div>;
}
function TimelineView({ display, t }: Props) {
  return <div className="grid min-w-0 gap-3">{display.lanes.map((lane, index) => <section key={index} className={card}>
    <h4 className="font-bold">{lane.label}</h4><div role="region" aria-label={lane.label} tabIndex={0} className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
      <ol className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">{lane.events.map((event, at) => <li key={at} className="min-w-0 flex-1 rounded-lg border border-ink/20 p-3"><p className="font-bold">{event.label}</p><p>{event.date}</p>{event.status && <p>{event.status}</p>}</li>)}</ol>
    </div>
  </section>)}<Notes display={display} t={t} /></div>;
}
function SourceView(props: Props) { return <><Sources {...props} /><Notes {...props} /></>; }
function CauseView(props: Props) { return <section aria-label={props.t("causeDiagram")} className="space-y-3"><Rows {...props} ordered /><Notes {...props} /></section>; }
function MapView({ display, t }: Props) {
  const id = React.useId();
  const map = display.map;
  if (!map) return <p>{t("unavailable")}</p>;
  return <section className="space-y-3" aria-label={t("map")}>
    <p>{map.north}. {map.scale}</p>
    <svg viewBox="-12 -12 124 124" className="block h-auto w-full text-ink" role="img" aria-labelledby={`${id}-title ${id}-desc`}>
      <title id={`${id}-title`}>{display.title}</title><desc id={`${id}-desc`}>{t("mapHelp")}</desc>
      <defs><marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" /></marker></defs>
      <rect x="0" y="0" width="100" height="100" fill="none" stroke="currentColor" strokeWidth="0.4" />
      {map.routes.map((route, index) => <line key={index} x1={route.x1} y1={route.y1} x2={route.x2} y2={route.y2} stroke="currentColor" strokeWidth="0.5" markerEnd={`url(#${id}-arrow)`}><title>{route.label}</title></line>)}
      {map.points.map((point, index) => <g key={index} aria-label={point.label}><text x={point.x} y={point.y} textAnchor="middle" fontSize="6" fill="currentColor">{point.glyph}</text><text x={point.x} y={point.y} dy="6" textAnchor="middle" fontSize="4" fill="currentColor">{point.marker}</text></g>)}
    </svg>
    <h4 className="font-bold">{t("key")}</h4><ul className="flex flex-wrap gap-3">{map.key.map((entry, index) => <li key={index}><span aria-hidden="true">{entry.glyph} </span>{entry.label}</li>)}</ul>
    <h4 className="font-bold">{t("textMap")}</h4><ol className="list-inside list-decimal space-y-1">{map.points.map((point, index) => <li key={index}>{point.label}: {point.symbolLabel}. {point.positionLabel}</li>)}</ol>
    <Rows display={display} t={t} /><Notes display={display} t={t} />
  </section>;
}
function CivicView(props: Props) { return <section aria-label={props.t("process")} className="space-y-3"><Rows {...props} ordered /><Sources {...props} /><Notes {...props} /></section>; }
function EconomicView({ display, t, task }: Props) { return <section aria-label={t("economy")} className="min-w-0 space-y-3"><table aria-label={t("economy")} className="w-full table-fixed border-collapse text-start">{!task && <caption className="mb-2 text-start font-bold">{display.title}</caption>}<thead><tr><th scope="col" className="border border-ink/20 p-2 text-start">{t("item")}</th><th scope="col" className="border border-ink/20 p-2 text-start">{t("detail")}</th></tr></thead><tbody>{display.rows.map((row, index) => <tr key={index}><th scope="row" className="break-words border border-ink/20 p-2 text-start font-semibold">{row.label}</th><td className="whitespace-pre-wrap break-words border border-ink/20 p-2 align-top">{row.detail}</td></tr>)}</tbody></table><Notes display={display} t={t} /></section>; }
function ClaimView(props: Props) { return <section aria-label={props.t("claims")} className="space-y-3"><Sources {...props} /><Notes {...props} /></section>; }

const views = { "chrono-timeline": TimelineView, "chrono-source-inquiry": SourceView, "chrono-cause-consequence": CauseView, "chrono-place-map": MapView, "chrono-civic-process": CivicView, "chrono-economic-choice": EconomicView, "chrono-claim-check": ClaimView };
export function ChronoView({ kind, display, t, task }: Props & { kind: ChronoKind }) {
  const View = views[kind];
  return <div className="min-w-0 space-y-3 break-words" data-testid={`chrono-view-${kind}`}>{!task && kind !== "chrono-source-inquiry" && <h3 className="font-bold">{display.title}</h3>}{display.context && <p>{display.context}</p>}<View display={display} t={t} task={task} /></div>;
}
