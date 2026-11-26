import { createHash, randomUUID } from "node:crypto";
import type { Session } from "./staging-fixture-controller-core.mts";

export type FamilyJourneyRequest = <T>(
  session: Session, method: "GET" | "POST" | "DELETE", path: string, body?: unknown,
) => Promise<T>;

type TeamInvitation = { recordId: string; revision: string; issuerId: string; flow: string; recipientLabel: string; status: string };
type Member = { recordId: string; revision: string; memberPrincipalId: string; canRemove?: boolean; isVerifiedParent?: boolean; relationshipLabel: string };
interface Team {
  principalId: string;
  subject: { source: string; learnerId: string };
  invitations: TeamInvitation[];
  members: Member[];
}
interface Resolution {
  kind: string; recordId: string; revision: string; flow: string; link: string; verifiedRecipientId: string;
  subject: { source: string; learnerId: string }; scopes: { id: string }[]; durationLabel: string;
  activeMembership: { membershipId: string; role: string; principalId: string; verifiedParent: boolean } | null;
}

export async function deviceFamilyInvitation(
  request: FamilyJourneyRequest,
  source: { issuer: Session; learnerId: string },
  recipient: Session,
  email: string,
  mode: "rotate" | "observe" | "cleanup",
): Promise<{ id: string; token?: string } | null> {
  const { issuer, learnerId } = source;
  if (!issuer.userId || !recipient.userId || issuer.userId === recipient.userId || !learnerId) {
    throw new Error("device invitation requires distinct authenticated adults and a learner");
  }
  const path = "/learners/" + encodeURIComponent(learnerId);
  // A stable fixture label permits discovery after a canceled run. Before any
  // write, prove the actual recipient by resolving the record as that account.
  const label = "Mobile E2E caregiver " + createHash("sha256").update(recipient.userId).digest("hex").slice(0, 16);
  const team = await request<Team>(issuer, "GET", path + "/team?source=family");
  if (team.principalId !== issuer.userId || team.subject?.learnerId !== learnerId ||
      team.subject.source !== "family" || !Array.isArray(team.invitations) || !Array.isArray(team.members) ||
      !team.members.some(m => m.memberPrincipalId === issuer.userId && m.isVerifiedParent === true)) {
    throw new Error("device invitation requires active verified parent authority for this family learner");
  }
  const owned = team.invitations.filter(row => row.flow === "parent-caregiver" &&
    row.issuerId === issuer.userId && row.recipientLabel === label);
  const ownedPending = owned.filter(row => row.status === "pending");
  const activeRecipientMembers = new Set(team.members.filter(m => m.memberPrincipalId === recipient.userId).map(m => m.recordId));
  const resolve = async (id: string, revision: string, link: "active" | "consumed", token?: string) => {
    const receipt = await request<Resolution>(recipient, "POST", "/invitations/resolve",
      token ? { token } : { recordId: id });
    if (receipt.kind !== "family-invitation" || receipt.flow !== "parent-caregiver" || receipt.link !== link ||
        receipt.recordId !== id || receipt.revision !== revision || receipt.verifiedRecipientId !== recipient.userId ||
        receipt.subject?.learnerId !== learnerId || receipt.subject.source !== "family" ||
        receipt.scopes?.length !== 1 || receipt.scopes[0]?.id !== "progress" || receipt.durationLabel !== "30 days") {
      throw new Error("device invitation failed recipient, source, revision, or offered-access verification");
    }
    return receipt;
  };

  if (mode === "observe") {
    if (ownedPending.length !== 1 || activeRecipientMembers.size !== 0) {
      throw new Error("expected one unused device invitation and no active membership for its recipient");
    }
    const row = ownedPending[0]!;
    await resolve(row.recordId, row.revision, "active");
    return { id: row.recordId };
  }

  // Resolve only when an active membership actually needs cleanup. Untouched
  // accepted history grows between runs and is never itself deleted.
  for (const row of owned.filter(inv => inv.status === "accepted")) {
    if (activeRecipientMembers.size === 0) break;
    const receipt = await resolve(row.recordId, row.revision, "consumed");
    const grant = receipt.activeMembership;
    if (!grant) continue;
    const member = team.members.find(m => m.recordId === grant.membershipId);
    if (!member || grant.principalId !== recipient.userId || grant.role !== "caregiver" ||
        grant.verifiedParent !== false || member.memberPrincipalId !== recipient.userId ||
        member.isVerifiedParent !== false || member.canRemove !== true || member.relationshipLabel !== "Caregiver") {
      throw new Error("cannot prove the device invitation's accepted caregiver membership for cleanup");
    }
    await request(issuer, "DELETE", path + "/memberships/" + encodeURIComponent(member.recordId),
      { source: "family", revision: member.revision });
    activeRecipientMembers.delete(member.recordId);
  }
  if (mode === "rotate" && activeRecipientMembers.size !== 0) {
    throw new Error("device recipient already has a membership outside this fixture's invitation");
  }
  for (const row of ownedPending) {
    await resolve(row.recordId, row.revision, "active");
    await request(issuer, "POST", "/invitations/" + encodeURIComponent(row.recordId) + "/withdraw", { revision: row.revision });
  }
  if (mode === "cleanup") return null;
  const fresh = await request<{ receipt: string; recordId: string; revision: string; token: string }>(
    issuer, "POST", path + "/invitations",
    { source: "family", flow: "parent-caregiver", recipientEmail: email, recipientLabel: label,
      scopes: ["progress"], duration: "30-days", operationId: randomUUID() },
  );
  if (fresh.receipt !== "created" || !fresh.recordId || !fresh.revision || !fresh.token) {
    throw new Error("canonical device invitation issuance did not return a new private link");
  }
  // Rehearse exactly the native token resolution. The manifest only receives
  // the fingerprint after this succeeds. A retry can find an unexported row.
  await resolve(fresh.recordId, fresh.revision, "active", fresh.token);
  return { id: fresh.recordId, token: fresh.token };
}
