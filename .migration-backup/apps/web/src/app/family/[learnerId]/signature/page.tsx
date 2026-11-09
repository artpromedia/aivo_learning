import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { FamilySignature } from "@/components/family-iep/decide/FamilySignature";

/**
 * W5 §6.10 — `/family/:learnerId/signature`: the guardian's OWN signature
 * line, bound to the server-served content hash. The viewer identity comes
 * from the SERVER session (like the W4 staff signatures page) so the client
 * can find only THEIR required line; signing authority is enforced
 * server-side on the capture call (`parent_guardian` → verified guardian
 * relationship).
 */
export default async function FamilySignaturePage({ params }: { params: Promise<{ learnerId: string }> }) {
  const { learnerId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/signin");
  if (user.role !== "parent") {
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied
          title="This area is for parents and guardians"
          body="Sign in as the learner's parent or guardian to see your signature line."
          actionLabel="Go home"
          actionHref="/"
        />
      </div>
    );
  }
  return <FamilySignature learnerId={learnerId} viewer={{ id: String(user.id), name: user.name }} />;
}
