"""Check local design interactions with Python Playwright. Never targets an application."""

import argparse
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent


def review(page, lang):
    def open_view(name, **params):
        query = urlencode(dict(page=name, lang=lang, **params))
        page.goto((ROOT / 'index.html').as_uri() + '?' + query)

    find = page.locator
    click = page.click
    sample = 'Sample <b>message</b>' if lang == 'en' else 'نموذج <b>رسالة</b>'
    internal = 'Check tomorrow' if lang == 'en' else 'مراجعة غدًا'

    # Old preview links cannot restore the retired band or an alternate sign-in path.
    open_view('signin', band=1, method='sso')
    expect(find('#sample a')).to_have_count(1)
    expect(find('.s-band, [name=band], a[href*="method=sso"]')).to_have_count(0)
    click('#sample a[href*="page=mfa"]')
    expect(find('#mfa-go')).to_be_hidden()
    click('#verify-example')
    expect(find('#mfa-go')).to_be_focused()
    click('#mfa-go')
    expect(find('[data-rd-channel="0"]')).to_be_visible()
    assert 'page=sales' in page.url
    expect(find('.s-band')).to_have_count(0)
    page.keyboard.press('Control+k')
    expect(find('#pages input')).to_be_focused()
    page.keyboard.press('Escape')
    expect(find('#pages')).to_be_hidden()

    open_view('content')
    click('#sample a[href*="viewer=marketing"]')
    expect(find('#content-readonly')).to_be_visible()
    expect(find('#sample :is(form,textarea,button)')).to_have_count(0)
    click('#sample a[href*="page=content"]')
    page.fill('#content-review textarea', sample)
    click('#content-review [value=review]')
    expect(find('#content-outcome')).to_contain_text(sample)
    expect(find('#content-review')).to_be_hidden()

    for record, channels in [('sales', 4), ('support', 6)]:
        open_view(record)
        log = find('[data-rd-history] li')
        count = log.count()
        if record == 'support':
            expect(find('[data-rd-channel="1"]')).to_have_attribute('aria-pressed', 'true')
        for i in range(channels):
            click(f'[data-rd-channel="{i}"]')
            form = find(f'[data-rd-compose="{i}"]')
            if form.locator('[name=subject]').count():
                form.locator('[name=subject]').fill('Aivo')
            if form.locator('[name=next]').count():
                form.locator('[name=next]').fill(internal)
            form.locator('textarea').fill(sample)
            form.locator('button[type=submit]').click()
            expect(log).to_have_count(count + i + 1)
            expect(log.first).to_contain_text(sample)
            if record == 'support':
                expect(log.first).not_to_contain_text(internal)
                if i == 2:
                    handoff = find('[data-rd-handoff]').first
                    ref = '#' + handoff.get_attribute('id')
                    expect(log.first.locator('a')).to_have_attribute('href', ref)
                    expect(find('[data-rd-receipt] a')).to_have_attribute('href', ref)
                    handoff.locator('[data-rd-recipient]').click()
                    inbox = handoff.locator('[data-rd-inbox]')
                    expect(inbox).to_contain_text(sample)
                    expect(inbox).not_to_contain_text(internal)
                    expect(inbox.locator('a')).to_have_attribute('href', '#rd-case')
            if record == 'sales' or i != 5:
                expect(find('[data-rd-next]')).to_contain_text(internal)
        if record == 'support':
            expect(find('[data-rd-channel="0"]')).to_be_disabled()
    open_view('pipeline')
    menu = find('[data-rd-menu]:visible').first
    menu.focus()
    page.keyboard.press('Enter')
    expect(find('[data-rd-move]:visible').first).to_be_focused()
    page.keyboard.press('Escape')
    expect(menu).to_be_focused()

    open_view('marketing')
    click('[data-cm-form=campaign] button[type=submit]')
    expect(find('[data-cm-form=campaign] fieldset')).to_have_attribute('disabled', '')
    expect(find('[data-cm-form=campaign] [name=percent]')).to_be_disabled()
    expect(find('[data-cm-form=campaign] button[type=submit]')).to_be_disabled()
    expect(find('[value=approve]')).to_have_count(0)
    click('[data-cm-status] a')
    click('[value=approve]')
    expect(find('[data-cm-action=confirm]')).to_have_count(0)
    page.fill('[name=reason]', sample)
    click('[value=approve]')
    expect(find('[data-cm-next]')).to_contain_text(sample)
    click('[data-cm-action=cancel]')
    expect(find('[name=reason]')).to_have_value(sample)
    click('[value=approve]')
    click('[data-cm-action=confirm]')
    expect(find('[data-cm-action=reset]')).to_be_visible()
    for scenario, two in [('provision', True), ('batch500', False), ('batch501', True),
                          ('refund500', False), ('refund501', True), ('full', True)]:
        open_view('approval', **({'percent': 100} if scenario == 'full' else {'example': scenario}))
        page.fill('[name=reason]', sample)
        click('[value=approve]')
        click('[data-cm-action=confirm]')
        if two:
            expect(find('[value=approve]:visible')).to_have_count(0)
            click('[data-cm-action=review-next]')
            expect(find('[name=reason]')).to_have_value('')
            page.fill('[name=reason]', sample + ' 2')
            click('[value=approve]')
            click('[data-cm-action=confirm]')
        expect(find('[data-cm-action=review-next]')).to_have_count(0)
        expect(find('[data-cm-action=reset]')).to_be_visible()
    for wizard in ['provision', 'export']:
        open_view(wizard)
        click('[data-cm-form=wizard] button[type=submit]')
        click('[data-cm-action=verify]')
        click('[data-cm-action=confirm]')
        expect(find('[data-cm-action=reset]')).to_be_visible()

    open_view('activity')
    expect(find('#events tbody tr')).to_have_count(3)
    page.select_option('#outcome', '2')
    expect(find('#events tbody tr')).to_have_count(1)
    click('#reset-log')
    expect(find('#events tbody tr')).to_have_count(11)
    open_view('security')
    for i in range(4):
        button = find(f'[data-register="{i}"]')
        button.click()
        expect(find('#register h2')).to_have_text(button.locator('span').last.inner_text())
        click('#register summary')
        expect(find('#register details')).to_have_attribute('open', '')
    open_view('incident')
    page.fill('#update', sample)
    click('#incident button')
    expect(find('#post-title')).to_be_focused()
    expect(find('#post .s-note')).to_be_visible()
    expect(find('#post')).to_contain_text(sample)

    open_view('contact')
    click('[data-cu-contact] button')
    click('[data-cu-action=failure]')
    expect(find('[data-cu-error]')).not_to_be_empty()
    click('[data-cu-action=send]')
    click('[data-cu-review] a')
    assert 'page=request' in page.url
    open_view('consent')
    for choice in ['decline', 'revoke', 'expire']:
        if choice != 'decline':
            click('[data-cu-action=accept]')
            expect(find('.cu-banner')).to_be_visible()
        click(f'[data-cu-action={choice}]')
        expect(find('.cu-banner')).to_have_count(0)
        click('[data-cu-action=reset]')
    open_view('plan')
    page.fill('[name=discount]', 'INVALID')
    click('[data-cu-code] button')
    expect(find('#cu-invalid')).not_to_be_empty()
    expect(find('[data-cu-action=checkout]')).to_have_count(0)
    page.fill('[name=discount]', 'WELCOME20')
    click('[data-cu-code] button')
    click('[data-cu-action=checkout]')
    expect(find('[data-cu-plan]')).to_contain_text('WELCOME20')
    open_view('quote')
    click('#sample summary')
    expect(find('#sample details')).to_have_attribute('open', '')


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--chromium', help='Installed Chromium executable')
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        page = browser.new_page(offline=True, reduced_motion='reduce', viewport={'width': 1512, 'height': 960})
        page.set_default_timeout(3000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('request', lambda request: errors.append(request.url)
                if urlsplit(request.url).scheme not in ('file', 'data') else None)
        page.goto((ROOT / 'sizes.html').as_uri())
        for width in [1440, 1024, 768, 390]:
            page.click(f'button[data-size="{width}"]')
            frame = page.frame_locator('iframe')
            expect(frame.locator('html')).to_have_css('width', f'{width}px')
            expect(frame.locator('[data-aivo-logo]')).to_be_visible()
        for width in [1440, 390]:
            page.set_viewport_size({'width': width, 'height': 900})
            for lang in ['en', 'ar']:
                review(page, lang)
                assert not errors, errors
                print(f'Passed {lang} at {width}px')
        browser.close()


if __name__ == '__main__':
    run()
