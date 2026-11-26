import type { Session } from "./staging-fixture-controller-core.mts";
import type { FamilyJourneyRequest } from "./device-family-invitation.mts";

export interface DeviceIssuerHolder {
  userId: string;
  tenantId: string;
  role: string;
  deactivated: boolean;
}

interface Context {
  learnerId: string;
  learnerName: string;
  source: string;
  role: string;
  active: boolean;
  verifiedParent: boolean;
  membershipId: string;
}

interface IssuerIO {
  journey: FamilyJourneyRequest;
  holders(email: string): Promise<DeviceIssuerHolder[]>;
  seedAccount(input: { email: string; password: string; name: string; role: "CAREGIVER"; verifyEmail: true }): Promise<{ userId: string }>;
  tokenSession(email: string, password: string): Promise<Session>;
  verifiedProfile(session: Session, email: string): Promise<boolean>;
}

const LEARNER_NAME = "E2E Device Invitation Learner";
const canonical = (s: string) => s.trim().toLowerCase();

async function readContexts(io: IssuerIO, session: Session) {
  const result = await io.journey<{ principalId: string; contexts: Context[]; hasEndedRelationships: boolean }>(session, "GET", "/contexts");
  if (result?.principalId !== session.userId || !Array.isArray(result.contexts)) {
    throw new Error("Invitation issuer context did not identify the signed-in principal.");
  }
  return result;
}

function verifiedParent(rows: Context[], select: (row: Context) => boolean) {
  const matching = rows.filter((row) => row?.source === "family" && row.role === "parent" &&
    row.active === true && row.verifiedParent === true && row.membershipId && row.learnerId && select(row));
  if (matching.length > 1) throw new Error("Multiple family-parent contexts match the invitation fixture.");
  return matching[0];
}

function authority(session: Session, row: Context) {
  return { session, source: "family" as const, learnerId: row.learnerId, membershipId: row.membershipId };
}

/** Mutations require the caller's exclusive invitation lease. Never onboard a new learner on the shared primary. */
export async function ensureDeviceInvitationIssuer(input: {
  primary: Session;
  collaborationLearnerId: string;
  parentEmail: string;
  parentPassword: string;
  recipient: Session;
  recipientEmail: string;
  allowCreate: boolean;
}, io: IssuerIO) {
  const { primary, recipient, allowCreate } = input;
  if (!recipient.userId || !recipient.tenantId || !primary.userId || primary.userId === recipient.userId) {
    throw new Error("Device invitation requires distinct signed-in issuer and recipient accounts.");
  }
  if (primary.tenantId === recipient.tenantId && await io.verifiedProfile(primary, input.parentEmail)) {
    const available = await readContexts(io, primary);
    const owned = verifiedParent(available.contexts, (row) => row.learnerId === input.collaborationLearnerId);
    if (owned) return authority(primary, owned);
  }

  // seed-account provisions adults in the staging fixture tenant. The product
  // onboarding declaration below independently grants family-parent authority
  // over ONE new learner, regardless of the synthetic adult's sign-in role.
  const parentEmail = canonical(input.parentEmail);
  const at = parentEmail.lastIndexOf("@");
  if (at < 1 || at === parentEmail.length - 1 || !input.parentPassword) throw new Error("Invalid fixture issuer credentials.");
  const email = parentEmail.slice(0, at) + "+e2e-invite-issuer" + parentEmail.slice(at);
  if (email === canonical(input.recipientEmail)) throw new Error("The fixture issuer address aliases the invitation recipient.");
  const password = input.parentPassword + "Is8!";
  const holders = await io.holders(email);
  if (!Array.isArray(holders) || holders.length > 1) throw new Error("The dedicated fixture issuer lookup is ambiguous.");
  let expectedId: string;
  if (holders.length) {
    const existing = holders[0];
    if (existing.role !== "CAREGIVER" || existing.deactivated !== false || !existing.userId ||
        existing.userId === recipient.userId || existing.tenantId !== recipient.tenantId) {
      throw new Error("The dedicated fixture issuer is not an active, distinct adult in the recipient tenant.");
    }
    expectedId = existing.userId;
  } else {
    if (!allowCreate) throw new Error("The dedicated fixture issuer has not been provisioned.");
    const created = await io.seedAccount({ email, password, name: "E2E Device Invitation Issuer", role: "CAREGIVER", verifyEmail: true });
    expectedId = created.userId;
  }
  const issuer = await io.tokenSession(email, password);
  if (!expectedId || issuer.userId !== expectedId || issuer.userId === recipient.userId ||
      issuer.tenantId !== recipient.tenantId || !await io.verifiedProfile(issuer, email)) {
    throw new Error("The dedicated issuer must sign in with a verified address in the recipient tenant.");
  }
  const current = await readContexts(io, issuer);
  const owned = verifiedParent(current.contexts, (row) => row.learnerName === LEARNER_NAME);
  if (owned) return authority(issuer, owned);
  if (!allowCreate) throw new Error("The dedicated issuer has no verified family-parent membership for its learner.");
  const onboarding = await io.journey<{ state: string }>(issuer, "GET", "/onboarding");
  if (onboarding?.state !== "new" || current.contexts.length || current.hasEndedRelationships) {
    throw new Error("The dedicated issuer already has journey history without the required active family-parent context.");
  }
  const created = await io.journey<{ state: string; source: string; learnerId: string; membershipId: string }>(
    issuer, "POST", "/onboarding", { learnerName: LEARNER_NAME, declared: true },
  );
  const refreshed = await readContexts(io, issuer);
  const verified = verifiedParent(refreshed.contexts, (row) =>
    row.learnerId === created?.learnerId && row.membershipId === created?.membershipId && row.learnerName === LEARNER_NAME);
  if (created?.state !== "ready" || created.source !== "family" || !verified) {
    throw new Error("Onboarding did not establish the dedicated learner's verified family-parent membership.");
  }
  return authority(issuer, verified);
}
