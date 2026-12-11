"""Exercise a local production build with Playwright. No checkout is submitted."""
import json
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright, expect

base = os.getenv('SHOP_TEST_URL', 'http://127.0.0.1:3300').rstrip('/')
if urlparse(base).hostname not in ('127.0.0.1', 'localhost', '::1'):
    raise ValueError("SHOP_TEST_URL must be local")
capture = os.getenv('SHOP_TEST_SCREENSHOTS')


def gallery_sweep(page, items):
    """Check the selected files against the repository image registry."""
    path = Path(__file__).resolve().parents[1] / 'src/lib/product-media.json'
    catalog = json.loads(path.read_text())
    links = items.evaluate_all("""items=>items.map(item=>[
        item.querySelector('[data-product-id]').dataset.productId,
        item.querySelector('a').href,
        item.querySelector('img').getAttribute('src')
    ])""")
    assert set(x[0] for x in links) == set(catalog) - {'pad'}
    sources = set()
    for product, href, image in links:
        page.goto(href)
        hero = page.locator('.store-picture img')
        expect(hero).to_have_attribute('src', image)
        for i, color in enumerate(('navy-sage', 'ocean-teal', 'lilac-rose')):
            page.locator('.store-summary .store-colors button').nth(i).click()
            for j, item in enumerate(catalog[product][color]):
                page.locator('.store-gallery .store-pills button').nth(j).click()
                expect(hero).to_have_attribute('src', item['src'])
                hero.evaluate('(img)=>img.decode()')
                sources.add(item['src'])
        page.get_by_role('button', name='Collection', exact=True).click()
        hero.evaluate('(img)=>img.decode()')
        sources.add(hero.get_attribute('src'))
    page.goto(base + '/')
    sources.add(page.locator('.store-pad img').get_attribute('src'))
    sources.add(page.locator('.store-hero-art img').get_attribute('src'))
    for i, color in enumerate(('navy-sage', 'ocean-teal', 'lilac-rose')):
        page.locator('#pad-preview .store-colors button').nth(i).click()
        expected = catalog['pad'][color][0]['src']
        expect(page.locator('.store-pad img')).to_have_attribute('src', expected)
        page.locator('.store-pad img').evaluate('(img)=>img.decode()')
        sources.add(expected)
    assert len(sources) == 60, sorted(sources)
    print(len(links), 'products and', len(sources), 'image paths verified', flush=True)


def exercise(page, width):
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda response: errors.append(response.url) if response.status >= 400 else None)
    page.set_default_timeout(6500)

    def check(key):
        page.evaluate('document.fonts.ready')
        expect(page.locator("main h1")).to_have_count(1)
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width, key)
        if capture:
            page.screenshot(path=str(Path(capture) / f'{key}-{width}.png'))

    def picture(locator, suffix):
        expect(locator).to_be_visible()
        locator.evaluate('(img)=>img.decode()')
        assert locator.get_attribute('src').endswith(suffix)

    page.goto(base + '/')
    items = page.locator('.store-tile')
    expect(items).to_have_count(14)
    check('home')
    if width == 1440:
        gallery_sweep(page, items)
    if width < 1100:
        page.get_by_role('button', name='Open menu').click()
        expect(page.locator('#store-menu')).to_be_visible()
        page.keyboard.press('Escape')
        expect(page.locator('#store-menu')).not_to_be_visible()
    page.locator('a[href="#collection"]').first.click()
    page.locator('#collection').scroll_into_view_if_needed()
    check('catalog')
    page.get_by_role('searchbox').fill('pencil')
    expect(items).to_have_count(2)
    page.get_by_role('searchbox').fill('zzz')
    expect(items).to_have_count(0)
    page.get_by_role('button', name='View all products').click()
    page.get_by_role('button', name='Backpacks', exact=True).click()
    expect(items).to_have_count(2)
    page.get_by_role('button', name='All items', exact=True).click()
    expect(items).to_have_count(14)
    page.locator('#pad-preview .store-colors button').nth(2).click()
    picture(page.locator('#pad-preview img'), 'pad-lilac-rose-front.webp')
    page.goto(base + '/products/comfort-and-walk-connect/?color=ocean-teal&view=rear')
    image = page.locator('.store-picture img')
    picture(image, 'hybrid-connect-ocean-teal-rear.webp')
    check('detail')
    page.locator('.store-picture').click()
    picture(page.locator('dialog img'), 'hybrid-connect-ocean-teal-rear.webp')
    page.keyboard.press('Escape')
    page.get_by_role('button', name='Collection', exact=True).click()
    picture(image, 'AIVO_Comfort_Walk_Three_Colourways.webp')
    for i, color in enumerate(['navy-sage', 'ocean-teal', 'lilac-rose']):
        page.locator('.store-summary .store-colors button').nth(i).click()
        picture(image, 'hybrid-connect-' + color + '-front.webp')
    page.get_by_role('button', name='M', exact=True).click()
    page.get_by_role('button', name='Add to bag').click()
    page.get_by_role('link', name='View bag', exact=True).click()
    expect(page.locator('.cart-line')).to_have_count(1)
    page.goto(base + '/cart/?checkout-cancelled=1')
    expect(page.get_by_text('You left checkout.', exact=False)).to_be_visible()
    picture(page.locator('.cart-image img'), 'hybrid-connect-lilac-rose-front.webp')
    page.locator('.cart-line .quantity button').last.click()
    expect(page.locator('.quantity span')).to_have_text('2')
    check('bag')
    page.get_by_role('link', name='Review bag').click()
    expect(page.locator('.order-summary')).to_be_visible()
    check('checkout')
    for target in ['help', 'order-status', 'policies/privacy', 'products/aivo-pad']:
        page.goto(base + '/' + target + '/')
        check(target.split('/')[-1])
    assert not errors, errors
    print(width, 'passed, no orders submitted', flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for w in (390, 1440, 320, 834):
        p = browser.new_page(viewport={'width': w, 'height': 900}, reduced_motion='reduce')
        exercise(p, w)
        p.close()
    browser.close()
