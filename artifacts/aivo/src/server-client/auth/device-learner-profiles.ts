/** Device learner tiles via the existing GET /api/auth/learner-profiles. */
export interface DeviceLearnerProfile {
  id: string;
  name: string;
  initials: string;
  [k: string]: unknown;
}
export async function resolveDeviceProfiles(_db?: unknown): Promise<{ profiles: DeviceLearnerProfile[]; liveIds: string[] }> {
  const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/auth/learner-profiles`, {
    credentials: "include",
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`learner-profiles ${res.status}`);
  const body = (await res.json()) as { data?: DeviceLearnerProfile[] };
  const profiles = body.data ?? [];
  return { profiles, liveIds: profiles.map((p) => p.id) };
}
