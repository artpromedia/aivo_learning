import { callServerLoader } from "@/next-compat/server-action";
/** Speech-capture consent for the SIGNED-IN user (identity from the session). */
export async function hasSpeechCaptureConsent(_db: unknown, _tenantId?: string, _userId?: string): Promise<boolean> {
  return callServerLoader<boolean>("hasSpeechCaptureConsent");
}
