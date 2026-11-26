import * as React from "react";
import type { IncomingInvitation } from "../adultJourney/links";
import { SignedInAdultInvitation as SignedInAdultInvitationImpl } from "../adultJourney/SignedInAdultInvitation";

export interface SignedInAdultInvitationScreenProps {
  token: string;
  webHref: string;
  revision?: string;
  delivery?: IncomingInvitation | null;
  onClose: () => void;
}

export function SignedInAdultInvitation({
  token,
  webHref,
  revision,
  delivery,
  onClose,
}: SignedInAdultInvitationScreenProps) {
  return (
    <SignedInAdultInvitationImpl
      token={token}
      webHref={webHref}
      revision={revision}
      delivery={delivery}
      onClose={onClose}
    />
  );
}
