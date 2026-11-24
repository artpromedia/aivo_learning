import * as React from "react";
import { SignedInAdultInvitation as SignedInAdultInvitationImpl } from "../adultJourney/SignedInAdultInvitation";

export interface SignedInAdultInvitationScreenProps {
  token: string;
  webHref: string;
  revision?: string;
  onClose: () => void;
}

export function SignedInAdultInvitation({
  token,
  webHref,
  revision,
  onClose,
}: SignedInAdultInvitationScreenProps) {
  return (
    <SignedInAdultInvitationImpl
      token={token}
      webHref={webHref}
      revision={revision}
      onClose={onClose}
    />
  );
}
