// Local interaction checks for the six invitation regressions in finding 29.10.
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium} = require(require.resolve('playwright', {paths:[__dirname, path.resolve(__dirname, '../../../e2e')]}));
const base = path.resolve(process.argv[2] || __dirname);
const sizes = [[390,844], [834,1194], [1112,834], [1440,960]];
const failures = [];
let checks = 0;

async function review(browser, locale, width, height) {
  const page = await browser.newPage({viewport:{width, height}, reducedMotion:'reduce'});
  page.setDefaultTimeout(3000);
  page.on('pageerror', error => failures.push(error.message));
  await page.route(/^https?:/, route => { failures.push('Unexpected network request'); return route.abort(); });
  const suffix = locale === 'ar' ? '-ar.html' : '.html';
  const el = selector => page.locator(selector);
  const go = action => el('[data-go="' + action + '"]').first().click();
  const link = action => el('[data-link="' + action + '"]').click();
  const submit = () => el('[type=submit]').click();
  const filter = el('[name=filter]');
  const number = new Intl.NumberFormat(locale === 'ar' ? 'ar-u-nu-arab' : 'en').format;

  async function test(label, slug, hash, exercise) {
    checks++;
    try {
      await page.goto('about:blank');
      await page.goto(pathToFileURL(path.join(base, slug + suffix)).href + hash);
      await exercise();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Page overflows');
    } catch (err) {
      failures.push([locale, width, slug, label, err.message].join(' '));
    }
  }

  try {
    await test('Withdrawal reason', 'school-link', '#link-start', async () => {
      const preview = async () => {
        await el('#link-destination').check();
        await link('preview');
        await go('link-withdraw');
      };
      const reason = el('#link-reason');
      const commit = el('[data-link=withdraw]');
      const text = 'Sample </textarea> & "details"\nسبب تجريبي';
      await preview();
      await reason.fill(text);
      await go('link-preview');
      assert(!(await el('main').innerText()).includes('Sample </textarea>'));
      await go('link-withdraw');
      assert.equal(await reason.inputValue(), text);
      assert(await commit.isEnabled());
      await reason.fill('  ');
      assert(await commit.isDisabled());
      await reason.fill(text);
      await link('withdraw');
      await link('reset');
      await preview();
      assert.equal(await reason.inputValue(), '');
      assert(await commit.isDisabled());
    });

    for (const slug of ['family-invitations', 'district-invitations', 'school-link']) {
      await test('Compose draft', slug, '', async () => {
        const fields = () => page.evaluate(() => [...new FormData(document.getElementById('create'))]);
        const initial = await fields();
        if (slug === 'district-invitations') {
          await el('[name=role]').selectOption('TEACHER');
          await el('[name=school]').selectOption('lake');
        } else await el('[name=learner]').selectOption('mia');
        if (slug === 'family-invitations') {
          await el('[value=parent-caregiver]').check();
          await submit();
          await el('[name=duration]').selectOption('30-days');
          await el('[value=goals]').check();
          await go('new');
        }
        if (slug !== 'school-link') await el('[name=name]').fill('Sample & "Example"');
        await el('[name=email]').fill('Reviewer@example.test');
        const draft = await fields();
        await go('manage');
        await go('fresh');
        assert.deepEqual(await fields(), draft);
        await submit();
        if (slug === 'family-invitations') {
          assert.equal(await el('[name=duration]').inputValue(), '30-days');
          assert(await el('[value=goals]').isChecked());
          await submit();
        }
        await go('send');
        await go('manage');
        await go('fresh');
        assert.deepEqual(await fields(), initial, 'Saved invitation should start a clean draft');
      });

      await test('Activity list', slug, '#manage', async () => {
        const items = page.getByRole('listitem').filter({has:el('article')});
        assert.equal(await items.count(), 5);
        await filter.selectOption('pending');
        assert.equal(await items.count(), 2);
      });

      await test('Return focus', slug, '#manage', async () => {
        await filter.selectOption('pending');
        for (const action of ['withdraw:2', 'resend:2']) {
          const button = el('[data-go="' + action + '"]');
          await button.press('Enter');
          await el('[data-go=manage]').press('Enter');
          assert.equal(await filter.inputValue(), 'pending');
          assert(await button.evaluate(node => node === document.activeElement && node.matches(':focus-visible')));
          assert(await button.evaluate(node => {
            const rect = node.getBoundingClientRect();
            return rect.top >= 0 && rect.bottom <= innerHeight;
          }), 'Focus is outside the viewport');
        }
      });

      await test('Filter feedback', slug, '#manage', async () => {
        const region = page.getByRole('status');
        assert.equal(await region.count(), 1);
        const live = await region.elementHandle();
        await filter.focus();
        for (const [state, count] of [['accepted',1], ['expired',1], ['declined',0], ['pending',2], ['all',5]]) {
          await filter.selectOption(state);
          assert(await filter.evaluate(node => document.activeElement === node));
          assert(await live.evaluate(node => node.isConnected), 'Live region was replaced');
          const summary = await live.innerText();
          assert(summary.includes(await el('option:checked').innerText()));
          assert(summary.includes(number(count)));
          assert.equal(await el('article').count(), count);
        }
        await filter.selectOption('declined');
        await go('show-all');
        assert(await filter.evaluate(node => document.activeElement === node && node.value === 'all'));
        assert(await live.evaluate(node => node.isConnected));
        assert.equal(await el('article').count(), 5);
      });
    }

    for (const outcome of ['roster-match', 'roster-returning', 'roster-wait']) {
      await test('Guardian decisions ' + outcome, 'school-link', '#receive', async () => {
        for (const step of ['verify', 'existing', 'verified']) await go(step);
        if (outcome !== 'roster-match') await el('main summary').first().click();
        await go(outcome);
        if (outcome === 'roster-wait') await go('roster-approved');
        await page.mouse.move(0, 0);
        const appearance = action => el('[data-go="' + action + '"]').evaluate(node => {
          const style = getComputedStyle(node);
          return [style.backgroundColor, style.color, style.border, style.fontWeight, style.fontSize];
        });
        assert.deepEqual(await appearance('roster-confirm'), await appearance('roster-decline'));
      });
    }
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {});
  try {
    for (const size of sizes) await Promise.all(['en','ar'].map(locale => review(browser, locale, ...size)));
    console.log({checks, errors:failures.length});
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
