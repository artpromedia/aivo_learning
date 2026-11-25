"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, textError, type Row } from "./api";

export function useRead<T = Row>(path: string | null, version = 0) {
  const [value, setValue] = useState<{ key: string; data?: T; error?: string }>(
    { key: "" },
  );
  const key = String(version) + ":" + path;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<T>(path, "GET", undefined, undefined, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setValue({ key, data });
      },
      (e) => {
        if (!controller.signal.aborted) setValue({ key, error: textError(e) });
      },
    );
    return () => controller.abort();
  }, [key, path]);
  return value.key === key ? value : { key };
}
export function useAction() {
  const [status, setStatus] = useState({ busy: false, notice: "", error: "" }),
    working = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  async function run(fn: () => Promise<string | void>) {
    if (working.current) return;
    working.current = true;
    setStatus({ busy: true, notice: "", error: "" });
    try {
      const notice = await fn();
      if (live.current)
        setStatus({ busy: false, notice: notice || "", error: "" });
    } catch (e) {
      if (live.current)
        setStatus({ busy: false, notice: "", error: textError(e) });
    } finally {
      working.current = false;
    }
  }
  return { ...status, run };
}
export function Feedback({
  value,
}: {
  value: { busy: boolean; notice: string; error: string };
}) {
  return (
    <>
      {value.busy && <p role="status">Working…</p>}
      {value.notice && (
        <p className="wf-success" role="status">
          {value.notice}
        </p>
      )}
      {value.error && (
        <p role="alert" className="wf-error">
          {value.error}
        </p>
      )}
    </>
  );
}
export function Loading({ error }: { error?: string }) {
  return (
    <p
      className={error ? "wf-error" : "wf-empty"}
      role={error ? "alert" : "status"}
    >
      {error || "Loading records…"}
    </p>
  );
}
export function Table({
  head,
  children,
  empty,
}: {
  head: string[];
  children: ReactNode[];
  empty?: string;
}) {
  return children.length ? (
    <div className="wf-scroll" tabIndex={0} aria-label={head[0] + " table"}>
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  ) : (
    <p className="wf-empty">{empty || "No records in this assignment."}</p>
  );
}
export function Fields({ obj }: { obj: Row }) {
  return (
    <dl className="wf-details">
      {Object.entries(obj)
        .filter(([, v]) => v != null)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{k.replace(/([A-Z])/g, " $1").replaceAll("_", " ")}</dt>
            <dd>{Array.isArray(v) ? v.join(", ") : String(v)}</dd>
          </div>
        ))}
    </dl>
  );
}
export const time = (s: string | number) => new Date(s).toLocaleString();
export const short = (s: string) =>
  s.length > 16 ? s.slice(0, 8) + "…" + s.slice(-4) : s;
export function Field({
  title,
  name,
  type = "text",
  value,
}: {
  title: string;
  name: string;
  type?: string;
  value?: string;
}) {
  return (
    <label>
      {title}
      <input name={name} type={type} required defaultValue={value} />
    </label>
  );
}
export const strings = (form: HTMLFormElement) =>
  Object.fromEntries(
    Array.from(new FormData(form), ([k, v]) => [k, String(v)]),
  );
