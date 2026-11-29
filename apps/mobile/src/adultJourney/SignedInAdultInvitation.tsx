import * as React from 'react';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { resolveInvitationByToken, type ResolvedInvitation } from '@/lib/api/wire/access';
import { resolveAuthorityInvitationEntry } from '@aivo/adult-journeys';
import { useApp } from '../AppContext';
import { previewInvite } from '../auth';
import { classifyResolvedInvitation } from '../inviteResolution';
import { AivoWordmark } from '../components/AivoWordmark';
import { MobileButton } from '../components/mobile-foundation';
import { Text } from '../components/ApprovedType';
import { C, FONT } from '../theme';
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
  const tActions = useTranslations('common.actions');
  const tInvite = useTranslations('mobile.pages.acceptInvite');
  const tGate = useTranslations('mobile.pages.inviteGate');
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
      if (authority?.kind === 'workspace' || authority?.kind === 'unavailable') return authority;
      const deferredForVerification =
        authority?.kind === 'deferred' && authority.code === 'policy.denied_email_unverified';
      const family = await resolveInvitationByToken(token);
      if (family?.invitation?.id) {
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
        const err = error as { status?: number; code?: string };
        if (err?.status === 403 && err?.code === 'policy.denied_email_unverified') {
          return { kind: 'unavailable', reason: 'verification_required' };
        }
        if (err?.status !== 404) throw error;
      }
      if (deferredForVerification) return { kind: 'unavailable', reason: 'verification_required' };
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
  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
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
          style={s.card}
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
          <Text accessibilityRole="header" style={s.title}>
            {state.kind === 'checking'
              ? t('checkingTitle')
              : state.kind === 'identity'
                ? t('identityTitle')
                : state.kind === 'retry'
                  ? t('retryTitle')
                  : state.kind === 'unavailable' && state.reason === 'verification_required'
                    ? tGate('verificationTitle')
                    : t('unavailableTitle')}
          </Text>
          {state.kind === 'checking' ? (
            <ActivityIndicator
              color={C.primary}
              accessibilityRole="progressbar"
              accessibilityLabel={t('checkingTitle')}
            />
          ) : (
            <Text style={s.copy}>
              {state.kind === 'identity'
                ? t('identityBody')
                : state.kind === 'retry'
                  ? t('retryBody')
                  : state.kind === 'unavailable' && state.reason === 'verification_required'
                    ? tGate('verificationBody')
                    : t('unavailableBody')}
            </Text>
          )}
          {state.kind === 'retry' && (
            <MobileButton label={tActions('tryAgain')} onPress={() => setReload((n) => n + 1)} />
          )}
          {state.kind === 'identity' || state.kind === 'retry' || state.kind === 'unavailable' ? (
            <MobileButton label={tInvite('switchAccount')} onPress={switchAccount} />
          ) : null}
        </View>
      )}
      <MobileButton
        label={t('continueInBrowser')}
        variant="outline"
        onPress={() => {
          setBrowserFailed(false);
          void openBrowserAsync(webHref).catch(() => setBrowserFailed(true));
        }}
      />
      {browserFailed && (
        <Text accessibilityRole="alert" style={s.copy}>
          {t('browserFailed')}
        </Text>
      )}
      <MobileButton label={t('backToWorkspace')} variant="outline" onPress={onClose} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flexGrow: 1, gap: 18, padding: 20, backgroundColor: C.slateSurface },
  card: { gap: 14, padding: 18, backgroundColor: C.card, borderRadius: 12 },
  title: { fontSize: 24, fontFamily: FONT.heading, color: C.slateInk },
  copy: { fontSize: 16, fontFamily: FONT.adultRegular, color: C.slateMuted },
});
