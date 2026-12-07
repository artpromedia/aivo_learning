'use client';

import { ScreenBrand } from './AivoBrand';
import * as React from 'react';
import type { ScreenProps, Studio } from '../core/types';
import { StudioPracticeCoach } from '../core/practiceCoach';
import { useStudioSession } from '../core/session';
import { draftKey, emptyWork, hasWork } from '../core/work';
import {
  gradeLabel,
  StudioGlyph,
  studioAppearance,
} from './StudioLibraryScreen';
import { StudioAudioClips, useStudioAudio } from './StudioAudio';
import { StudioRevision } from './StudioRevision';
import { useStudioSwitchRequirement } from './StudioAccessRegion';
import { CommunicationBoard, symbolWork } from './CommunicationBoard';
import { StudioWorkSurface } from './StudioWorkSurface';
import { StudioInstrument } from './StudioInstrument';
import { instrumentFor } from '../reference/special';
import './Studio.css';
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

function NewTask({
  studio,
  view,
  audio,
  canObserve,
  presentation,
  canRead,
}: {
  studio: Studio;
  view: ReturnType<typeof useStudioSession>;
  audio: ReturnType<typeof useStudioAudio>;
  canObserve: boolean;
  presentation?: LessonPresentation;
  canRead: boolean;
}) {
  const s = view.session;
  const choices = freshModes(presentation);
  const [chosenMode, setMode] = React.useState<FreshMode>(() => {
    if (
      s.transferWork?.recordedCounts ||
      s.transferWork?.ordered.length ||
      s.transferWork?.selected.length ||
      (presentation && Object.keys(s.transferWork?.cells || {}).length)
    )
      return 'manipulate';
    if (s.transferText) return 'text';
    if (
      s.transferWork?.observation ||
      s.transferWork?.support ||
      s.transferWork?.fields.learnerReport
    )
      return 'observe';
    if (
      s.transferWork?.strokes.length ||
      s.transferWork?.fields.transferSketchDescription ||
      Object.keys(s.transferWork?.cells || {}).length
    )
      return 'sketch';
    return studio.tool === 'observe'
      ? 'observe'
      : studio.tool === 'sketch'
        ? 'sketch'
        : 'text';
  });
  const mode = choices.includes(chosenMode) ? chosenMode : choices[0];
  const work = s.transferWork ?? emptyWork();
  const descriptionField =
    mode === 'observe' ? 'transferObserverNote' : 'transferSketchDescription';
  const visibleWork = {
    ...work,
    description:
      mode !== 'observe' || canObserve
        ? work.fields[descriptionField] || ''
        : '',
  };
  const newItem: Studio = {
    ...studio,
    tool: mode === 'observe' ? 'observe' : 'sketch',
    label:
      mode === 'observe'
        ? 'Show how you tried the new task.'
        : 'Draw or describe your response.',
    options:
      mode === 'observe'
        ? [
            { id: 'demonstrated', label: 'Demonstrated to a partner' },
            { id: 'directed', label: 'Directed a partner' },
            { id: 'deferred', label: 'Not observed' },
          ]
        : [],
    ...(mode === 'manipulate' ? freshManipulation(studio) : {}),
  };
  return (
    <section className="aivo-transfer" aria-label="Fresh task">
      <h3>Try it a new way</h3>
      <p>{studio.transfer}</p>
      {presentation && canRead && (
        <button
          type="button"
          onClick={() =>
            audio.play({
              label: 'Fresh direction',
              text: studio.transfer,
              language: 'en',
            })
          }
        >
          Hear the fresh direction
        </button>
      )}
      <StudioAudioClips clips={studio.transferAudio} onPlay={audio.play} />
      <label className="aivo-field">
        <span>Show your response</span>
        <select
          value={mode}
          onChange={(e) => setMode(e.currentTarget.value as typeof mode)}
        >
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {freshLabel(choice, presentation)}
            </option>
          ))}
        </select>
      </label>
      {mode === 'text' ? (
        presentation?.inputModes.includes('aac') ? (
          <>
            <CommunicationBoard
              fringe={studio.options}
              sequence={work.aacSymbols?.fresh ?? []}
              onChange={(sequence) => {
                const next = symbolWork({ ...work, fields: { ...work.fields, fresh: s.transferText } }, 'fresh', sequence);
                view.setTransferWork(next);
                view.setTransferText(next.fields.fresh);
              }}
            />
            {presentation.inputModes.includes('type') && (
              <details className="aivo-keyboard-fallback" data-testid="studio-aac-keyboard-fallback">
                <summary>Type with keyboard instead</summary>
                <label className="aivo-field">
                  <span>Type my fresh response</span>
                  <textarea
                    rows={3}
                    value={s.transferText}
                    onChange={(e) => {
                      view.setTransferText(e.currentTarget.value);
                      if (work.aacSymbols?.fresh?.length)
                        view.setTransferWork({ ...work, aacSymbols: { ...work.aacSymbols, fresh: [] } });
                    }}
                  />
                </label>
              </details>
            )}
          </>
        ) : (
          <label className="aivo-field">
            <span>My fresh response</span>
            <textarea
              rows={3}
              value={s.transferText}
              onChange={(e) => {
                view.setTransferText(e.currentTarget.value);
                if (work.aacSymbols?.fresh?.length)
                  view.setTransferWork({ ...work, aacSymbols: { ...work.aacSymbols, fresh: [] } });
              }}
            />
          </label>
        )
      ) : (
        <StudioWorkSurface
          studio={newItem}
          inputModes={presentation?.inputModes}
          work={visibleWork}
          canObserve={canObserve}
          onChange={(next) => {
            const fields = { ...next.fields };
            if (mode !== 'observe' || canObserve)
              fields[descriptionField] = next.description;
            view.setTransferWork({ ...next, fields, description: '' });
          }}
        />
      )}
      <button type="button" className="aivo-btn" onClick={view.saveTransfer}>
        Save fresh attempt
      </button>
      {s.transferSaved && (
        <p className="aivo-minor" role="status">
          Fresh attempt recorded for review.
        </p>
      )}
    </section>
  );
}

function Workspace({
  studio,
  learnerKey,
  ports,
  onBack,
  canObserve = false,
  onPersistenceChange,
  onStepState,
  presentation,
  backLabel,
  ...audioPorts
}: LessonWorkspaceScreenProps) {
  useStudioSwitchRequirement(presentation?.switchScan);
  const Coach = React.useContext(StudioPracticeCoach);
  const view = useStudioSession(studio, learnerKey, ports);
  const { session: s, saveState, ready, busy, error } = view;
  React.useEffect(() => {
    if (onStepState)
      onStepState({
        draftKey: draftKey(learnerKey, studio),
        ready,
        busy,
        saveState,
        checkStatus: verifiedStatus(studio, s),
      });
  }, [onStepState, learnerKey, studio, ready, busy, saveState, s]);
  const audio = useStudioAudio(audioPorts);
  const pages = useMaterialPages(studio, presentation);
  function changeMaterial(change: () => void) {
    if (audio.message) audio.stop();
    change();
  }
  const cue = presentation
    ? responseCue(studio.tool, presentation.inputModes)
    : '';
  const speechAvailable = Boolean(
    audioPorts.speak ||
      (typeof window !== 'undefined' &&
        window.speechSynthesis &&
        window.SpeechSynthesisUtterance),
  );
  const canRead = !presentation || speechAvailable;

  const appearance = studioAppearance(studio.slug);
  const instrumentKind = instrumentFor(studio)?.kind;
  const inspectBeforeResponding =
    instrumentKind === 'protractor' || instrumentKind === 'evidence';
  const instrument = instrumentKind ? (
    <StudioInstrument
      studio={studio}
      work={s.work}
      onChange={view.edit}
      playAudio={audioPorts.playAudio}
      stopAudio={audioPorts.stopAudio}
    />
  ) : null;
  const title = React.useRef<HTMLHeadingElement>(null);
  const freshHeading = React.useRef<HTMLDivElement>(null);
  const openedFresh = React.useRef(false);
  const hintId = React.useId();
  const [imageFailed, setImageFailed] = React.useState(false);
  const hasDraft =
    hasWork(studio.tool, s.work) ||
    s.hintUsed ||
    Boolean(s.first) ||
    s.transferOpen;
  const outcome = s.check?.status;
  const accepted = outcome === 'matched' || outcome === 'review';
  const status = s.transferSaved
    ? 'Fresh attempt recorded'
    : s.last && !s.check
      ? 'Revising'
      : hasDraft
        ? 'In progress'
        : 'Ready';
  const nextLabel =
    studio.tool === 'observe'
      ? 'Record this activity'
      : ['compose', 'sketch', 'board'].includes(studio.tool)
        ? 'Review my work'
        : 'Check my work';
  React.useEffect(() => {
    title.current?.focus({
      preventScroll: Boolean(presentation?.reducedMotion),
    });
  }, [presentation?.reducedMotion]);
  React.useEffect(() => {
    onPersistenceChange?.(saveState, ready);
  }, [saveState, ready, onPersistenceChange]);
  React.useEffect(() => {
    if (s.transferOpen && openedFresh.current) {
      freshHeading.current?.focus();
      openedFresh.current = false;
    }
  }, [s.transferOpen]);
  const blocked = saveState === 'saving';
  function leave() {
    if (blocked) return;
    if (
      ready &&
      saveState === 'error' &&
      !window.confirm(
        'Your latest changes could not be saved. Leave this studio anyway?',
      )
    )
      return;
    onBack?.();
  }
  const saveMessage =
    saveState === 'saving'
      ? 'Saving your work…'
      : saveState === 'saved' && hasDraft
        ? 'Draft saved. You can return to this studio.'
        : '';
  return (
    <section
      className="aivo-workspace" data-playable-lesson={ready || undefined}
      data-functioning-level={presentation?.functioningLevel}
      data-extra-wait-time={presentation?.extraWaitTime || undefined}
      data-reduced-motion={presentation?.reducedMotion || undefined}
    >
      <ScreenBrand />
      {onBack && (
        <div className="aivo-crumb">
          <button type="button" disabled={blocked} onClick={leave}>
            {backLabel || '← All studios'}
          </button>
        </div>
      )}
      <header
        className="aivo-lesson-header"
        style={
          {
            '--studio-wash': appearance.tint,
            '--studio-color': appearance.accent,
          } as React.CSSProperties
        }
      >
        <StudioGlyph slug={studio.slug} />
        <div>
          <div className="aivo-lesson-meta">
            {gradeLabel(studio.grade)} <span aria-hidden="true">·</span>{' '}
            {studio.subject}
          </div>
          <h1 ref={title} tabIndex={-1}>
            {studio.title}
          </h1>
          <p>{studio.goal}</p>
        </div>
      </header>
      {pages.focus && (
        <div
          className="aivo-focus-switch"
          role="group"
          aria-label="Lesson view"
        >
          <button
            type="button"
            aria-pressed={pages.materialsVisible}
            onClick={() => changeMaterial(() => pages.openWork(false))}
          >
            View materials
          </button>
          <button
            type="button"
            aria-pressed={pages.workVisible}
            onClick={() => changeMaterial(() => pages.openWork(true))}
          >
            Open my work
          </button>
        </div>
      )}
      <div className="aivo-bench" data-focus={pages.focus || undefined}>
        {pages.materialsVisible && (
          <section className="aivo-work-card">
            <h2>{appearance.materials}</h2>
            {pages.page === 0 &&
              studio.visual &&
              instrumentKind !== 'protractor' &&
              (imageFailed ? (
                <p className="aivo-img-alt">{studio.visual.alt}</p>
              ) : (
                <img
                  className="aivo-material-image"
                  alt={studio.visual.alt}
                  width={studio.visual.width}
                  height={studio.visual.height}
                  src={studio.visual.uri}
                  onError={() => setImageFailed(true)}
                />
              ))}
            {pages.count > 1 && (
              <p className="aivo-minor" aria-live="polite">
                Part {pages.page + 1} of {pages.count}
              </p>
            )}
            <div className="aivo-material-text">
              {pages.lines.map((line, i) =>
                /^adult(?: setup)?:/i.test(line) ? (
                  <details className="aivo-disclosure" key={i}>
                    <summary>Partner setup</summary>
                    <p>{line.replace(/^adult(?: setup)?:\s*/i, '')}</p>
                  </details>
                ) : (
                  <p key={i}>{line}</p>
                ),
              )}
            </div>
            {pages.page === 0 &&
              studio.table &&
              studio.table.rows.length > 0 && (
                <div
                  className="aivo-table-wrap"
                  role="region"
                  aria-label={studio.table.caption}
                  tabIndex={0}
                >
                  <table>
                    <caption>{studio.table.caption}</caption>
                    <thead>
                      <tr>
                        {studio.table.rows[0].map((cell, i) => (
                          <th scope="col" key={i}>
                            {cell}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {studio.table.rows.slice(1).map((row, r) => (
                        <tr key={r}>
                          {row.map((cell, i) =>
                            i === 0 ? (
                              <th scope="row" key={i}>
                                {cell}
                              </th>
                            ) : (
                              <td key={i}>{cell}</td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            {pages.count > 1 && (
              <div
                role="group"
                aria-label="Material parts"
                className="aivo-actions"
              >
                <button
                  type="button"
                  disabled={pages.page === 0}
                  onClick={() => changeMaterial(pages.previous)}
                >
                  Previous part
                </button>
                <button
                  type="button"
                  disabled={pages.page === pages.count - 1}
                  onClick={() => changeMaterial(pages.next)}
                >
                  Next part
                </button>
              </div>
            )}
            <StudioAudioClips clips={studio.audio} onPlay={audio.play} />
            <div className="aivo-actions">
              {presentation && canRead && (
                <button
                  type="button"
                  className="aivo-btn"
                  onClick={() =>
                    audio.play({
                      label: 'Direction',
                      text: studio.goal,
                      language: 'en',
                    })
                  }
                >
                  Hear the direction
                </button>
              )}
              {canRead && (
                <button
                  type="button"
                  className="aivo-btn"
                  onClick={() =>
                    audio.play({
                      label: 'Direction',
                      text: presentation
                        ? pages.lines
                            .filter((line) => !/^adult(?: setup)?:/i.test(line))
                            .join(' ') || studio.goal
                        : studio.goal,
                      language: 'en',
                    })
                  }
                >
                  {presentation ? 'Hear this part' : 'Hear the direction'}
                </button>
              )}
              {!s.hintUsed && (
                <button
                  type="button"
                  className="aivo-btn"
                  disabled={!ready}
                  aria-controls={hintId}
                  onClick={view.hint}
                >
                  Give me a hint
                </button>
              )}
            </div>
            {presentation && !speechAvailable && (
              <p className="aivo-minor">
                Read-aloud is unavailable on this device. A partner can read the
                material with you.
              </p>
            )}
            {audio.message && (
              <div className="aivo-audio-status">
                <span role="status">{audio.message}</span>
                <button
                  className="aivo-inline-action"
                  type="button"
                  onClick={audio.stop}
                >
                  Stop audio
                </button>
              </div>
            )}
            {s.hintUsed && (
              <aside className="aivo-hint" id={hintId} role="status">
                <strong>Hint</strong>
                <p>{studio.hint}</p>
                {canRead && <button type="button" onClick={() => audio.play({ label: 'Hint', text: studio.hint, language: 'en' })}>Hear the hint</button>}
              </aside>
            )}
            {presentation ? (
              <p className="aivo-access-cue">{studio.access}</p>
            ) : (
              <details className="aivo-disclosure">
                <summary>Ways to take part</summary>
                <p>{studio.access}</p>
              </details>
            )}
          </section>
        )}
        {pages.workVisible && (
          <section className="aivo-work-card">
            <header className="aivo-card-head">
              <h2>{appearance.work}</h2>
              <span className="aivo-status">
                {ready ? status : 'Opening draft'}
              </span>
            </header>
            {!ready && !error && (
              <p role="status" className="aivo-minor">
                Opening your workspace…
              </p>
            )}
            {ready && (
              <>
                {presentation && canRead && (
                  <button
                    type="button"
                    className="aivo-inline-action"
                    onClick={() =>
                      audio.play({
                        label: 'Work prompt',
                        text: studio.label,
                        language: 'en',
                      })
                    }
                  >
                    Hear the work prompt
                  </button>
                )}
                {pages.focus && audio.message && (
                  <div className="aivo-audio-status">
                    <span role="status">{audio.message}</span>
                    <button
                      type="button"
                      className="aivo-inline-action"
                      onClick={audio.stop}
                    >
                      Stop audio
                    </button>
                  </div>
                )}
                {cue && <p className="aivo-access-cue">{cue}</p>}
                {inspectBeforeResponding && instrument}
                <StudioWorkSurface
                  studio={studio}
                  inputModes={presentation?.inputModes}
                  work={s.work}
                  onChange={view.edit}
                  canObserve={canObserve}
                />
                {!inspectBeforeResponding && instrument}
                <div className="aivo-actions">
                  <button
                    type="button"
                    className="aivo-primary"
                    disabled={busy}
                    onClick={view.check}
                  >
                    {busy ? 'Checking…' : nextLabel}
                  </button>
                  {accepted && !s.transferOpen && (
                    <button
                      className="aivo-btn"
                      type="button"
                      onClick={() => {
                        openedFresh.current = true;
                        view.openTransfer();
                      }}
                    >
                      Try a fresh task
                    </button>
                  )}
                </div>
                {Coach && <Coach attempt={view.practiceAttempt} canRevise={s.check?.status === "revise"}
                  onRevise={() => view.edit(s.work)} />}
                {s.check && (
                  <div
                    className="aivo-check"
                    data-status={s.check.status}
                    role="status"
                  >
                    <p>{s.check.message}</p>
                    {canRead && <button type="button" onClick={() => audio.play({ label: 'Feedback', text: [s.check?.message, accepted && studio.feedback].filter(Boolean).join(' '), language: 'en' })}>Hear feedback</button>}
                    {accepted &&
                      studio.feedback &&
                      s.check.message !== studio.feedback && (
                        <p>{studio.feedback}</p>
                      )}
                  </div>
                )}
                <StudioRevision
                  studio={studio}
                  first={s.first}
                  last={s.last}
                  canObserve={canObserve}
                />
                {s.transferOpen && (
                  <div ref={freshHeading} tabIndex={-1}>
                    <NewTask
                      studio={studio}
                      view={view}
                      audio={audio}
                      canRead={canRead}
                      presentation={presentation}
                      canObserve={canObserve}
                    />
                  </div>
                )}
              </>
            )}
            {error && (
              <div role="alert" className="aivo-error">
                <p>{error}</p>
                {saveState === 'error' && (
                  <button
                    className="aivo-btn"
                    type="button"
                    onClick={view.retrySave}
                  >
                    {ready ? 'Retry saving' : 'Retry opening draft'}
                  </button>
                )}
              </div>
            )}
            <p className="aivo-save-status" role="status">
              {saveMessage}
            </p>
          </section>
        )}
      </div>
      {onBack && (
        <footer className="aivo-lesson-foot">
          <button
            type="button"
            className="aivo-inline-action"
            disabled={blocked}
            onClick={leave}
          >
            {saveState === 'error' || !hasDraft
              ? backLabel || 'Return to studios'
              : 'Save and take a break'}
          </button>
        </footer>
      )}
    </section>
  );
}

export function LessonWorkspaceScreen(props: LessonWorkspaceScreenProps) {
  const { studio, learnerKey } = props;
  return (
    <Workspace
      key={JSON.stringify([
        learnerKey,
        studio.id,
        studio.version,
        studio.instanceKey,
      ])}
      {...props}
    />
  );
}
