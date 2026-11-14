import type { Metadata } from "next";
import { getValidatedCaseStudyPayload } from "@aivo/case-study-kit/payload";
import { ConsolePilotMonitorClient } from "./ConsolePilotMonitorClient";

export const metadata: Metadata = {
  title: "Pilot Monitor & Virtual Brain Calibration Sandbox",
  description:
    "Interactive 46-second Educator/Parent Micro-Check-In workbench and de-identified Before/After Case Card inspector.",
};

export default function ConsolePilotMonitorPage() {
  const payload = getValidatedCaseStudyPayload();
  return <ConsolePilotMonitorClient payload={payload} />;
}
