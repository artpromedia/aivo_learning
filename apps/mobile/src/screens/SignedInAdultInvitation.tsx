import * as React from "react";
import { SignedInAdultInvitation as SignedInAdultInvitationImpl } from "../adultJourney/SignedInAdultInvitation";

export type SignedInAdultInvitationScreenProps = React.ComponentProps<typeof SignedInAdultInvitationImpl>;

export function SignedInAdultInvitation(props: SignedInAdultInvitationScreenProps) {
  return <SignedInAdultInvitationImpl {...props} />;
}
