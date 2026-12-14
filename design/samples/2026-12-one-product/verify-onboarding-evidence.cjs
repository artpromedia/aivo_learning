// Run offline with Playwright. Pass an alternate sample directory to compare revisions.
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(require.resolve('playwright', {
  paths: [__dirname, path.resolve(__dirname, '../../../e2e')],
}));
const root = path.resolve(process.argv[2] || __dirname);
const sizes = [[390,844], [834,1194], [1112,834], [1440,960]];
const errors = [];
let passed = 0, failed = 0;
async function check(browser, ar, width, height) {
  const page = await browser.newPage({viewport:{width,height}, reducedMotion:'reduce'});
  const file = ar ? '-ar.html' : '.html';
  const el = selector => page.locator(selector);
  const focus = locator => locator.evaluate(node => node === document.activeElement);
  const fits = async () => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  };
  page.setDefaultTimeout(3000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route(/^https?:/, route => { errors.push('Remote request'); return route.abort(); });
  async function test(slug, hash, name, verify) {
    try {
      await page.goto(pathToFileURL(path.join(root, slug+file)).href + hash);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await el('html').getAttribute('dir'), ar ? 'rtl' : 'ltr');
      await fits();
      await verify();
      passed++;
    } catch (error) {
      failed++;
      errors.push(slug+file+' '+width+' '+name+' '+error.message);
    }
  }
  await test('onboarding', '#plan', 'tiers', async () => {
    assert.deepEqual(await el('#plan .entry-switch span').allTextContents(), ['Free','Pro','Premium']);
    assert.equal(await el('#plan :checked').getAttribute('value'), '0');
  });
  for (const [label, destination, effect] of [
    [ar ? 'موافقة' : 'Approve', 'setup-pin', ar ? /رمز/ : /PIN/],
    [ar ? 'اسأل الفريق' : 'Ask the team', 'ask', ar ? /قيد الانتظار/ : /pending/],
    [ar ? 'رفض' : 'Decline', 'revise', ar ? /معلّقًا/ : /on hold/],
  ]) {
    await test('onboarding', '#profile', label, async () => {
      const choice = el('#profile').getByText(label, {exact:true});
      const dialog = el('#confirm-action');
      const cancel = dialog.locator('[value="cancel"]');
      const confirm = dialog.locator('[value="confirm"]');
      assert.match(await el('#profile .ai').innerText(), ar ? /جو لين/ : /Jo Lane/);
      async function dismiss(action) {
        // Native dialog close events are queued after the dialog becomes hidden.
        const state = await dialog.evaluateHandle(node => {
          const event = {closed: false};
          node.addEventListener('close', () => event.closed = true, {once:true});
          return event;
        });
        await action();
        await page.waitForFunction(event => event.closed, state);
        await state.dispose();
        assert(await focus(choice));
        assert.equal(new URL(page.url()).hash, '#profile');
      }
      await choice.click();
      assert.equal(await dialog.isVisible(), true, 'One click must open a confirmation');
      assert.equal(new URL(page.url()).hash, '#profile');
      assert.equal(await el('#confirm-choice').innerText(), label);
      assert.match(await el('#confirm-effect').innerText(), effect);
      assert(await focus(cancel));
      await fits();
      await dismiss(() => page.keyboard.press('Escape'));
      await choice.press('Enter');
      await dismiss(() => cancel.click());
      await page.mouse.move(0,0);
      const buttons = await el('#profile button').evaluateAll(nodes => nodes.map(node => {
        const {backgroundColor, color, fontWeight} = getComputedStyle(node);
        return [node.offsetWidth, node.offsetHeight, backgroundColor, color, fontWeight];
      }));
      assert.equal(buttons.length, 3);
      assert(buttons.every(([w,h]) => w >= 44 && h >= 44));
      for (const style of buttons) assert.deepEqual(style, buttons[0]);
      await choice.press('Space');
      await confirm.press('Enter');
      await el('#'+destination).waitFor({state:'visible'});
      assert(await focus(el('#title-'+destination)));
      assert((await el('.switch-language').getAttribute('href')).endsWith('#'+destination));
      await fits();
      await el('#'+destination+' a[href="#profile"]').click();
      await el('#profile').waitFor({state:'visible'});
      assert.equal(await el('#profile .announcement:visible').count(), 0);
    });
  }
  for (const tab of ['#overview', '#goals']) {
    await test('iep-workspace', tab, tab, async () => {
      // Match the two recorded activities in the learner record's case-progress tables.
      const items = el(tab+' .queue .item');
      const expected = ar ? [
        ['كيم ت.', '٨ ديسمبر ٢٠٢٦', 'بشكل مستقل ٣', 'بتلميح ١'],
        ['نور ب.', '١١ ديسمبر ٢٠٢٦', 'بشكل مستقل ٢', 'بعد عرض الطريقة ١'],
      ] : [
        ['Kim T.', 'Dec 8, 2026', 'Did it alone 3', 'With a prompt 1'],
        ['Noor B.', 'Dec 11, 2026', 'Did it alone 2', 'Shown how 1'],
      ];
      for (const [i, values] of expected.entries()) {
        const item = items.nth(i);
        const text = (await item.innerText()).replace(/\s+/g,' ');
        for (const value of values) assert(text.includes(value), 'Missing '+value);
        assert.equal(await item.locator('.key:visible').count(), 2);
      }
      assert.match(await items.nth(2).innerText(), ar ? /لم يُقَس/ : /Not measured/);
    });
  }
  await test('teacher-class', '', 'restricted status', async () => {
    const rows = el('[data-ed-roster] tbody tr');
    const status = ar ? 'الحالة محجوبة' : 'Status restricted';
    const active = ar ? 'سارية' : 'In force';
    const statuses = await rows.locator('td:nth-child(3)').allInnerTexts();
    assert.deepEqual(statuses.map(s => s.trim()), [active, status, status, active]);
    for (const i of [1, 2]) {
      assert.equal(await rows.nth(i).locator('a').count(), 0);
      assert.match(await rows.nth(i).innerText(), ar ? /وصول محدود/ : /Limited access/);
    }
  });
  await page.close();
}
(async () => {
  const options = process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {};
  const browser = await chromium.launch(options);
  try {
    for (const [width,height] of sizes) {
      await Promise.all([false,true].map(ar => check(browser, ar, width, height)));
    }
  } finally {
    await browser.close();
  }
  console.log(passed+' offline checks passed, '+failed+' failed.');
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
})().catch(error => { console.error(error); process.exitCode = 1; });
