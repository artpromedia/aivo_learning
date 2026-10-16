import type { AdjudicationInput } from "@/lib/platform-api/corrections";

export function AdjudicationForm({
  total,
  delivered,
  authoritativeRefs,
  busy,
  onSubmit,
}: {
  total: number;
  delivered: number;
  authoritativeRefs: Record<string, unknown>;
  busy: boolean;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <section className="rounded-2xl border border-plane-200 bg-white p-5 shadow-sm">
      <h3 className="font-heading text-lg font-semibold text-ink">
        Evidence adjudications
      </h3>
      <p className="mt-1 text-sm text-slate-500">
        {total} recorded · {delivered} delivered. Authoritative references
        remain server-validated.
      </p>
      <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={onSubmit}>
        <label className="grid gap-1 text-sm font-semibold">
          Learner ID
          <input
            required
            name="learnerId"
            className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Evidence kind
          <select
            name="evidenceKind"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          >
            <option>mastery_observation</option>
            <option>intake_batch</option>
            <option>lesson_session_item</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Evidence reference
          <input
            required
            name="evidenceRef"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Decision
          <select
            name="adjudication"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          >
            <option>retract</option>
            <option>correct</option>
            <option>annotate</option>
            <option>uphold</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Corrected score (for correct)
          <select
            name="correct"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          >
            <option value="">Not set</option>
            <option value="true">Correct</option>
            <option value="false">Incorrect</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
          Authoritative references (JSON)
          <textarea
            name="authoritativeRefs"
            defaultValue={JSON.stringify(authoritativeRefs)}
            rows={2}
            className="rounded-lg border border-plane-300 px-3 py-2 font-mono text-xs font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">
          Reason
          <input
            required
            name="reason"
            className="rounded-lg border border-plane-300 px-3 py-2 font-normal"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="min-h-10 rounded-lg bg-aivo-primary px-4 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2"
        >
          Record adjudication
        </button>
      </form>
    </section>
  );
}
