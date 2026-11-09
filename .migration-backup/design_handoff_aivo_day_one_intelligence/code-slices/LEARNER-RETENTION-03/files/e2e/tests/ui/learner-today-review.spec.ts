import { expect, test } from '@playwright/test';

// LEARNER-TODAY-01 + LEARNER-RETENTION-03 journey against a stubbed plan service.
// Run with these route mocks until the 28-… backend endpoints land.
const plan = {
  state: 'live',
  data: {
    planId: 'plan_1', greetingName: 'Maya', ageBand: 'older', estMinutesTotal: 25, sourceState: 'live',
    items: [
      { id: 'i1', kind: 'review', tutor: { id: 'spark', name: 'Spark', emoji: '🔬', color: '#F59E0B' },
        title: 'Water cycle quick check', meta: 'Spark · Science · 3 min', estMinutes: 3, modes: ['type'],
        required: false, itemState: 'ready', href: '/learner/review/rc1',
        whyThis: { sections: [{ headingKey: 'whyNow', body: 'You remembered this before.' }], evidence: [], choices: [], footer: 'Reviews are short on purpose.', ctaLabelKey: 'startNow' } },
    ],
  },
};
const check = {
  state: 'live',
  data: { id: 'rc1', tutor: plan.data.items[0].tutor, subjectLabel: 'Science', delayDays: 12, estMinutes: 3,
    prompt: 'Where does the water in clouds mostly come from?',
    choices: [{ id: 'c1', label: 'Evaporation' }, { id: 'c2', label: 'Rain falling up' }, { id: 'c3', label: 'Only plants' }],
    supportBody: 'Think of a puddle on a sunny day.' },
};

test('today → why-this → review → remembered', async ({ page }) => {
  await page.route('**/api/learn/plan/today', (r) => r.fulfill({ json: plan }));
  await page.route('**/api/learn/plan/today/items/*/start', (r) => r.fulfill({ json: { receipt: { id: 'OP-1', kind: 'start', actor: 'learner', at: new Date().toISOString() } } }));
  await page.route('**/api/learn/retention/checks/rc1', (r) => r.fulfill({ json: check }));
  await page.route('**/api/learn/retention/checks/rc1/respond', (r) => r.fulfill({ json: { receipt: { id: 'OP-2', kind: 'review', actor: 'learner', at: new Date().toISOString() } } }));

  await page.goto('/learner');
  await expect(page.getByText('Water cycle quick check')).toBeVisible();
  await page.getByRole('button', { name: 'Why this next?' }).click();
  await expect(page.getByRole('dialog', { name: 'Why this next' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page).toHaveURL(/learner\/review\/rc1/);
  await page.getByTestId('review-choice-0').click();
  await expect(page.getByTestId('review-result-remembered')).toBeVisible();
});

test('plan endpoint missing → honest unavailable state, no crash', async ({ page }) => {
  await page.route('**/api/learn/plan/today', (r) => r.fulfill({ status: 404, json: {} }));
  await page.goto('/learner');
  await expect(page.getByText('Your plan is catching up')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
});
