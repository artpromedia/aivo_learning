export type LaunchArea = "district" | "school" | "teacher";

export const launchScreens = {
  DA1: { area: "district", title: "Accept district access", description: "Confirm your identity before accepting this district role." },
  DA2: { area: "district", title: "District setup", description: "Follow the outstanding steps through to the first learner start." },
  DA3: { area: "district", title: "Sign-in and policies", description: "Set the rules schools will inherit." },
  DA4: { area: "district", title: "Schools and invitations", description: "Create a school and invite its administrator with a school-scoped role." },
  DA5: { area: "district", title: "People and licenses", description: "Review licensed capacity and current access." },
  DA6: { area: "district", title: "District insights", description: "District adoption, learner work and progress in one view." },
  DA7: { area: "district", title: "Continuity and renewal", description: "Manage ownership, renewal and the end of service." },
  DA8: { area: "district", title: "Board report", description: "Review the district summary before sharing it with your board." },
  SA1: { area: "school", title: "School setup", description: "Accept your school assignment, then confirm the school details." },
  SA2: { area: "school", title: "Provision teachers", description: "Invite teachers to this school and review the result." },
  SA3: { area: "school", title: "Classes and roster", description: "Check the roster before publishing class assignments." },
  SA4: { area: "school", title: "School insights", description: "Review outcomes for the school you administer." },
  T1: { area: "teacher", title: "Accept teaching access", description: "Sign in with the address bound to the school invitation." },
  T2: { area: "teacher", title: "Get class ready", description: "Confirm your assignment and the learners in your class." },
  T3: { area: "teacher", title: "Learner setup", description: "Check the prerequisites for learners to begin discovery." },
} as const;

export type LaunchScreen = keyof typeof launchScreens;

export const launchAreaPaths = {
  district: "/admin/district/launch",
  school: "/admin/school/launch",
  teacher: "/teacher/launch",
} as const;

export const launchAreaLabels = {
  district: "District administration",
  school: "School administration",
  teacher: "Class setup",
} as const;

export const launchMenu: Record<LaunchArea, readonly LaunchScreen[]> = {
  district: ["DA2", "DA3", "DA4", "DA5", "DA6", "DA8", "DA7", "DA1"],
  school: ["SA1", "SA2", "SA3", "SA4"],
  teacher: ["T1", "T2", "T3"],
};

export function resolveLaunchScreen(area: LaunchArea, slug: string): LaunchScreen | null {
  return launchMenu[area].find((id) => id.toLowerCase() === slug) ?? null;
}

export function launchHref(id: LaunchScreen, context?: {school?: string; classId?: string; learnerId?: string}): string {
  const area = launchScreens[id].area;
  const path = launchAreaPaths[area] + "/" + id.toLowerCase();
  const query = new URLSearchParams();
  if (area === "school" && context?.school) query.set("school", context.school);
  if (area === "teacher" && context?.classId) query.set("classId", context.classId);
  if (id === "T3" && context?.learnerId) query.set("learnerId", context.learnerId);
  return query.size ? path + "?" + query.toString() : path;
}
