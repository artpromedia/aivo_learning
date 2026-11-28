import type { Result } from "../contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export interface MessageRecipient {
  userId: string;
  name: string;
  role: "guardian" | "teacher" | "therapist" | "caregiver";
}

function unavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({ status: "error", error: { code: "COMMS_UNAVAILABLE", message: "Messaging unavailable", ref: "AIVO-COMMS" } });
}

export function listParentMessageRecipients(learnerId: string) {
  return viaService<{ recipients: MessageRecipient[] }, MessageRecipient[]>(
    "comms", `/api/comms/learners/${encodeURIComponent(learnerId)}/recipients`,
    (wire) => wire.recipients, unavailable,
  );
}

export function startParentMessage(learnerId: string, recipient: string, subject: string, body: string, operationKey: string) {
  return viaServiceWrite<{ threadId: string }, string>(
    "comms", `/api/comms/learners/${encodeURIComponent(learnerId)}/threads`,
    { method: "POST", body: { participantUserIds: [recipient], subject, body, operationKey } },
    (wire) => wire.threadId, unavailable,
  );
}
