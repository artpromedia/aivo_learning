"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import * as api from "@/lib/api";

export default function IepInputRequestClient({ requestId }: { requestId: string }) {
  const search = useSearchParams();
  const learnerId = search.get("learner");
  const [requests, setRequests] = React.useState<api.TaskRequestRecord[] | null>(null);
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const submitted = React.useRef(false);

  const load = React.useCallback(async () => {
    const result = await api.listTaskRequests("received");
    setRequests(result.status === "success" ? (result.data ?? []) : []);
    if (result.status !== "success") setMessage("This request could not be read.");
  }, []);
  React.useEffect(() => { void load(); }, [load]);

  const request = requests?.find((item) => String(item.id) === requestId && (!learnerId || item.learnerId === learnerId));
  if (requests === null) return <p>Loading request…</p>;
  if (!request) return <p role="alert">This exact IEP request is unavailable. No other request was opened.</p>;
  if (request.status === "WITHDRAWN" || request.status === "EXPIRED") return <p>{`This request is ${request.status.toLowerCase()}.`}</p>;
  if (request.status === "COMPLETED") return <p role="status">This request is complete.</p>;

  const submit = async () => {
    if (busy || submitted.current) return;
    submitted.current = true;
    setBusy(true);
    const saved = await api.contributeToIep(request.learnerId);
    if (saved.status !== "success") {
      setMessage("Your input could not be saved. Please try again.");
    } else if (!saved.data?.goalId) {
      setMessage("Your input was saved, but we couldn't mark this request complete yet. It stays in your tasks.");
    } else {
      const completed = await api.completeTaskRequest(request.id, { kind: "iep_goal", id: saved.data.goalId });
      setMessage(completed.status === "success" ? "Your input was saved and this request is complete." : "Your input was saved, but we couldn't mark this request complete yet. It stays in your tasks.");
      await load();
    }
    submitted.current = false;
    setBusy(false);
  };

  return (
    <section className="mx-auto max-w-xl space-y-4">
      <h1 className="font-heading text-2xl font-bold">IEP input request</h1>
      <p className="text-sm text-muted">{request.note ?? "Please add your IEP input for this learner."}</p>
      {message && <p role="status" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">{message}</p>}
      <button type="button" disabled={busy} onClick={() => void submit()} className="rounded bg-primary px-4 py-2 font-bold text-white disabled:opacity-50">
        {busy ? "Saving…" : "Save IEP input"}
      </button>
    </section>
  );
}
