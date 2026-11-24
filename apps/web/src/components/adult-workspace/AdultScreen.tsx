'use client';

import * as React from 'react';
import type { Action, Control, Item, JourneyContext, Route, ScreenModel, Values } from '@aivo/adult-journeys';
import { AivoLogo } from '@/components/brand/AivoLogo';
import styles from './workspace.module.css';
import { workspaceHref } from './route';

export interface AdultScreenProps {
  model: ScreenModel;
  route: Route;
  context: JourneyContext | null;
  values: Values;
  busy: boolean;
  homeHref: string;
  onBack?(): void;
  schoolMembershipId?: string;
  setValue(key: string, value: string): void;
  run(action: Action): void;
}

interface Inputs {
  values: Values;
  setValue: AdultScreenProps['setValue'];
  run: AdultScreenProps['run'];
  busy: boolean;
}

function ActionButton({ control, busy, run }: { control: Control } & Pick<Inputs, 'busy' | 'run'>) {
  return <button type="button" className={styles.button} data-tone={control.tone ?? 'secondary'}
    disabled={busy || control.disabled} onClick={() => run(control.action)}>{control.label}</button>;
}

function ModelItem({ item, inputs }: { item: Item; inputs: Inputs }) {
  const id = React.useId();
  switch (item.kind) {
    case 'text': return <p className={item.muted ? styles.muted : undefined}>{item.text}</p>;
    case 'badge': return <span className={styles.badge} data-tone={item.tone}>{item.text}</span>;
    case 'row': return <div className={styles.row}><dl><dt>{item.label}</dt><dd>{item.value}</dd></dl>
      {item.control && <ActionButton control={item.control} {...inputs}/>}</div>;
    case 'controls': return <div className={styles.actions}>{item.controls.map((control, index) =>
      <ActionButton key={control.label + index} control={control} {...inputs}/>)}</div>;
    case 'check': return <label className={styles.check}><input type="checkbox" disabled={inputs.busy}
      checked={inputs.values[item.key] === undefined ? Boolean(item.checked) : inputs.values[item.key] === 'true'}
      onChange={event => inputs.setValue(item.key, String(event.currentTarget.checked))}/>{item.label}</label>;
    case 'select': return <div className={styles.field}><label htmlFor={id}>{item.label}{item.required && ' (required)'}</label>
      <select id={id} required={item.required} disabled={inputs.busy} value={inputs.values[item.key] ?? item.value ?? ''}
        onChange={event => inputs.setValue(item.key, event.currentTarget.value)}>
        {item.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>;
    case 'input': {
      const props = { id, required: item.required, disabled: inputs.busy, value: inputs.values[item.key] ?? item.value ?? '',
        'aria-describedby': item.hint ? id + '-hint' : undefined,
        onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => inputs.setValue(item.key, event.currentTarget.value) };
      return <div className={styles.field}><label htmlFor={id}>{item.label}{item.required && ' (required)'}</label>
        {item.inputType === 'multiline' ? <textarea rows={4} {...props}/> : <input type={item.inputType ?? 'text'} {...props}/>}
        {item.hint && <small id={id + '-hint'}>{item.hint}</small>}</div>;
    }
  }
}

type Destination = { label: string; route: Route };
function allowedDestinations(context: JourneyContext): Destination[] {
  const scoped = { learnerId: context.learnerId, source: context.source };
  const out: Destination[] = [];
  const add = (label: string, screen: Route['screen'], bind = true) => out.push({ label, route: { screen, ...(bind ? scoped : {}) } });
  const has = (...permissions: string[]) => permissions.some(p => context.permissions.includes(p));
  if (context.learnerId && context.source) {
    const home = context.role === 'second' || context.role === 'parent' && context.source === 'district' ? 'P2'
      : ({ parent: 'P1', teacher: 'T1', therapist: 'TH1', caregiver: 'C1', second: 'P2' } as const)[context.role];
    add('Overview', home);
    if (context.role === 'teacher' && has('Roster') && context.source === 'district') {
      add('My roster', 'T2');
      out.push({ label: 'School support team', route: { screen:'ST1', ...scoped } });
      out.push({ label: 'Guardian contact request', route: { screen:'INV1', ...scoped, subview:'guardian-request' } });
    }
    if (context.role === 'therapist' && has('Session notes', 'Shared goals')) add('Goals and notes', 'TH2');
    if (has('Progress', 'Lesson work')) add('Progress and work', 'W1');
    if (has('Homework summary')) add('Homework', 'W2');
    if (context.verifiedParent && has('Team')) add('Learner team', 'TM1');
    if (has('Messages')) add('Messages', 'M1');
    if (has('Notifications')) add('Notifications', 'N1');
  }
  add('Change workspace', 'AC1', false);
  add('Settings', 'S1', Boolean(context.learnerId));
  if (context.householdOwner || context.verifiedParent) add(context.householdOwner ? 'Household billing' : context.source === 'district' ? 'School sponsorship' : 'Learner plan', 'B1');
  return out;
}

function WorkspaceLinks({ items, active, schoolMembershipId }: { items: readonly Destination[]; active: Route['screen']; schoolMembershipId?:string }) {
  return <>{items.map(item => <a key={item.route.screen} className={styles.navLink} href={schoolMembershipId ? item.route.screen==='AC1' ? workspaceHref({screen:'AC1', subview:'school-staff'}) : workspaceHref(item.route)+'&schoolMembership='+encodeURIComponent(schoolMembershipId) : workspaceHref(item.route)}
    aria-current={item.route.screen === active ? 'page' : undefined}>{item.label}</a>)}</>;
}

export function AdultScreen({ model, route, context, homeHref, onBack, schoolMembershipId, ...inputs }: AdultScreenProps) {
  const heading = React.useRef<HTMLHeadingElement>(null);
  const location = [route.screen, route.learnerId, route.source, route.recordId, route.subview, route.revision].join('|');
  const previousLocation = React.useRef(location);
  React.useEffect(() => {
    if (previousLocation.current !== location) heading.current?.focus();
    previousLocation.current = location;
  }, [location]);
  const privateEntry = route.screen.startsWith('INV') || ['A1','A2','AC3','SYS1'].includes(model.id);
  const scopeMatches = (!route.learnerId || route.learnerId === context?.learnerId)
    && (!route.source || route.source === context?.source);
  const showShell = Boolean(context && scopeMatches && !privateEntry);
  const links = context && showShell ? allowedDestinations(context) : [];
  return <div className={styles.frame} data-adult-screen={model.id} data-shell={showShell || undefined}>
    <a href="#adult-workspace-main" className={styles.skip}>Skip to workspace</a>
    {showShell && <aside className={styles.sidebar}><AivoLogo variant="purple" className={styles.brand}/>
      <nav aria-label="Workspace navigation"><WorkspaceLinks items={links} active={route.screen} schoolMembershipId={schoolMembershipId}/></nav>
      <div className={styles.account}>{context?.displayName}</div></aside>}
    <div className={styles.column}><header className={styles.topbar}><AivoLogo variant="purple" className={styles.topBrand}/>
      {showShell && <div className={styles.context}>{[context?.learnerName, context?.sourceName].filter(Boolean).join(' · ') || 'Adult workspace'}</div>}
      <div className={styles.actions}>{onBack && <button className={styles.button} type="button" onClick={onBack}>Back</button>}
        <a href={homeHref} className={styles.home}>My home</a></div></header>
    <main id="adult-workspace-main" className={styles.page} aria-labelledby="adult-heading">
      <h1 ref={heading} tabIndex={-1} id="adult-heading">{model.title}</h1>
      {model.description && <p className={styles.description}>{model.description}</p>}
      <div role="status" aria-live="polite" className={styles.status}>{model.notice || (inputs.busy ? 'Loading workspace…' : '')}</div>
      <div className={styles.grid} aria-busy={inputs.busy}>{model.panels.map((panel, index) =>
        <section key={index} className={styles.panel} data-variant={panel.variant} aria-labelledby={'adult-panel-' + index}>
          <h2 id={'adult-panel-' + index}>{panel.title}</h2>{panel.items.map((item, pos) =>
            <ModelItem key={item.kind + ('key' in item ? item.key : pos)} item={item} inputs={inputs}/>)}</section>)}</div>
    </main>
    {showShell && <nav className={styles.mobileNav} aria-label="Phone navigation">
      <WorkspaceLinks items={links.slice(0, 3)} active={route.screen} schoolMembershipId={schoolMembershipId}/>{links.length > 3 && <details className={styles.more}>
        <summary>Menu</summary><div><WorkspaceLinks items={links.slice(3)} active={route.screen} schoolMembershipId={schoolMembershipId}/></div></details>}
    </nav>}</div></div>;
}
