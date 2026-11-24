import * as React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { NativeJourneyView } from '../../adultJourney/NativeJourneyView';
import type { ScreenModel } from '@aivo/adult-journeys';

const model: ScreenModel = {
  id: 'TH2',
  title: 'Session evidence',
  panels: [
    {
      title: 'Sharing',
      items: [
        { kind: 'input', key: 'evidence', label: 'Your note', inputType: 'multiline' },
        {
          kind: 'select',
          key: 'audience',
          label: 'Audience',
          options: [
            { value: 'team', label: 'Care team' },
            { value: 'self', label: 'Only me' },
          ],
        },
        { kind: 'check', key: 'confirm', label: 'Confirm audience' },
        {
          kind: 'controls',
          controls: [
            { label: 'Save note', action: { kind: 'command', name: 'save' } },
            { label: 'Back', action: { kind: 'back' } },
          ],
        },
      ],
    },
  ],
};
test('native fields, radios and checkboxes emit exact values; busy controls cannot submit', () => {
  const setValue = jest.fn(),
    run = jest.fn();
  const view = render(
    <NativeJourneyView
      model={model}
      values={{ audience: 'self' }}
      setValue={setValue}
      run={run}
      busy={false}
    />,
  );
  fireEvent.changeText(view.getByLabelText('Your note'), 'Learner explained the pattern.');
  fireEvent.press(view.getByRole('radio', { name: 'Care team' }));
  fireEvent.press(view.getByRole('checkbox', { name: 'Confirm audience' }));
  expect(setValue.mock.calls).toEqual([
    ['evidence', 'Learner explained the pattern.'],
    ['audience', 'team'],
    ['confirm', 'true'],
  ]);
  fireEvent.press(view.getByRole('button', { name: 'Save note' }));
  expect(run).toHaveBeenCalledWith({ kind: 'command', name: 'save' });
  view.rerender(
    <NativeJourneyView
      model={model}
      values={{ audience: 'team', confirm: 'true' }}
      setValue={setValue}
      run={run}
      busy
    />,
  );
  expect(view.getByRole('radio', { name: 'Care team' }).props.accessibilityState.checked).toBe(true);
  expect(view.getByRole('checkbox', { name: 'Confirm audience' }).props.accessibilityState.checked).toBe(
    true,
  );
  fireEvent.press(view.getByRole('button', { name: 'Save note' }));
  expect(run).toHaveBeenCalledTimes(1);
});
