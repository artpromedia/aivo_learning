import * as React from 'react';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { openExternal } from '../lib/openExternal';
import { resolveInvitationByToken, type ResolvedInvitation } from '@/lib/api/wire/access';
import { resolveAuthorityInvitationEntry } from '@aivo/adult-journeys';
import { useApp } from '../AppContext';
import { previewInvite } from '../auth';
import { classifyResolvedInvitation } from '../inviteResolution';
import { AivoWordmark } from '../components/AivoWordmark';
import { MobileButton } from '../components/mobile-foundation';
import { Text } from '../components/ApprovedType';
import { ACCESS, AccessSurface, access } from '../components/auth/accessStyles';
import { useTranslations } from '../i18n';
import { AdultJourneyWorkspace } from './AdultJourneyWorkspace';
import type { IncomingInvitation } from './links';
import { guardianStatus, readWorkspaceWire } from './wire';

type Decision =
  | { kind: 'checking' | 'identity' | 'retry' }
  | { kind: 'unavailable'; reason: string }
  | { kind: 'workspace'; id: string; revision?: string; resolvedInvitation?: ResolvedInvitation };
export function SignedInAdultInvitation({
  token,
  webHref,
  revision,
  delivery,
  onClose,
}: {
  token: string;
  webHref: string;
  revision?: string;
  /** Each OS link delivery has a fresh identity, including when reopening the exact same URL. */
  delivery?: IncomingInvitation | null;
  onClose: () => void;
}) {
  const { currentUser, logout, setPendingInviteToken } = useApp();
  const principalId = currentUser?.userId;
  const t = useTranslations('mobileAdultJourney.invitation');
  const terminal = useTranslations('adultJourneys.invitation.terminal');
  const tActions = useTranslations('common.actions');
  const tInvite = useTranslations('mobile.pages.acceptInvite');
  const [state, setState] = React.useState<Decision>({ kind: 'checking' }),
    [reload, setReload] = React.useState(0);
  const [browserFailed, setBrowserFailed] = React.useState(false);
  const switchAccount = React.useCallback(() => {
    logout();
    setPendingInviteToken(token);
  }, [logout, setPendingInviteToken, token]);
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  React.useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    const decide = async (): Promise<Decision> => {
      const identity = await previewInvite(token);
      if (identity.ok) return { kind: 'identity' };
      if (['offline', 'rate_limited', 'server_error'].includes(identity.reason)) return { kind: 'retry' };
      if (['consumed', 'revoked', 'expired'].includes(identity.reason))
        return { kind: 'unavailable', reason: identity.reason };
      if (!principalId) return { kind: 'retry' };
      const authority = await resolveAuthorityInvitationEntry(readWorkspaceWire, token, principalId, revision, controller.signal);
      if (authority) return authority;
      const family = await resolveInvitationByToken(token);
      if (family?.invitation?.id) {
        if (family.invitation.status === 'CANCELLED') return { kind: 'unavailable', reason: 'withdrawn' };
        if (family.invitation.status === 'DECLINED') return { kind: 'unavailable', reason: 'declined' };
        const state = classifyResolvedInvitation(family);
        if (state === 'consumed' || state === 'expired') return { kind: 'unavailable', reason: state };
        return {
          kind: 'workspace',
          id: family.invitation.id,
          revision,
          // The recipient-scoped endpoint has already authorized this exact
          // account + token. Hand that result to the workspace for its first
          // load instead of immediately repeating the lookup and exposing a
          // transient/mixed-version gap between the gate and INV5. The
          // workspace consumes this value once; acceptance and every later
          // revalidation still go to the server.
          resolvedInvitation: family,
        };
      }
      try {
        const status = (await guardianStatus(token, controller.signal)) as {
          requestId?: unknown;
          revision?: unknown;
          recipientVerified?: boolean;
        };
        if (
          status.recipientVerified === true &&
          typeof status.requestId === 'string' &&
          typeof status.revision === 'string'
        ) {
          if (revision && revision !== status.revision) return { kind: 'unavailable', reason: 'superseded' };
          return { kind: 'workspace', id: status.requestId, revision: status.revision };
        }
      } catch (error) {
        if ((error as { status?: number })?.status !== 404) throw error;
      }
      return { kind: 'unavailable', reason: 'unresolved' };
    };
    setState({ kind: 'checking' });
    void decide().then(
      (result) => {
        if (alive) setState(result);
      },
      () => {
        if (alive) setState({ kind: 'retry' });
      },
    );
    return () => {
      alive = false;
      controller.abort();
    };
  }, [token, revision, reload, principalId, delivery]);
  const secret = React.useMemo(
    () => (state.kind === 'workspace' ? { recordId: state.id, token } : undefined),
    [state, token],
  );
  // Only an explicit closed result can name the reason. An unresolved
  // recipient is indistinguishable from an unknown link.
  const reason = state.kind === 'unavailable' ? state.reason : null;
  const closed = reason === 'revoked' ? 'withdrawn' : reason === 'superseded' ? 'replaced'
    : reason === 'expired' || reason === 'consumed' || reason === 'withdrawn' || reason === 'declined' ? reason : null;
  return (
    <AccessSurface.Provider value={state.kind !== 'workspace'}>
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <View style={state.kind === 'workspace' ? s.content : access.card}>
      <AivoWordmark />
      {state.kind === 'workspace' && secret ? (
        <AdultJourneyWorkspace
          initial={{ screen: 'INV5', recordId: secret.recordId, revision: state.revision }}
          secret={secret}
          resolvedInvitation={state.resolvedInvitation}
          onExit={onClose}
          onSwitchAccount={switchAccount}
        />
      ) : (
        <View
          style={s.content}
          // The stable ids the invitation journey keeps after the legacy
          // AcceptInvite screen's retirement (ci/ui-contract-ids.json,
          // inviteAuth): the addressed-to-another-account state is the
          // mismatch surface, and a closed link names its reason
          // (auth-invite-unavailable-consumed on a replayed token).
          testID={
            state.kind === 'identity'
              ? "auth-invite-mismatch"
              : state.kind === 'unavailable'
                ? `auth-invite-unavailable-${state.reason}`
                : `auth-invite-signed-in-${state.kind}`
          }
        >
          <Text accessibilityRole="header" style={access.title}>
            {state.kind === 'checking'
              ? t('checkingTitle')
              : state.kind === 'identity'
                ? t('identityTitle')
                : state.kind === 'retry'
                  ? t('retryTitle')
                  : closed ? terminal(closed + '.title') : t('unavailableTitle')}
          </Text>
          {state.kind === 'checking' ? (
            <ActivityIndicator
              color={ACCESS.accent}
              accessibilityRole="progressbar"
              accessibilityLabel={t('checkingTitle')}
            />
          ) : (
            <Text style={access.body}>
              {state.kind === 'identity'
                ? t('identityBody')
                : state.kind === 'retry'
                  ? t('retryBody')
                  : closed ? terminal(closed + '.body') : t('unavailableBody')}
            </Text>
          )}
          {state.kind === 'retry' && (
            <MobileButton label={tActions('tryAgain')} onPress={() => setReload((n) => n + 1)} />
          )}
          {state.kind === 'identity' || (state.kind === 'unavailable' && !closed) ? (
            <MobileButton label={tInvite('switchAccount')} onPress={switchAccount} />
          ) : null}
        </View>
      )}
      {!closed && <MobileButton
        label={t('continueInBrowser')}
        variant="outline"
        onPress={() => {
          setBrowserFailed(false);
          void openExternal(webHref).catch(() => setBrowserFailed(true));
        }}
      />}
      {!closed && browserFailed && (
        <Text accessibilityRole="alert" style={access.body}>
          {t('browserFailed')}
        </Text>
      )}
      <MobileButton label={t('backToWorkspace')} variant="outline" onPress={onClose} />
      </View>
    </ScrollView>
    </AccessSurface.Provider>
  );
}
const s = StyleSheet.create({
  page: { flexGrow: 1, padding: 20, justifyContent: 'center', backgroundColor: ACCESS.page },
  content: { gap: 14 },
});
