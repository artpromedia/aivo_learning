/**
 * Client entry for the auth server actions. The implementations live in
 * actions.server.ts and execute on the API server through the server-action
 * bridge (POST /api/server-actions/<name>); nothing here mints a session.
 */
import { callServerAction } from "@/next-compat/server-action";
import type * as Server from "./actions.server";

export type {
  SignInMfaChallenge,
  VerifyMfaFailure,
  StartWebauthnMfaResult,
  VerifyWebauthnMfaFailure,
  ResendMfaActionResult,
} from "./actions.server";

type Fn<K extends keyof typeof Server> = (typeof Server)[K];

function bridge<K extends keyof typeof Server>(name: K): Fn<K> {
  return ((...args: unknown[]) => callServerAction(name as string, args)) as unknown as Fn<K>;
}

export const signInWithRole = bridge("signInWithRole");
export const verifyMfaAction = bridge("verifyMfaAction");
export const startWebauthnMfaAction = bridge("startWebauthnMfaAction");
export const verifyWebauthnMfaAction = bridge("verifyWebauthnMfaAction");
export const resendMfaAction = bridge("resendMfaAction");
export const acceptInviteWithPassword = bridge("acceptInviteWithPassword");
export const signInLearner = bridge("signInLearner");
export const signOutAction = bridge("signOutAction");
