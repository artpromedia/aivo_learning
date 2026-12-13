"""Exercise the offline homes, shell and task patterns with Chromium and Playwright."""
from pathlib import Path
import os
import shutil
import traceback
from playwright.sync_api import sync_playwright

root = Path(os.environ.get('REVIEW_ROOT', Path(__file__).parent)).resolve()


def home(p):
    charts = p.locator('.chart')
    assert charts.count() == 4
    for chart in charts.all():
        if chart.locator('.inspect').count():
            plot = chart.locator('.inspect')
            plot.press('Home')
            first = plot.get_attribute('aria-valuetext')
            plot.press('ArrowRight')
            assert plot.get_attribute('aria-valuenow') == '2'
            assert plot.get_attribute('aria-valuetext') != first
            plot.tap(position={'x': 2, 'y': 15})
            assert plot.get_attribute('aria-valuetext') == first
            plot.hover(position={'x': int(plot.bounding_box()['width']) - 2, 'y': 15})
            assert 'Dec 10' in plot.get_attribute('aria-valuetext')
        else:
            pick = chart.locator('.pick').first
            pick.focus()
            reading = chart.locator('.selection').inner_text()
            assert reading and pick.locator('b').inner_text() in reading
            if chart.locator('.pick').count() > 1:
                other = chart.locator('.pick').last
                # Scrolling to focus may move a row under a stationary pointer.
                other.dispatch_event('pointerenter', {'pointerType': 'mouse'})
                assert chart.locator('.selection').inner_text() == reading
                other.hover()
                changed = chart.locator('.selection').inner_text()
                assert changed != reading and other.locator('b').inner_text() in changed
            pick.tap()
            assert chart.locator('.selection').inner_text() == reading
        toggle = chart.locator('.toggle')
        toggle.press('Enter')
        assert chart.locator('table').is_visible() and not chart.locator('.graphic').is_visible()
        toggle.tap()
        assert not chart.locator('table').is_visible() and chart.locator('.graphic').is_visible()
    n = 1 if Path(p.url).stem in ('school', 'platform') else 0
    assert p.locator('.kpi .spark').count() == n
    assert p.locator('.kpi .flat').count() == 4 - n
    if n:
        sparkline(p)
    p.locator('[data-more]').tap()
    assert p.locator('.workload tbody tr:visible').count() > 3
    p.locator('[data-filter]').tap()
    p.locator('.workload input').fill('absent')
    assert p.locator('.workload tbody tr:visible').count() == 0
    p.goto(p.url + '?first')
    assert p.locator('.kpi .flat').all_inner_texts() == ['No earlier period'] * 4
    assert not p.locator('.kpi :is(.spark,.change,.mini-data)').count()


def sparkline(p):
    spark = p.locator('.spark').first
    spark.press('Home')
    tip = p.locator('.mini-tip:visible')
    reading = tip.inner_text()
    spark.press('ArrowRight')
    assert reading and reading != tip.inner_text()
    spark.tap()
    assert p.locator('.mini-data:visible table tbody tr').count() == 7


def parts(p):
    sparkline(p)
    for variant in ('A', 'B'):
        row = p.locator('.style-' + variant)
        assert row.locator('.kpi').count() == 4
        assert row.locator('.flat').count() == 1
        assert row.locator('.change .bad').all_text_contents() == ['↗ +3 pp', '↘ −2 pp']
    for chart in p.locator('.mix').all():
        chart.locator('.key').last.focus()
        initial = chart.locator('.selection').inner_text()
        chart.locator('.key').first.tap()
        assert initial and initial != chart.locator('.selection').inner_text()


def states(p):
    for i, name in enumerate(('Loading', 'Empty', 'Partial', 'Stale', 'Failed', 'No earlier period', 'Suppressed')):
        row = p.locator(f'[data-state="{i}"]')
        assert row.locator('h2').first.inner_text() == name
        assert row.locator('.card').count() == 3 and row.locator('table:visible').count() == 1
        if i in (0, 4, 6):
            assert not row.locator('.value,.meter,.spark,.change').count()
        if i == 1:
            assert row.locator('.value').inner_text() == '0'
        if i == 2:
            assert row.locator('.value').inner_text() == '600'
        if i == 3:
            assert all('Dec 9' in x for x in row.locator('.source').all_inner_texts())
        if i == 4:
            assert row.locator('[data-attempt]').count() == 3
            for retry in row.locator('[data-attempt]').all():
                retry.tap()
            assert row.locator('[role=status]').all_inner_texts() == ['Still unavailable. Try again later.'] * 3


def navigation(p):
    for console in ('sponsor','platform','district'):
        p.locator(f'.tabs a[href="shell.html?role={console}"]').click()
        p.locator('[data-drawer]').tap()
        assert p.locator('dialog .pin-group .navrow').count() >= 2
        p.keyboard.press('Escape')
        p.locator('[data-rail]').tap()
        if p.viewport_size['width'] == 390:
            assert p.locator('dialog.rail').is_visible()
            p.keyboard.press('Escape')
        else:
            assert p.locator('.layout.rail').count() == 1
        p.locator('[data-expanded]').tap()
        if p.viewport_size['width'] == 390:
            p.keyboard.press('Escape')
        assert p.locator('.layout.rail').count() == 0


def sponsor(p):
    ranked = p.locator('.ranked')
    assert ranked.count() == 2
    for chart in ranked.all():
        hidden = chart.locator('.suppressed')
        assert hidden.inner_text().split() == ['Orchard', 'Suppressed']
        assert not hidden.locator('.meter,button,[data-metric]').count()
        chart.locator('.toggle').tap()
        assert chart.locator('tbody tr').count() == 4
        assert chart.locator('tbody tr').last.inner_text().split() == ['Orchard', 'Suppressed']
    p.locator('[data-issue]').tap()
    p.locator('#voucher input').fill('12')
    p.locator('#voucher button').tap()
    assert p.locator('#voucher output').inner_text() == 'Vouchers in preview · 12'


def shell(p):
    nav = p.locator('[data-nav]')
    nav.click()
    if p.viewport_size['width'] == 390:
        assert p.locator('dialog.drawer').is_visible()
        p.keyboard.press('Escape')
        assert nav.evaluate('e=>e===document.activeElement')
        nav.tap()
    else:
        p.locator('.rail .pin-group .navrow').first.focus()
        assert p.locator('#tip').inner_text() == 'Plans and deadlines'
        nav.click()
    p.locator('[data-pins]:visible').click()
    p.locator('[data-pin][aria-pressed=true]').first.click()
    p.locator('[data-pin]').first.click()
    p.keyboard.press('Escape')
    assert 'Guided launch' in p.locator('.layout .pin-group').text_content()
    p.keyboard.press('Control+k')
    p.locator('dialog input:focus').fill('plans and deadlines')
    p.keyboard.press('Enter')
    p.wait_for_url('**/queue.html')


def queue(p):
    p.locator('[data-window=overdue]').tap()
    assert p.locator('#p-results').inner_text() == '1–6 of 6 reviews'
    p.locator('#p-find').fill('IEP-2418')
    assert p.locator('#p-list tr').count() == 1
    p.locator('#p-clear').tap()
    p.locator('#p-next').tap()
    assert p.locator('#p-results').inner_text() == '7–12 of 24 reviews'


def pipeline(p):
    menu = p.locator('[data-school="0"]')
    menu.press('Enter')
    p.locator('[data-move="0"]').tap()
    assert menu.evaluate("e=>e===document.activeElement")
    assert p.locator('.p-column').nth(1).get_by_text('Willow Park').is_visible()
    p.locator('#p-reset').tap()
    assert p.locator('.p-column').first.get_by_text('Willow Park').is_visible()


def settings(p):
    switch = p.get_by_role('switch', name='Email notifications')
    switch.tap()
    assert not switch.is_checked()
    p.get_by_role('button', name='Save changes').click()
    switch.press('Space')
    p.get_by_role('button', name='Cancel').click()
    assert not switch.is_checked()
    p.locator('#p-tab-0').press('ArrowRight')
    assert p.locator('#p-brand').is_visible() and not switch.is_visible()


groups = {name: home for name in ('district', 'school', 'sponsor', 'platform')}
groups.update(shell=shell, privacy=sponsor, queue=queue, pipeline=pipeline, settings=settings, parts=parts, states=states, navigation=navigation)
failures = 0
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM') or shutil.which('chromium'))
    for name, test in groups.items():
        failed = 0
        for width in (390, 1440):
            page = browser.new_page(viewport={'width': width, 'height': 900}, offline=True, has_touch=True)
            page.set_default_timeout(3000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            try:
                sample = {'shell': 'district', 'privacy': 'sponsor', 'navigation': 'shell'}.get(name, name)
                page.goto((root / (sample + '.html')).as_uri())
                test(page)
                assert not errors, errors
            except Exception:
                print(f'FAIL {name} {width}')
                traceback.print_exc()
                failed += 1
            finally:
                page.close()
        print(f'{name}: {2-failed} passed, {failed} failed')
        failures += failed
    browser.close()
print(f'Interactions: {2*len(groups)-failures} passed, {failures} failed')
raise SystemExit(int(failures > 0))
