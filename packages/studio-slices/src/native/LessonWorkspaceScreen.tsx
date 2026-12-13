import { ScreenBrand } from './AivoBrand';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { Attempt, ScreenProps, Studio, Work } from '../core/types';
import { draftKey, emptyWork, hasWork } from '../core/work';
import { StudioPracticeCoach } from '../core/practiceCoach';
import { useStudioSession } from '../core/session';
import { studioAppearance, gradeLabel } from '../core/appearance';
import { nativeAssets } from '../reference/nativeAssets';
import { instrumentFor } from '../reference/special';
import { StudioInstrument } from './StudioInstrument';
import { StudioPresentationObserver, StudioSymbolField } from './StudioSymbolField';
import { InkPreview, StudioWorkSurface } from './StudioWorkSurface';
import { StudioGlyph } from './StudioLibraryScreen';
import { Action, Field, Notice, ink, muted, ui } from './StudioUI';

import type { LessonPresentation } from '../core/servedLesson';
import { verifiedStatus, type StepState } from '../core/lessonSequence';
import {
  freshModes,
  freshLabel,
  freshManipulation,
  responseCue,
  useMaterialPages,
  type FreshMode,
} from '../core/servedPresentation';
type Clip = NonNullable<Studio['audio']>[number];
export interface LessonWorkspaceScreenProps
  extends Pick<
    ScreenProps,
    'learnerKey' | 'ports' | 'speak' | 'playAudio' | 'stopAudio'
  > {
  studio: Studio;
  presentation?: LessonPresentation;
  backLabel?: string;
  onStepState?: (state: StepState) => void;
  onBack?: () => void;
  canObserve?: boolean;
  onPersistenceChange?: (
    status: 'loading' | 'saving' | 'saved' | 'error',
    ready: boolean,
  ) => void;
}
function artifactLines(studio: Studio, work: Work, canObserve: boolean) {
  const label = (id: string) =>
    studio.options.find((o) => o.id === id)?.label || id;
  const fields = Object.entries(work.fields)
    .filter(
      ([id, v]) =>
        v.trim() &&
        (canObserve || id !== 'transferObserverNote') &&
        (studio.tool !== 'observe' || id === 'learnerReport' || canObserve),
    )
    .map(
      ([id, v]) =>
        (id === 'learnerReport' ? 'Learner report' : label(id)) + ': ' + v,
    );
  return [
    ...work.selected.map(label),
    ...work.ordered.map((id, i) => i + 1 + '. ' + label(id)),
    ...(work.recordedCounts
      ? studio.options.map((o) => o.label + ': ' + (work.quantities[o.id] ?? 0))
      : []),
    ...fields,
    ...(work.sourceMarks || []).map(
      (mark) =>
        'Marked passage: ' + mark.quote + (mark.note ? ' · ' + mark.note : ''),
    ),
    ...Object.entries(work.cells).map(
      ([id, value]) => id + ': ' + label(value),
    ),
    ...(studio.tool !== 'observe' || canObserve ? [work.description] : []),
    ...(canObserve && work.observation
      ? ['Observed: ' + label(work.observation)]
      : []),
    ...(canObserve && work.support ? ['Support: ' + work.support] : []),
  ].filter(Boolean);
}
function AttemptCard({
  label,
  attempt,
  studio,
  canObserve,
}: {
  label: string;
  attempt: Attempt;
  studio: Studio;
  canObserve: boolean;
}) {
  return (
    <View style={s.snapshot}>
      <Text style={ui.label}>{label}</Text>
      {!!attempt.work.strokes.length && (
        <View
          style={s.inkPreview}
          accessible
          accessibilityLabel={attempt.work.strokes.length + ' ink marks'}
        >
          <InkPreview strokes={attempt.work.strokes} />
        </View>
      )}
      {artifactLines(studio, attempt.work, canObserve).map((line, i) => (
        <Text key={i} style={ui.small}>
          {line}
        </Text>
      ))}
      <Text style={ui.small}>
        {attempt.hintUsed
          ? 'A lesson hint was used.'
          : 'No lesson hint was recorded.'}
      </Text>
    </View>
  );
}
function NativeAudio({
  clips,
  speak,
  playAudio,
  stopAudio,
}: Pick<ScreenProps, 'speak' | 'playAudio' | 'stopAudio'> & { clips: Clip[] }) {
  const [message, setMessage] = useState(''),
    [fallback, setFallback] = useState<Clip | null>(null);
  const serial = useRef(0);
  const halt = useCallback(() => {
    serial.current++;
    stopAudio?.();
  }, [stopAudio]);
  useEffect(() => {
    const app = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        halt();
        setMessage('');
      }
    });
    return () => {
      app.remove();
      halt();
    };
  }, [halt]);
  async function play(clip: Clip) {
    halt();
    const request = serial.current;
    setMessage('');
    setFallback(null);
    try {
      if (clip.uri && playAudio) await playAudio(clip.uri);
      else if (clip.text && speak)
        await speak(clip.text, clip.language || 'en');
      else throw new Error('No audio adapter');
      if (serial.current === request)
        setMessage('Audio requested. Replay whenever you need.');
    } catch {
      if (serial.current === request) {
        setFallback(clip);
        setMessage('Audio is unavailable. You can try again or ask a partner.');
      }
    }
  }
  if (!clips.length) return null;
  return (
    <View style={ui.stack}>
      <View style={ui.row}>
        {clips.map((clip, i) => (
          <Action key={i} testID={clip.label === "Hear this part" ? "studio-read-material" : undefined} onPress={() => void play(clip)}>
            {clip.label}
          </Action>
        ))}
        {stopAudio && (
          <Action
            onPress={() => {
              halt();
              setMessage('Audio stopped.');
            }}
          >
            Stop audio
          </Action>
        )}
      </View>
      {!!message && <Notice>{message}</Notice>}
      {!!fallback?.text && <PartnerScript text={fallback.text} />}
    </View>
  );
}
function PartnerScript({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={ui.stack}>
      <Action selected={open} onPress={() => setOpen(!open)}>
        {open ? 'Hide partner script' : 'Show partner reading script'}
      </Action>
      {open && <Text style={ui.body}>{text}</Text>}
    </View>
  );
}
function StructuredTable({
  table,
}: {
  table: { caption: string; rows: string[][] };
}) {
  const [headers = [], ...rows] = table.rows;
  return (
    <View style={s.table}>
      <Text accessibilityRole="header" style={ui.label}>
        {table.caption}
      </Text>
      {rows.map((row, i) => (
        <View
          key={i}
          accessible
          accessibilityLabel={row
            .map((v, j) => (headers[j] || 'Value') + ': ' + v)
            .join('. ')}
          style={s.dataRow}
        >
          {row.map((v, j) => (
            <View key={j} style={s.dataCell}>
              <Text style={s.column}>{headers[j]}</Text>
              <Text style={ui.body}>{v}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
type ViewModel = ReturnType<typeof useStudioSession>;
function Transfer({
  studio,
  view,
  canObserve,
  audioProps,
  presentation,
}: {
  studio: Studio;
  view: ViewModel;
  canObserve: boolean;
  audioProps: Pick<ScreenProps, 'speak' | 'playAudio' | 'stopAudio'>;
  presentation?: LessonPresentation;
}) {
  const s = view.session,
    work = s.transferWork ?? emptyWork();
  const choices = freshModes(presentation);
  const [chosenMode, setMode] = useState<FreshMode>(() =>
    work.recordedCounts ||
    work.ordered.length ||
    work.selected.length ||
    (presentation && Object.keys(work.cells).length)
      ? 'manipulate'
      : s.transferText
        ? 'text'
        : work.observation || work.support || work.fields.learnerReport
          ? 'observe'
          : work.strokes.length ||
              work.fields.transferSketchDescription ||
              Object.keys(work.cells).length
            ? 'sketch'
            : studio.tool === 'observe'
              ? 'observe'
              : 'text',
  );
  const mode = choices.includes(chosenMode) ? chosenMode : choices[0];
  const descriptionField =
    mode === 'observe' ? 'transferObserverNote' : 'transferSketchDescription';
  const visibleWork = {
    ...work,
    description:
      mode === 'observe' && !canObserve
        ? ''
        : work.fields[descriptionField] || '',
  };
  function changeTransfer(next: Work) {
    const fields = { ...next.fields };
    if (mode !== 'observe' || canObserve)
      fields[descriptionField] = next.description;
    view.setTransferWork({ ...next, fields, description: '' });
  }
  const transferStudio: Studio = {
    ...studio,
    tool: mode === 'observe' ? 'observe' : 'sketch',
    options:
      mode === 'observe'
        ? [
            { id: 'demonstrated', label: 'Demonstrated to a partner' },
            { id: 'directed', label: 'Directed a partner' },
            { id: 'deferred', label: 'Not observed' },
          ]
        : [],
    label: 'Show your fresh response',
    ...(mode === 'manipulate' ? freshManipulation(studio) : {}),
  };
  return (
    <View style={sStyles.fresh}>
      <Text accessibilityRole="header" style={ui.h2}>
        Try it a new way
      </Text>
      <Text style={ui.body}>{studio.transfer}</Text>
      <NativeAudio
        {...audioProps}
        clips={[
          ...(audioProps.speak
            ? [
                {
                  label: 'Hear the fresh direction',
                  text: studio.transfer,
                  language: 'en',
                },
              ]
            : []),
          ...(studio.transferAudio || []),
        ]}
      />
      <View style={ui.row}>
        {choices.map((m) => (
          <Action key={m} selected={mode === m} onPress={() => setMode(m)}>
            {freshLabel(m, presentation)}
          </Action>
        ))}
      </View>
      {mode === 'text' ? (
        presentation?.inputModes.includes('aac') ? <StudioSymbolField
          label="My fresh response" value={s.transferText} selected={work.aacSymbols?.transferText}
          options={studio.options} allowTyping={presentation.inputModes.includes('type') || presentation.inputModes.includes('dictate')}
          onChange={(text, symbols) => {
            view.setTransferText(text);
            view.setTransferWork({ ...work, aacSymbols: { ...work.aacSymbols, transferText: symbols } });
          }} /> : <Field label="My fresh response" value={s.transferText} onChange={view.setTransferText} />
      ) : (
        <StudioWorkSurface
          key={mode}
          studio={transferStudio}
          inputModes={presentation?.inputModes}
          work={visibleWork}
          canObserve={canObserve}
          onChange={changeTransfer}
        />
      )}
      <Action onPress={view.saveTransfer}>Save fresh attempt</Action>
      {s.transferSaved && <Notice>Fresh response saved for review.</Notice>}
    </View>
  );
}

function Workspace(props: LessonWorkspaceScreenProps) {
  const {
    studio,
    learnerKey,
    ports,
    onBack,
    canObserve = false,
    onPersistenceChange,
    onStepState,
    presentation,
    backLabel,
    ...audioProps
  } = props;
  const pages = useMaterialPages(studio, presentation);
  const cue = presentation
    ? responseCue(studio.tool, presentation.inputModes)
    : '';
  const { width, fontScale } = useWindowDimensions(),
    wide = !pages.focus && width >= 760 && fontScale < 1.6;
  const Coach = React.useContext(StudioPracticeCoach);
  const view = useStudioSession(studio, learnerKey, ports);
  const { session, saveState, error, busy, ready } = view;
  useEffect(() => {
    if (onStepState)
      onStepState({
        draftKey: draftKey(learnerKey, studio),
        ready,
        busy,
        saveState,
        checkStatus: verifiedStatus(studio, session),
      });
  }, [onStepState, learnerKey, studio, ready, busy, saveState, session]);
  const theme = studioAppearance(studio.slug),
    [showAccess, setAccess] = useState(false),
    [showHistory, setHistory] = useState(false);
  const blocked = ready && saveState === 'saving';
  const [confirmLeave, setConfirmLeave] = useState(false);
  const goBack = useCallback(() => {
    if (!onBack || blocked) return;
    if (ready && saveState === 'error') {
      setConfirmLeave(true);
      return;
    }
    onBack();
  }, [onBack, blocked, ready, saveState]);
  useEffect(() => {
    onPersistenceChange?.(saveState, ready);
  }, [saveState, ready, onPersistenceChange]);
  useEffect(() => {
    if (!onBack || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack, goBack]);
  const eligible =
      session.check?.status === 'matched' || session.check?.status === 'review',
    changed =
      session.first &&
      session.last &&
      JSON.stringify(session.first.work) !== JSON.stringify(session.last.work);
  const kind = instrumentFor(studio)?.kind;
  const beforeWork = kind === 'protractor' || kind === 'evidence';
  const instrument = (
    <StudioInstrument
      studio={studio}
      work={session.work}
      onChange={view.edit}
      playAudio={audioProps.playAudio}
      stopAudio={audioProps.stopAudio}
    />
  );
  const visual = kind === 'protractor' ? undefined : studio.visual;
  const hasDraft =
    hasWork(studio.tool, session.work) ||
    session.hintUsed ||
    session.transferOpen;
  return (
    <ScrollView
      style={ui.page}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={ui.wrap}>
        <ScreenBrand />
        {onBack && (
          <View style={ui.row}>
            <Action disabled={blocked} onPress={goBack}>
              {backLabel || '‹  ' + gradeLabel(studio.grade) + ' studios'}
            </Action>
          </View>
        )}
        <View style={s.heading}>
          <StudioGlyph slug={studio.slug} />
          <View style={s.headerWords}>
            <Text style={ui.small}>
              {studio.subject} · {gradeLabel(studio.grade)}
            </Text>
            <Text accessibilityRole="header" style={ui.title}>
              {studio.title}
            </Text>
          </View>
        </View>
        <Text style={ui.body}>{studio.goal}</Text>
        {pages.focus && (
          <View style={ui.row}>
            <Action
              selected={pages.materialsVisible}
              onPress={() => pages.openWork(false)}
            >
              View materials
            </Action>
            <Action
              selected={pages.workVisible}
              onPress={() => pages.openWork(true)}
            >
              Open my work
            </Action>
          </View>
        )}
        <View style={[ui.stack, wide && s.columns]}>
          {pages.materialsVisible && (
            <View style={[ui.card, wide && s.columnPanel]}>
              <Text accessibilityRole="header" style={ui.h2}>
                {theme.materials}
              </Text>
              {pages.page === 0 && visual && (
                <View style={ui.stack}>
                  <Image
                    accessibilityLabel={visual.alt}
                    accessible
                    resizeMode="contain"
                    source={nativeAssets[visual.uri] ?? { uri: visual.uri }}
                    style={{
                      width: '100%',
                      aspectRatio:
                        visual.width > 0 && visual.height > 0
                          ? visual.width / visual.height
                          : 1.75,
                    }}
                  />
                  {!!visual.alt && (
                    <Text
                      accessibilityElementsHidden
                      importantForAccessibility="no-hide-descendants"
                      style={ui.small}
                    >
                      {visual.alt}
                    </Text>
                  )}
                </View>
              )}
              {pages.page === 0 && studio.table && (
                <StructuredTable table={studio.table} />
              )}
              {pages.count > 1 && (
                <Text accessibilityLiveRegion="polite" style={ui.small}>
                  Part {pages.page + 1} of {pages.count}
                </Text>
              )}
              {pages.lines.map((line, i) => (
                <Text key={i} style={ui.body}>
                  {line}
                </Text>
              ))}
              {pages.count > 1 && (
                <View style={ui.row}>
                  <Action disabled={pages.page === 0} onPress={pages.previous}>
                    Previous part
                  </Action>
                  <Action
                    disabled={pages.page === pages.count - 1}
                    onPress={pages.next}
                  >
                    Next part
                  </Action>
                </View>
              )}
              <NativeAudio
                key={pages.page}
                {...audioProps}
                clips={[
                  ...(audioProps.speak
                    ? [
                        {
                          label: presentation
                            ? 'Hear this part'
                            : 'Hear the direction',
                          text: presentation
                            ? pages.lines
                                .filter(
                                  (line) => !/^adult(?: setup)?:/i.test(line),
                                )
                                .join(' ') || studio.goal
                            : studio.goal,
                          language: 'en',
                        },
                      ]
                    : []),
                  ...(audioProps.speak
                    ? [
                        {
                          label: 'Hear the direction',
                          text: studio.goal,
                          language: 'en',
                        },
                      ]
                    : []),
                  ...(studio.audio || []),
                ]}
              />
              {!audioProps.speak && (
                <Text style={ui.small}>
                  Read-aloud is unavailable on this device. A partner can read
                  the material with you.
                </Text>
              )}
              <View style={ui.row}>
                <Action disabled={!ready} onPress={view.hint}>
                  {session.hintUsed ? 'Read the hint again' : 'Give me a hint'}
                </Action>
                {!presentation && (
                  <Action
                    selected={showAccess}
                    onPress={() => setAccess(!showAccess)}
                  >
                    Ways to take part
                  </Action>
                )}
              </View>
              {session.hintUsed && <><Notice>{studio.hint}</Notice>
                {audioProps.speak && <NativeAudio {...audioProps} clips={[{ label: 'Hear the hint', text: studio.hint, language: 'en' }]} />}
              </>}
              {(presentation || showAccess) && (
                <Text style={ui.small}>{studio.access}</Text>
              )}
            </View>
          )}
          {pages.workVisible && (
            <View style={[ui.card, wide && s.columnPanel]}>
              <Text accessibilityRole="header" style={ui.h2}>
                {theme.work}
              </Text>
              {!ready && !error && (
                <View style={ui.row}>
                  {!presentation?.reducedMotion && (
                    <ActivityIndicator color={ink} />
                  )}
                  <Text style={ui.small}>Opening your draft…</Text>
                </View>
              )}
              {ready && (
                <>
                  {audioProps.speak && (
                    <NativeAudio
                      {...audioProps}
                      clips={[
                        {
                          label: 'Hear the work prompt',
                          text: studio.label,
                          language: 'en',
                        },
                      ]}
                    />
                  )}
                  {cue && <Text style={ui.small}>{cue}</Text>}
                  <Text style={ui.label}>{studio.label}</Text>
                  {beforeWork && instrument}
                  <StudioWorkSurface
                    studio={studio}
                    inputModes={presentation?.inputModes}
                    work={session.work}
                    onChange={view.edit}
                    canObserve={canObserve}
                    hideStimulus
                  />
                  {!beforeWork && instrument}
                  <View style={ui.row}>
                    <Action
                      primary
                      disabled={busy}
                      testID="studio-check-work" onPress={() => void view.check()}
                    >
                      {busy
                        ? 'Checking…'
                        : studio.tool === 'observe'
                          ? 'Record this activity'
                          : 'Check my work'}
                    </Action>
                    {eligible && !session.transferOpen && (
                      <Action onPress={view.openTransfer}>
                        Try a fresh task
                      </Action>
                    )}
                  </View>
                  {Coach && <Coach attempt={view.practiceAttempt} feedback={session.check?.message}
                    onRevise={() => view.edit(session.work)} />}
                  {session.check && (!Coach || !view.practiceAttempt) && <Notice>{session.check.message}</Notice>}
                  {eligible &&
                    !!studio.feedback &&
                    session.check?.message !== studio.feedback && (
                      <Text style={ui.small}>{studio.feedback}</Text>
                    )}
                  {changed && (
                    <>
                      <Action
                        selected={showHistory}
                        onPress={() => setHistory(!showHistory)}
                      >
                        Compare my attempts
                      </Action>
                      {showHistory && session.first && session.last && (
                        <View style={ui.stack}>
                          <AttemptCard
                            label="First attempt"
                            studio={studio}
                            attempt={session.first}
                            canObserve={canObserve}
                          />
                          <AttemptCard
                            label="Latest attempt"
                            studio={studio}
                            attempt={session.last}
                            canObserve={canObserve}
                          />
                        </View>
                      )}
                    </>
                  )}
                  {session.transferOpen && (
                    <Transfer
                      studio={studio}
                      view={view}
                      canObserve={canObserve}
                      audioProps={audioProps}
                      presentation={presentation}
                    />
                  )}
                </>
              )}
              {!!error && <Notice>{error}</Notice>}
              {saveState === 'error' && (
                <Action onPress={view.retrySave}>
                  {ready ? 'Retry saving' : 'Retry opening draft'}
                </Action>
              )}
              {ready && hasDraft && (
                <Text accessibilityLiveRegion="polite" style={ui.small}>
                  {saveState === 'saving'
                    ? 'Saving your changes…'
                    : saveState === 'saved'
                      ? 'Your draft is saved.'
                      : 'Your latest changes are on this screen.'}
                </Text>
              )}
            </View>
          )}
        </View>
        {onBack && (
          <View style={ui.row}>
            <Action disabled={blocked} onPress={goBack}>
              {saveState === 'error'
                ? backLabel || 'Return to studios'
                : hasDraft
                  ? 'Save and take a break'
                  : backLabel || 'Return to studios'}
            </Action>
          </View>
        )}
        {confirmLeave && onBack && saveState === 'error' && (
          <View style={ui.card}>
            <Text style={ui.label}>Leave with unsaved changes?</Text>
            <Text style={ui.small}>
              The latest edits may be lost if you leave now.
            </Text>
            <View style={ui.row}>
              <Action primary onPress={() => setConfirmLeave(false)}>
                Keep editing
              </Action>
              <Action onPress={onBack}>Leave without saving</Action>
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
export function LessonWorkspaceScreen(props: LessonWorkspaceScreenProps) {
  const Observer = React.useContext(StudioPresentationObserver);
  const activity = <Workspace key={draftKey(props.learnerKey, props.studio)} {...props} />;
  return Observer ? <Observer presentation={props.presentation}>{activity}</Observer> : activity;
}
const sStyles = StyleSheet.create({
  fresh: {
    borderColor: '#bacbb7',
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
    gap: 10,
    backgroundColor: '#f3f7ee',
  },
});
const s = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerWords: { flex: 1, gap: 3 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  columnPanel: { flex: 1, minWidth: 0 },
  snapshot: {
    gap: 6,
    borderColor: '#d4ddd2',
    borderWidth: 1,
    backgroundColor: '#fafbf6',
    padding: 11,
    borderRadius: 12,
  },
  inkPreview: { height: 115, backgroundColor: 'white', borderRadius: 10 },
  table: { gap: 7 },
  dataRow: {
    borderColor: '#d4ddd2',
    borderBottomWidth: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: 5,
    gap: 9,
  },
  dataCell: { minWidth: 62, flexGrow: 1, flexBasis: 62 },
  column: { color: muted, fontSize: 12, fontWeight: '600' },
});
