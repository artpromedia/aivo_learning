import { callServerLoader } from "@/next-compat/server-action";
type Svc = typeof import("@/server/services/family/access");
/** Parent->learner access is decided by the server for the session user. */
export const resolveParentLearnerAccess = ((_user: unknown, learnerId: string) =>
  callServerLoader("resolveParentLearnerAccess", { learnerId })) as unknown as Svc["resolveParentLearnerAccess"];
