import type { PilotStatusRow } from "./types";

export const PILOT_FIXTURES: PilotStatusRow[] = [
  { tenantId: "t_pilot_001", districtName: "Northgate USD (pilot)", plan: "enterprise", tier: "enterprise", seatLimit: 250, seatsUsed: 138, seatsRemaining: 112, parentsOnboarded: 96, therapistsOnboarded: 4, learnersCreated: 138, couponCode: "PILOT-NORTHGATE", redemptions: 1, expiresAt: "2026-09-01T00:00:00Z", status: "active" },
  { tenantId: "t_pilot_002", districtName: "Riverside Charter (pilot)", plan: "enterprise", tier: "enterprise", seatLimit: 500, seatsUsed: 412, seatsRemaining: 88, parentsOnboarded: 301, therapistsOnboarded: 9, learnersCreated: 412, couponCode: "PILOT-RIVERSIDE", redemptions: 1, expiresAt: "2026-07-12T00:00:00Z", status: "active" },
  { tenantId: "t_pilot_003", districtName: "Lakeside Foundation (sponsorship)", plan: "enterprise", tier: "enterprise", seatLimit: 120, seatsUsed: 0, seatsRemaining: 120, parentsOnboarded: 0, therapistsOnboarded: 0, learnersCreated: 0, couponCode: "PILOT-LAKESIDE", redemptions: 1, expiresAt: "2026-06-20T00:00:00Z", status: "expired" },
];

export function getPilotFixture(tenantId: string): PilotStatusRow | null {
  return PILOT_FIXTURES.find((pilot) => pilot.tenantId === tenantId) ?? null;
}
