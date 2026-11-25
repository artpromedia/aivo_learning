'use client';

import * as React from 'react';
import { resolveInvitationByToken, type ResolvedInvitation } from '@/lib/api/wire/access';
import { getGuardianRequestStatus } from './requests';
import { AdultWorkspace, type WebAdultSession } from './AdultWorkspace';
import { AcceptInviteClient } from '@/components/invite/AcceptInviteClient';

type Resolution = { token: string; result: ResolvedInvitation | null; guardianRequestId?: string } | { token: string; failed: true };

export function ColdInvitation({ token, revision, session, homeHref, currentEmail }: {
  token: string; revision?: string; session: WebAdultSession; homeHref: string;
  /** The signed-in account's email, for the collaboration (team) invite fallback. */
  currentEmail?: string | null;
}) {
  const [resolution, setResolution] = React.useState<Resolution | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let current = true;
    resolveInvitationByToken(token).then(async result => {
      if (result) { if (current) setResolution({ token, result }); return; }
      let guardianRequestId: string | undefined;
      try {
        const status = await getGuardianRequestStatus(token);
        if (status && typeof status === 'object' && 'requestId' in status && typeof status.requestId === 'string'
          && 'recipientVerified' in status && status.recipientVerified === true) guardianRequestId = status.requestId;
      } catch (error) {
        if ((error as { status?: number }).status !== 404) throw error;
      }
      if (current) setResolution({ token, result: null, guardianRequestId });
    }).catch(() => { if (current) setResolution({ token, failed: true }); });
    return () => { current = false; };
  }, [token, attempt]);
  if (!resolution || resolution.token !== token) return <section role="status" className="mx-auto max-w-md p-6">Checking this invitation…</section>;
  if ('failed' in resolution) return <section className="mx-auto max-w-md p-6"><h1>Invitation unavailable</h1>
    <p role="alert">We could not check this invitation. Sign in with the invited account or try again.</p>
    <button type="button" className="min-h-11 px-4 underline" onClick={() => { setResolution(null); setAttempt(n => n + 1); }}>Try again</button>
    <a className="inline-flex min-h-11 items-center px-4 underline" href={homeHref}>My home</a></section>;
  const id = resolution.result?.invitation.id ?? resolution.guardianRequestId;
  if (!id) {
    // Not an adult-journey invitation or guardian request: learner-team
    // collaboration invites (teacher/caregiver/therapist, family-svc
    // learner_teachers & co) deep-link here with their own token and match on
    // the signed-in verified email — the collaboration surface owns those.
    if (currentEmail) return <AcceptInviteClient token={token} inviteId={null} inviteEmail={null}
      currentEmail={currentEmail} homeHref={homeHref}/>;
    return <section className="mx-auto max-w-md p-6">
      <h1>This invitation needs verification</h1>
      <p>The service could not verify this invitation for the signed-in account. Open the original link with the invited account or ask the sender to check its status.</p>
      <a className="inline-flex min-h-11 items-center underline" href={homeHref}>Back to my home</a></section>;
  }
  return <AdultWorkspace key={id} initial={{ screen: 'INV5', recordId: id, ...(revision ? { revision } : {}) }} session={session}
    homeHref={homeHref} credential={token} resolvedId={id}/>;
}
