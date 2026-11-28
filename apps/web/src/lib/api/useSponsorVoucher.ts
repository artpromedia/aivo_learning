import { useRef, useState } from "react";
import { viaServiceWrite } from "./wire/transport";

type Receipt = { status: "redeemed"; sponsorName: string; planId: string; learnerId: string } |
  { status: "waitlisted"; sponsorName: string; position: number };

export function useSponsorVoucher(learnerId: string, refresh: () => void, initialCode = "") {
  const [code, setCode] = useState(initialCode);
  const [required, setRequired] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [attested, setAttested] = useState(false);
  const [receipt, setReceipt] = useState<Receipt>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  function edit(value: string) {
    setCode(value); setRequired(false); setPrompt(""); setAttested(false); setFailed(false); setReceipt(undefined);
  }
  async function redeem() {
    if (pending.current || !code.trim() || (required && !attested) || receipt) return;
    pending.current = true;
    setBusy(true); setFailed(false);
    try {
      const result = await viaServiceWrite<Receipt, Receipt>("billing", "/api/billing/sponsors/vouchers/redeem",
        { method: "POST", body: { learnerId, code: code.trim(), eligibilityAttested: required && attested } },
        wire => wire, async () => ({ status: "error", error: { code: "unavailable", message: "Billing unavailable" } }));
      const data = result.data;
      if (result.status === "success" && data?.sponsorName &&
        ((data.status === "redeemed" && data.learnerId === learnerId && data.planId) ||
         (data.status === "waitlisted" && Number.isInteger(data.position)))) {
        setReceipt(data);
        if (data.status === "redeemed") refresh();
      } else if (result.error?.details?.code === "eligibility_attestation_required") {
        setRequired(true);
        setPrompt(typeof result.error.details.eligibilityPrompt === "string" ? result.error.details.eligibilityPrompt : "");
      } else setFailed(true);
    } catch { setFailed(true); }
    finally { pending.current = false; setBusy(false); }
  }
  return { code, edit, required, prompt, attested, setAttested, receipt, failed, busy, redeem };
}
