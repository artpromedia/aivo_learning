/**
 * Clerk is NOT provisioned in this deployment (auth mode = legacy). These
 * stand-ins keep the Clerk-only screens compiling; they never report a
 * signed-in identity and every action fails closed.
 */
import * as React from "react";

const disabled = () => Promise.reject(new Error("Clerk authentication is not enabled for this deployment"));

export function ClerkProvider({ children }: { children?: React.ReactNode; [k: string]: unknown }) {
  return <>{children}</>;
}

export function useAuth() {
  return {
    isLoaded: false as boolean,
    isSignedIn: false as boolean | undefined,
    userId: null as string | null,
    sessionId: null as string | null,
    orgId: null as string | null,
    getToken: async (_o?: unknown) => null as string | null,
    signOut: disabled,
  };
}

export function useUser() {
  return { isLoaded: false as boolean, isSignedIn: false as boolean | undefined, user: null as any };
}

export function useClerk(): any {
  return {
    loaded: false,
    session: null,
    user: null,
    signOut: disabled,
    setActive: disabled,
    handleRedirectCallback: disabled,
    authenticateWithRedirect: disabled,
  };
}

export function useSignIn(): any {
  return { isLoaded: false, signIn: undefined, setActive: undefined };
}

export function useSignUp(): any {
  return { isLoaded: false, signUp: undefined, setActive: undefined };
}

export function isClerkAPIResponseError(_e: unknown): _e is { errors: Array<{ code: string; message: string; longMessage?: string }> } {
  return false;
}

export type EmailCodeFactor = { strategy: "email_code"; emailAddressId: string; safeIdentifier?: string };
export type PhoneCodeFactor = { strategy: "phone_code"; phoneNumberId: string; safeIdentifier?: string };

export function clerkMiddleware(): never {
  throw new Error("clerkMiddleware is server-only");
}
export async function auth(): Promise<{ userId: null; sessionId: null; getToken: () => Promise<null> }> {
  return { userId: null, sessionId: null, getToken: async () => null };
}
