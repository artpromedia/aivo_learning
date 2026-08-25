/**
 * "Download your records" — the ONE real family download that exists on the
 * canonical plane: `GET /api/iep/learners/:learnerId/export/parent-package`
 * (services/iep-svc/src/routes/exports.ts), guardian-gated
 * (`requireGuardianOnLearner`) and reached through the same
 * `/api/iep-canonical` BFF proxy as every other canonical call. The server
 * audits the export and answers a JSON records file — there is no
 * accessible-PDF export on this plane (explicitly out of scope in
 * exports.ts), so the UI never promises a PDF.
 */
import { apiUrl, authHeaders } from "@/lib/api/wire/base";

export async function downloadParentPackage(learnerId: string): Promise<boolean> {
  try {
    const res = await fetch(
      apiUrl(`/api/iep-canonical/learners/${encodeURIComponent(learnerId)}/export/parent-package`),
      { headers: { accept: "application/json", ...authHeaders() } },
    );
    if (!res.ok) return false;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `iep-records-${learnerId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return true;
  } catch {
    return false;
  }
}
