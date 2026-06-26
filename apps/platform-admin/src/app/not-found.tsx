/**
 * Non-disclosing 404 (§4). Reveals nothing about the platform plane — the same
 * page is shown for a wrong route, a denied host, or an unknown path.
 */
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-plane-50">
      <div className="text-center">
        <p className="text-sm text-slate-400">Not found</p>
      </div>
    </main>
  );
}
