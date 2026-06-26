import { ShieldAlert } from "lucide-react";

/**
 * Mandatory internal-use notice (§9). Always visible so an operator is never in
 * doubt that they are inside the internal control plane, not a customer app.
 */
export function InternalUseBanner() {
  return (
    <div className="flex items-center gap-2 bg-internal px-4 py-1.5 text-xs font-medium text-white">
      <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
      <span>
        AIVO INTERNAL CONTROL PLANE — authorized platform staff only. All actions are audited.
        Unauthorized access is prohibited.
      </span>
    </div>
  );
}
