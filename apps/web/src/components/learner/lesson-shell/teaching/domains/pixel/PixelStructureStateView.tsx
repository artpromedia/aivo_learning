import * as React from "react";
import { useTranslations } from "next-intl";

export interface PixelStructureSnapshot {
  lists: { name: string; storage: string; cells: { index: number; value: string }[] }[];
  dictionary: { key: string; value: string }[];
  output: string | null;
  bitRows: { bit: number; place: number; contribution: number }[];
}
export interface PixelStructureState {
  structure: "store";
  derived: {
    snapshot: PixelStructureSnapshot;
    operations: { notation: string; current: boolean }[];
    trace: { notation: string; state: PixelStructureSnapshot }[];
    bitInputs: { bit: number; place: number }[];
    codebooks: { symbol: string; bits: string; value: number }[][];
  };
}
export function PixelStructureStateView({ state }: { state: PixelStructureState }) {
  const s = useTranslations("learner.lesson.teaching.domains.pixel"), d = state.derived, bits: { bit: number; place: number; contribution?: number }[] = d.snapshot.bitRows.length ? d.snapshot.bitRows : d.bitInputs;
  const contents = (snapshot: PixelStructureSnapshot) => <>{snapshot.lists.map(list => <div key={list.name}><code>{list.name} → {list.storage}: [{list.cells.map(c => c.value).join(", ")}]</code></div>)}{snapshot.dictionary.map(e => <div key={e.key}><code>{e.key}: {e.value}</code></div>)}</>;
  return <div className="min-w-0 space-y-3" data-testid="pixel-structure-state">
    <h4 className="font-bold">{s("program")}</h4><ol>{d.operations.map((op, i) => <li key={i} aria-current={op.current ? "step" : undefined} className={op.current ? "rounded-ds-md border border-current p-2" : "p-2"}><code className="whitespace-pre-wrap break-words">{op.notation}</code></li>)}</ol>
    <section data-testid="pixel-structure-memory"><h4 className="font-bold">{s("memory")}</h4>{d.snapshot.lists.map(list => <div key={list.name} className="my-2 rounded-ds-md border border-current p-2"><code>{list.name} → {list.storage}</code><ul className="flex flex-wrap gap-2">{list.cells.map(cell => <li key={cell.index} className="rounded-ds-md border border-current p-2"><span>{s("index")}: {cell.index}</span><br /><code className="break-words">{cell.value}</code></li>)}</ul>{!list.cells.length && <code>[]</code>}</div>)}</section>
    {d.snapshot.dictionary.length > 0 && <table className="w-full table-fixed text-left text-sm"><caption>{s("dictionary")}</caption><thead><tr><th>{s("dictionaryKey")}</th><th>{s("storedValue")}</th></tr></thead><tbody>{d.snapshot.dictionary.map(e => <tr key={e.key}><td className="break-words"><code>{e.key}</code></td><td className="break-words"><code>{e.value}</code></td></tr>)}</tbody></table>}
    {bits.length > 0 && <table className="w-full table-fixed text-left text-sm" data-testid="pixel-structure-bits"><caption>{s("bitPlaces")}</caption><thead><tr><th>{s("bit")}</th><th>{s("place")}</th><th>{s("contribution")}</th></tr></thead><tbody>{bits.map((row, i) => <tr key={i}><td>{row.bit}</td><td>{row.place}</td><td>{row.contribution ?? "·"}</td></tr>)}</tbody></table>}
    {d.codebooks.length > 0 && <section data-testid="pixel-structure-codebooks"><h4 className="font-bold">{s("codebooks")}</h4>{d.codebooks.map((book, i) => <table key={i} className="w-full table-fixed text-left text-sm"><thead><tr><th>{s("symbol")}</th><th>{s("bit")}</th><th>{s("storedValue")}</th></tr></thead><tbody>{book.map(e => <tr key={e.symbol}><td>{e.symbol}</td><td><code>{e.bits}</code></td><td>{e.value}</td></tr>)}</tbody></table>)}</section>}
    <section><h4 className="font-bold">{s("console")}</h4><pre className="whitespace-pre-wrap break-words" data-testid="pixel-structure-output">{d.snapshot.output ?? ""}</pre></section>
    <section data-testid="pixel-structure-trace"><h4 className="font-bold">{s("trace")}</h4>{d.trace.map((row, i) => <div key={i} className="my-2 break-words rounded-ds-md border border-current p-2"><code>{row.notation}</code>{contents(row.state)}<p>{s("console")}: <code>{row.state.output ?? "·"}</code></p></div>)}</section>
  </div>;
}
