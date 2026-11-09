export declare const COLLAB_EMAIL_TAG: string;
export declare const COLLAB_PASSWORD_SUFFIX: string;

export declare function canonicalEmail(value: string | null | undefined): string;
export declare function deriveCollabEmail(parentEmail: string | null | undefined): string;
export declare function deriveCollabPassword(parentPassword: string | null | undefined): string;

export type CollabCredentialsResolution =
  | { ok: true; email: string; password: string; source: string }
  | { ok: false; error: string; source: string | null };

export declare function resolveCollabCredentials(
  env?: Record<string, string | undefined>,
  platform?: string | null,
): CollabCredentialsResolution;

export declare function collabEnv(credentials: { email: string; password: string }): {
  E2E_STAGING_COLLAB_EMAIL: string;
  E2E_STAGING_COLLAB_PASSWORD: string;
  MAESTRO_COLLAB_EMAIL: string;
  MAESTRO_COLLAB_PASSWORD: string;
};
