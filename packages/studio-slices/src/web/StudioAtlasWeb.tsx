'use client';

import { AivoBrand, BrandProvided, useBrandProvided } from './AivoBrand';
import * as React from 'react';
import type { Grade, ScreenProps, Studio } from '../core/types';
import { StudioLibraryScreen } from './StudioLibraryScreen';
import { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
import './Studio.css';
export { StudioLibraryScreen } from './StudioLibraryScreen';
export { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
export { StudioWorkSurface } from './StudioWorkSurface';

export interface StudioAtlasWebProps extends ScreenProps {
  heroSrc?: string;
  onOpenFieldNotes?: () => void;
  onOpenHomework?: () => void;
  canObserve?: boolean;
  onOpenToday?: (grade: Grade) => void;
  onOpenPersonalized?: () => void;
  initialStudio?: Pick<Studio, 'id' | 'version' | 'instanceKey'>;
}

type SaveStatus = 'loading' | 'saving' | 'saved' | 'error';
const itemKey = (item: Pick<Studio, 'id' | 'version' | 'instanceKey'>) =>
  JSON.stringify([item.id, item.version, item.instanceKey]);

function Atlas({
  catalog,
  learnerKey,
  ports,
  initialGrade,
  initialStudio,
  heroSrc,
  onOpenToday,
  onOpenPersonalized,
  onOpenFieldNotes,
  onOpenHomework,
  canObserve,
  ...audio
}: StudioAtlasWebProps) {
  const [grade, setGrade] = React.useState<Grade>(
    () =>
      catalog.find(
        (x) => initialStudio && itemKey(x) === itemKey(initialStudio),
      )?.grade ??
      initialGrade ??
      catalog.find((x) => x.grade === '3')?.grade ??
      catalog[0]?.grade ??
      '3',
  );
  const [current, setCurrent] = React.useState<string | null>(() =>
    initialStudio ? itemKey(initialStudio) : null,
  );
  const [large, setLarge] = React.useState(false);
  const [save, setSave] = React.useState<{
    status: SaveStatus;
    ready: boolean;
  }>({ status: 'saved', ready: false });
  const inheritedBrand = useBrandProvided();
  const mainId = React.useId();
  const scope = React.useRef<HTMLDivElement>(null);
  const returnTarget = React.useRef({
    id: initialStudio?.id || '',
    version: initialStudio?.version || '',
    instance: initialStudio?.instanceKey || '',
  });
  const studio = catalog.find((item) => itemKey(item) === current);
  React.useEffect(() => {
    if (studio) setGrade(studio.grade);
  }, [studio?.grade]);
  const saved = React.useCallback(
    (status: SaveStatus, ready: boolean) => setSave({ status, ready }),
    [],
  );
  const saving = Boolean(studio && save.status === 'saving');
  const unsaved = Boolean(studio && save.status === 'error' && save.ready);
  React.useEffect(() => {
    if (!saving && !unsaved) return;
    const beforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [saving, unsaved]);
  function navigate(next: () => void) {
    if (saving) return;
    if (
      unsaved &&
      !window.confirm(
        'Your latest changes could not be saved. Leave this studio anyway?',
      )
    )
      return;
    next();
  }
  function closeWorkspace() {
    setCurrent(null);
    setSave({ status: 'saved', ready: false });
  }
  function back() {
    navigate(closeWorkspace);
  }
  React.useEffect(() => {
    if (!studio && returnTarget.current.id) {
      const previous = Array.from(
        scope.current?.querySelectorAll<HTMLButtonElement>(
          '[data-studio-id]',
        ) || [],
      ).find(
        (el) =>
          el.dataset.studioId === returnTarget.current.id &&
          el.dataset.studioVersion === returnTarget.current.version &&
          el.dataset.studioInstance === returnTarget.current.instance,
      );
      (
        previous ||
        scope.current?.querySelector<HTMLButtonElement>(
          '.aivo-gallery-grade-options [aria-pressed="true"]',
        )
      )?.focus();
      returnTarget.current = { id: '', version: '', instance: '' };
    }
  }, [studio]);
  function open(item: Studio) {
    returnTarget.current = {
      id: item.id,
      version: item.version,
      instance: item.instanceKey || '',
    };
    setCurrent(itemKey(item));
  }
  return (
    <div className="aivo-studio-shell" ref={scope} data-large={large}>
      <a className="aivo-skip" href={'#' + mainId}>
        Skip to activity
      </a>
      <header className="aivo-mast">
        <div className="aivo-mast-inner">
          {!inheritedBrand && (
            <button
              className="aivo-brand"
              type="button"
              onClick={back}
              disabled={saving}
              aria-label="AIVO Learning studio library"
            >
              <AivoBrand />
            </button>
          )}
          <nav aria-label="Learning tools">
            <button
              type="button"
              className="aivo-nav-current"
              onClick={back}
              disabled={saving}
              aria-current={!studio ? 'page' : undefined}
            >
              Studio library
            </button>
            {onOpenPersonalized && (
              <button
                type="button"
                disabled={saving}
                onClick={() => navigate(onOpenPersonalized)}
              >
                Personalized lessons
              </button>
            )}
            {onOpenToday && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  navigate(() => onOpenToday(studio?.grade || grade))
                }
              >
                Today
              </button>
            )}
            {onOpenFieldNotes && (
              <button
                type="button"
                disabled={saving}
                onClick={() => navigate(onOpenFieldNotes)}
              >
                Field Notes
              </button>
            )}
            {onOpenHomework && (
              <button
                type="button"
                disabled={saving}
                onClick={() => navigate(onOpenHomework)}
              >
                Homework helper
              </button>
            )}
          </nav>
          <button
            type="button"
            aria-pressed={large}
            className="aivo-type-button"
            onClick={() => setLarge(!large)}
          >
            <span aria-hidden="true">Aa</span> Larger text
          </button>
        </div>
      </header>
      <BrandProvided>
        <main id={mainId} className="aivo-page" tabIndex={-1}>
          {studio ? (
            <LessonWorkspaceScreen
              key={JSON.stringify([learnerKey, current])}
              studio={studio}
              learnerKey={learnerKey}
              ports={ports}
              {...audio}
              canObserve={canObserve}
              onBack={closeWorkspace}
              onPersistenceChange={saved}
            />
          ) : (
            <StudioLibraryScreen
              catalog={catalog}
              grade={grade}
              onGradeChange={setGrade}
              onOpen={open}
              heroSrc={heroSrc}
            />
          )}
        </main>
      </BrandProvided>
    </div>
  );
}

export function StudioAtlasWeb(props: StudioAtlasWebProps) {
  return <Atlas key={props.learnerKey} {...props} />;
}
