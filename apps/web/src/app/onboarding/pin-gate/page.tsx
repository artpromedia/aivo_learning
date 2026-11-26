import { accessEntryEnabled } from "@/lib/auth/access-entry";
import { PinGate } from "./PinGate";

export default function PinGatePage() {
  return <PinGate accessV2={accessEntryEnabled()} />;
}
