'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { resolveAuthorityInvitationEntry } from '@aivo/adult-journeys';
import { AcceptInviteClient } from '@/components/invite/AcceptInviteClient';
import { InviteUnavailable } from '@/components/invite/InviteUnavailable';
import { resolveInvitationByToken } from '@/lib/api/wire/access';
import type { InviteReason } from '@/lib/invites/reason';
import { AdultWorkspace, type WebAdultSession } from './AdultWorkspace';
import { getGuardianRequestStatus, workspaceRequest } from './requests';

type Destination =
  | { kind: 'workspace'; id: string; revision?: string; verifiedRecipient?: boolean }
  | { kind: 'collaboration' }
  | { kind: 'unavailable'; reason: InviteReason }
  | { kind: 'retry' };

export function ColdInvitation({ token, revision, session, homeHref, currentEmail, inviteEmail = null, allowTeamFallback = true, offlineTitle }: {
  token: string; revision?: string; session: WebAdultSession; homeHref: string;
  currentEmail?: string | null;
  /**
   * The address the emailed link names (`&email=`). The access review needs
   * it to tell a signed-in account that the invitation was sent to someone
   * else; without it that account is offered an Accept button the service
   * then refuses (Deploy — Staging #1265).
   */
  inviteEmail?: string | null;
  allowTeamFallback?: boolean;
  offlineTitle?: string;
}) {
  const t = useTranslations('mobile.pages.inviteGate');
  const actions = useTranslations('common.actions');
  const [resolution, setResolution] = React.useState<{
    token: string; principal: string; revision?: string; destination: Destination;
  } | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  const principal = session.principalId;

  React.useEffect(() => {
    const controller = new AbortController();
    async function resolve(): Promise<Destination> {
      const authority = await resolveAuthorityInvitationEntry(workspaceRequest, token, principal, revision, controller.signal);
      if (authority?.kind === 'workspace') return { ...authority, verifiedRecipient: true };
      if (authority?.kind === 'unavailable') {
        const reason = authority.reason;
        return { kind: 'unavailable', reason: reason === 'expired' || reason === 'consumed' ? reason :
          reason === 'declined' || reason === 'withdrawn' ? 'revoked' : 'unknown' };
      }
      // A legacy access grant has its own review and mutation endpoints.
      // Its recipient-bound receipt carries no adult-workspace sponsorship.
      const access = await resolveInvitationByToken(token);
      if (access?.invitation?.id) return { kind: 'collaboration' };
      try {
        const status = await getGuardianRequestStatus(token, controller.signal);
        if (status && typeof status === 'object' && 'recipientVerified' in status && status.recipientVerified === true
            && 'requestId' in status && typeof status.requestId === 'string') {
          const currentRevision = 'revision' in status && typeof status.revision === 'string' ? status.revision : undefined;
          if (revision && currentRevision && revision !== currentRevision) return { kind: 'unavailable', reason: 'unknown' };
          return { kind: 'workspace', id: status.requestId, revision: currentRevision ?? revision };
        }
      } catch (error) {
        if ((error as { status?: number })?.status !== 404) throw error;
      }
      return allowTeamFallback ? { kind: 'collaboration' } : { kind: 'unavailable', reason: 'unknown' };
    }
    const finish = (destination: Destination) => {
      if (!controller.signal.aborted) setResolution({ token, principal, revision, destination });
    };
    void resolve().then(finish, () => finish({ kind: 'retry' }));
    return () => controller.abort();
  }, [token, principal, revision, attempt, allowTeamFallback]);

  const destination = resolution?.token === token && resolution.principal === principal && resolution.revision === revision
    ? resolution.destination : null;
  if (!destination) return <section role="status" className="aivo-access aivo-access-card mx-auto mt-8 text-center">{t('probing')}</section>;
  if (destination.kind === 'retry') return <section className="aivo-access aivo-access-card mx-auto mt-8 space-y-4 text-center">
    <h1 className="aivo-access-heading text-center">{t('serverErrorTitle')}</h1>
    <p className="aivo-access-alert" role="alert">{t('serverErrorBody')}</p>
    <button type="button" className="aivo-access-primary inline-flex w-full items-center justify-center gap-2 px-4 py-3" onClick={() => { setResolution(null); setAttempt(n => n + 1); }}>{actions('tryAgain')}</button>
    <a className="aivo-access-back inline-flex min-h-11 items-center px-4 underline" href={homeHref}>{actions('backToDashboard')}</a></section>;
  if (destination.kind === 'workspace') return <AdultWorkspace key={destination.id}
    initial={{ screen: 'INV5', recordId: destination.id, ...(destination.revision ? { revision: destination.revision } : {}) }}
    session={destination.verifiedRecipient ? { ...session, emailVerified: true } : session}
    homeHref={homeHref} credential={token} resolvedId={destination.id}/>;
  if (destination.kind === 'collaboration' && currentEmail) return <AcceptInviteClient offlineTitle={offlineTitle} token={token}
    inviteId={null} inviteEmail={inviteEmail} currentEmail={currentEmail} homeHref={homeHref}/>;
  return <InviteUnavailable reason={destination.kind === 'unavailable' ? destination.reason : 'unknown'} token={null}/>;
}
