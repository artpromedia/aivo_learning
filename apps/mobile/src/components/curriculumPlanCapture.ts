import * as ImagePicker from "expo-image-picker";

/**
 * Camera capture for a weekly-plan photo (handoff 5e, "Take a clearer
 * photo"). Uses expo-image-picker — the same dependency and permission flow
 * as Homework — so the action is a real capture path, never a dead button.
 *
 * Every outcome is typed: a denied permission and a cancelled capture are
 * not failures, and none of them invents a file.
 */
export type PlanPhotoCapture =
  | { status: "captured"; contentBase64: string; contentType: string; filename: string }
  | { status: "denied" }
  | { status: "cancelled" }
  | { status: "failed" };

const EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/heic": "heic",
  "image/webp": "webp",
};

export async function capturePlanPhoto(subject: string): Promise<PlanPhotoCapture> {
  try {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: "denied" };
    const result = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.7 });
    if (result.canceled) return { status: "cancelled" };
    const asset = result.assets?.[0];
    if (!asset?.base64) return { status: "failed" };
    const contentType = asset.mimeType ?? "image/jpeg";
    const safeSubject = subject.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "plan";
    return {
      status: "captured",
      contentBase64: asset.base64,
      contentType,
      // A neutral, generated name: the server never reads a file name as
      // curriculum content, and this one carries none.
      filename: `weekly-plan-${safeSubject}.${EXTENSION[contentType] ?? "jpg"}`,
    };
  } catch {
    return { status: "failed" };
  }
}
