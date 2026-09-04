export default function LearnerTodayLoading() {
  return (
    <div className="mx-auto max-w-4xl motion-safe:animate-pulse" aria-hidden>
      <div className="h-9 w-72 rounded-full bg-slate-200/70" />
      <div className="mt-6 flex flex-col gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-[92px] rounded-3xl border border-slate-100 bg-white" />)}
      </div>
    </div>
  );
}
