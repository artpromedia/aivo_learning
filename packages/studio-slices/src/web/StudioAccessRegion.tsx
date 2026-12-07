'use client';
import * as React from 'react';
import './StudioAccess.css';

const StepAccessContext = React.createContext<((enabled: boolean) => void) | null>(null);
export function useStudioSwitchRequirement(required?: boolean) {
  const setRequired = React.useContext(StepAccessContext);
  React.useEffect(() => { setRequired?.(required === true); return () => setRequired?.(false); }, [required, setRequired]);
}

const controls = 'button, a[href], summary, select, input[type="checkbox"], input[type="radio"], [role="button"], [role="gridcell"][tabindex]';
const hidden = '[hidden], [inert], [aria-hidden="true"], [aria-disabled="true"], :disabled';
function visible(control: HTMLElement) {
  if (control.closest(hidden)) return false;
  const details = control.closest('details:not([open])');
  if (details && !details.querySelector('summary')?.contains(control)) return false;
  for (let node: HTMLElement | null = control; node; node = node.parentElement) {
    const css = window.getComputedStyle(node);
    if (css.display === 'none' || css.visibility === 'hidden') return false;
  }
  return true;
}

export function StudioAccessRegion({ children, scan, delay = 1000, scanInstructions, externalScanner = false }: {
  children: React.ReactNode; scan?: 'switch_1' | 'switch_2'; delay?: number;
  scanInstructions?: { switch_1: string; switch_2: string };
  /** True when an outer access provider already owns switch scanning. */
  externalScanner?: boolean;
}) {
  const parentScan = React.useContext(StepAccessContext);
  const root = React.useRef<HTMLDivElement>(null);
  const [required, setRequired] = React.useState(false);
  const method = externalScanner ? undefined : (scan ?? (required ? 'switch_1' : undefined));
  React.useEffect(() => {
    if (!parentScan || !method) return;
    parentScan(true); return () => parentScan(false);
  }, [parentScan, method]);
  React.useEffect(() => {
    const region = root.current;
    if (!region || !method || parentScan || externalScanner) return;
    let highlighted: HTMLElement | null = null;
    let tabbing = false;
    let targets: HTMLElement[] = [];
    function mark(next: HTMLElement | null) {
      if (next === highlighted) return;
      if (highlighted) delete highlighted.dataset.scanHighlighted;
      highlighted = next;
      if (next) {
        next.dataset.scanHighlighted = 'true';
        next.focus({ preventScroll: true });
        next.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
    }
    function scope() {
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[aria-modal="true"][role="dialog"],dialog[open]')).filter(visible);
      return dialogs.at(-1) ?? region!;
    }
    function refresh() {
      targets = Array.from(scope().querySelectorAll<HTMLElement>(controls)).filter(visible);
      if (!tabbing && (!highlighted || !targets.includes(highlighted))) mark(targets[0] ?? null);
    }
    function advance() {
      if (tabbing || document.activeElement?.matches('textarea,input:not([type="radio"]):not([type="checkbox"]),[contenteditable="true"]')) return;
      const index = highlighted ? targets.indexOf(highlighted) : -1;
      mark(targets[(index + 1) % targets.length] ?? null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Tab') {
        tabbing = true;
        mark(null);
        return;
      }
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const source = event.target instanceof HTMLElement ? event.target : null;
      if (source?.closest('textarea,input:not([type="checkbox"]):not([type="radio"]),[contenteditable="true"]')) return;
      if (![' ', 'Enter', 'ArrowRight'].includes(event.key)) return;
      if (tabbing) {
        if (event.key !== 'ArrowRight') return; // Enter and Space operate the focused keyboard control.
        tabbing = false;
        if (source && targets.includes(source)) mark(source);
      }
      refresh();
      if (!highlighted) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'ArrowRight') { advance(); return; }
      if (highlighted instanceof HTMLSelectElement) {
        const options = Array.from(highlighted.options).filter(option => !option.disabled);
        const current = options.findIndex(option => option.selected);
        const next = options[(current + 1) % options.length];
        if (next) { highlighted.value = next.value; highlighted.dispatchEvent(new Event('change', { bubbles: true })); }
      } else highlighted.click();
    }
    const observer = new MutationObserver(refresh);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'aria-modal', 'aria-hidden', 'hidden', 'inert', 'open', 'class', 'style'] });
    refresh();
    const timer = method === 'switch_1' ? window.setInterval(advance, Math.max(250, delay)) : undefined;
    window.addEventListener('keydown', onKey, true);
    return () => {
      observer.disconnect(); window.removeEventListener('keydown', onKey, true); window.clearInterval(timer);
      if (highlighted) delete highlighted.dataset.scanHighlighted;
    };
  }, [method, delay, parentScan]);
  return <StepAccessContext.Provider value={setRequired}><div ref={root} style={{ display: 'contents' }} data-studio-access="" data-switch-method={method}>{method && !parentScan && scanInstructions && <span className="sr-only" role="status">{scanInstructions[method]}</span>}{children}</div></StepAccessContext.Provider>;
}
