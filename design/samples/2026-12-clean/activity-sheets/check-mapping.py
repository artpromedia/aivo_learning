"""Offline browser regression for the review-only activity copy map."""
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

SAMPLE = (Path(sys.argv[1]) if len(sys.argv) > 1 else
          Path(__file__).with_name('Aivo-Activity-Sheets.html')).resolve()
CARRIERS = {
    'choose': ('mcq', 'finds', 'step.choices[].t'),
    'guided': ('guided', 'finds', 'step.choices[].t'),
    'check-in': ('checkin', 'feel', 'step.choices[].t'),
    'reflect': ('reflect', 'reflect', 'step.choices[].t'),
    'order': ('order', 'steps', 'step.items[].t'),
    'manipulate': ('manipulate', 'finds', 'step.scene.sources[].label'),
    'draw': ('ink', 'draw', 'step.activity.accessibleEquivalent.prompt'),
    'speak': ('speak', 'talk', 'step.activity.starter.parts[].text'),
}
COMMON = {'activity', 'prompt', 'stimulus', 'options', 'audio', 'coach',
          'support', 'navigation', 'access', 'availability', 'draft', 'confirmation'}


def learner(page):
    return page.locator('#learner-header, #lesson, #modal, #announce').evaluate_all(
        'nodes => nodes.map(node => node.outerHTML)')


def check(page, options):
    page.evaluate('opts => apply({...defaults, ...opts})', options)
    kind = options['type']
    carrier, source, field = CARRIERS[kind]
    before = learner(page)
    assert len(before) == 4
    assert all('step.' not in html and 'data-slot=' not in html for html in before)
    mapping = page.locator('#mapping .copyMap')
    assert page.locator('.copyMap').count() == mapping.count() == 1, (kind, 'missing review map')
    assert not mapping.is_visible()
    toggle = page.locator('#inspect summary')
    toggle.click()
    assert mapping.is_visible()
    rows = mapping.locator('[data-slot]')
    entries = rows.evaluate_all("""rows => rows.map(r => {
        const rect = r.getBoundingClientRect();
        if (!rect.height || rect.left < -1 || rect.right > innerWidth + 1 ||
            r.scrollWidth > r.clientWidth + 1) throw Error('Clipped row ' + r.dataset.slot);
        return [r.dataset.slot, r.innerText];
    })""")
    slots = dict(entries)
    assert len(slots) == len(entries) and COMMON <= slots.keys(), (kind, slots.keys())
    assert carrier in slots['activity'] and 'step.kind' in slots['activity']
    assert 'step.prompt' in slots['prompt'] and 'step.readAloudScope' in slots['audio']
    if options.get('content') == 'text':
        expected = 'independentReading' if options.get('independent') else 'beats[0].state.passages[]'
        assert expected in slots['stimulus'] and 'sentences[]' in slots['stimulus']
        assert 'step.choices[].t' in slots['options']
    else:
        assert 'L.' + source in slots['options'] and field in slots['options']
        assert ('L.full' if options.get('reading','grade') == 'grade' else 'L.short') in slots['prompt']
    if options.get('independent'):
        assert 'step.activity.independentCheck.stepId' in slots['evidence']
        assert 'N[3]' in slots['coach'] and 'beats[0]' not in slots['stimulus']
    if options.get('reading') == 'symbols':
        assert 'L.support' in slots['availability'] and page.locator('#mapping .symbolSlot').count()
    assert not mapping.locator('button, input, select, textarea, a, [tabindex]').count()
    assert learner(page) == before, 'Opening the mapping changed the learner surface'
    toggle.click()
    assert not mapping.is_visible() and learner(page) == before


def run():
    errors, requests = [], []
    with sync_playwright() as driver:
        browser = driver.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        page = browser.new_page(offline=True)
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.on('request', lambda req: requests.append(req.url)
                if req.url != SAMPLE.as_uri() and not req.url.startswith('data:') else None)
        page.goto(SAMPLE.as_uri())
        assert page.evaluate('types') == list(CARRIERS)
        for width, height in [(390, 844), (834, 1112), (1440, 900)]:
            page.set_viewport_size({'width': width, 'height': height})
            for kind in CARRIERS:
                check(page, {'type': kind, 'locale': 'ar' if width == 834 else 'en',
                             'reading': 'short' if width == 390 else 'grade'})
            for independent in (False, True):
                check(page, {'type': 'choose', 'content': 'text', 'independent': independent})
            check(page, {'type': 'check-in', 'reading': 'symbols', 'route': 'aac'})
        page.evaluate("apply({...defaults, type:'speak', route:'typing'})")
        page.locator('#lesson textarea').fill('local-draft-only')
        page.locator('#inspect summary').click()
        assert 'local-draft-only' not in page.locator('#mapping').inner_text()
        assert page.locator('#lesson textarea').input_value() == 'local-draft-only'
        assert not errors and not requests, (errors, requests)
        browser.close()
    print('Passed 33 layouts across 8 activities and 3 widths, plus draft isolation. '
          'No page errors or external requests.')


if __name__ == '__main__':
    run()
