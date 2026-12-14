"""Exercise the parent support-view sample locally with Playwright and Chromium.

python verify-consent.py [--chromium PATH] [--shots DIR]
"""

import argparse
from collections import Counter
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

SAMPLE = Path(__file__).resolve().with_name("consent.html")
WIDTHS = {1440: 900, 1024: 768, 768: 1024, 390: 844}
STATES = ("pending", "approved", "active", "declined", "expired", "revoked",
          "unavailable", "denied", "loading")
ACTIONS = {
    "pending": ["approve", "decline", "expire"],
    "approved": ["expire", "revoke", "start"],
    "active": ["expire", "revoke"],
}
OUTCOMES = {"approve": "approved", "decline": "declined", "revoke": "revoked",
            "start": "active", "expire": "expired"}
PATHS = (("decline",), ("expire",), ("approve", "revoke"), ("approve", "expire"),
         ("approve", "start", "revoke"), ("approve", "start", "expire"))
# Pin for aivo-logo-purple-sm.png in scripts/ci/check-official-logo.mjs.
LOGO = "3b7eb36dc8e24deee1d8587ba08ca77f33d1480cb56b0b0f0a32b97f350f1ed5"

LAYOUT = r"""async ({surface, lang, width, pin}) => {
  await document.fonts.ready;
  const check = (ok, reason) => { if (!ok) throw Error(reason); };
  const all = selector => [...document.querySelectorAll(selector)];
  const visible = el => el?.getClientRects().length &&
    getComputedStyle(el).visibility === "visible" && Number(getComputedStyle(el).opacity) > 0;
  const root = document.documentElement;
  const main = document.querySelector("main");
  check(all("main").length === 1 && visible(main) && main.dataset.surface === surface, "surface");
  check(root.lang === lang && root.dir === (lang === "ar" ? "rtl" : "ltr"), "language or direction");
  check(root.clientWidth === width && Math.max(root.scrollWidth, document.body.scrollWidth) <= width,
        "horizontal overflow");
  const heading = main.querySelector("h1");
  check(all("h1").length === 1 && visible(heading), "heading");
  check((lang === "ar" ? /[\u0600-\u06ff]/ : /[A-Za-z]/).test(heading.innerText), "localized heading");
  check(parseFloat(getComputedStyle(main).fontSize) >= 16, "body size");

  const images = all("img[data-aivo-logo]");
  const img = images[0];
  check(images.length === 1 && visible(img) && img.alt === "Aivo Learning" &&
        img.currentSrc.startsWith("data:image/png;base64,") && img.naturalWidth, "brand image");
  const bytes = Uint8Array.from(atob(img.currentSrc.split(",")[1]), c => c.charCodeAt(0));
  const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
  check(hash === pin, "official logo pin");
  const logo = img.getBoundingClientRect();
  check(logo.left >= 0 && logo.top >= 0 && logo.right <= width && logo.bottom <= innerHeight &&
        Math.abs(logo.height - logo.width * img.naturalHeight / img.naturalWidth) <= 1 &&
        document.elementFromPoint(logo.left + logo.width/2, logo.top + logo.height/2) === img,
        "brand cropped, stretched or obscured");

  const targets = all("button,a[href]:not(.skip),summary,input,select,textarea,[role=button]").filter(visible);
  for (const el of targets) {
    const r = el.getBoundingClientRect();
    const name = el.dataset.action || el.name || el.innerText;
    check(r.width >= 44 && r.height >= 44, "small control " + name);
    check(r.left >= -0.5 && r.right <= width + 0.5 && r.top >= -0.5 &&
          el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1,
          "clipped control " + name);
    check(parseFloat(getComputedStyle(el).fontSize) >= 14, "small label " + name);
  }
  return targets.length;
}"""


def state_check(page, state):
    main = page.locator("main")
    expect(main).to_have_attribute("data-state", state)
    expect(page.locator("#stage")).to_have_value(state)
    expect(main.locator(".watch")).to_have_count(int(state == "active"))
    expect(main.locator(".ledger dd")).to_have_count(2 if state == "active" else 0)
    expect(main.locator("time[datetime]")).to_have_count(int(state in ACTIONS))
    actual = page.locator("[data-action]").evaluate_all(
        "(els, actions) => els.map(e => e.dataset.action).filter(a => actions.includes(a)).sort()",
        list(OUTCOMES),
    )
    expected = ACTIONS.get(state, [])
    if actual != expected:
        raise AssertionError(f"{state} actions {actual}, expected {expected}")
    if state in ("denied", "unavailable", "loading"):
        expect(main.locator("[data-case], .facts, form, a[href]")).to_have_count(0)
    else:
        expect(main.locator("[data-case]").first).to_be_visible()
    if state == "active":
        expect(main.locator(".watch [data-action=revoke]")).to_be_visible()


def activate(page, action, touch):
    button = page.locator(f'button[data-action="{action}"]')
    expect(button).to_be_visible()
    expect(button).to_be_enabled()
    if touch:
        button.tap()
    else:
        # Tab through the document instead of focusing the button programmatically.
        for _ in range(page.locator("button,a[href],summary,input,select,textarea,[tabindex]").count() + 2):
            if button.evaluate("el => el === document.activeElement"):
                break
            page.keyboard.press("Tab")
        expect(button).to_be_focused()
        expect(button).to_have_css("outline-width", "3px")
        expect(button).to_have_css("outline-style", "solid")
        expect(button).to_have_css("outline-offset", "3px")
        if not button.evaluate("""el => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2));
        }"""):
            raise AssertionError(f"Focused {action} is obscured")
        page.keyboard.press("Enter")
    state_check(page, OUTCOMES[action])
    expect(page.locator("main h1")).to_be_focused()


def verify(page, surface, lang, width, shots, counts):
    def open_state(state):
        query = urlencode({"surface": surface, "lang": lang, "state": state})
        page.goto(SAMPLE.as_uri() + "?" + query)
        state_check(page, state)

    for state in STATES:
        open_state(state)
        counts["targets"] += page.evaluate(LAYOUT, {
            "surface": surface, "lang": lang, "width": width, "pin": LOGO,
        })
        if shots:
            page.screenshot(path=shots / f"consent-{surface}-{width}-{lang}-{state}.png", full_page=True)
        counts["views"] += 1

    for path in PATHS:
        open_state("pending")
        touch = surface == "mobile" and path != ("approve", "start", "revoke")
        for action in path:
            activate(page, action, touch)
        counts["paths"] += 1

    # No interaction or preview control should be needed to end access.
    for state in ACTIONS:
        open_state(state)
        page.clock.fast_forward(9 * 60 * 1000)
        state_check(page, state)
        page.clock.fast_forward(61 * 1000)
        state_check(page, "expired")
        counts["expiries"] += 1

    # Approval, starting the view and switching languages must not
    # give the reviewer another ten minutes.
    open_state("pending")
    end = page.locator("main time").get_attribute("datetime")
    page.clock.fast_forward(8 * 60 * 1000)
    activate(page, "approve", surface == "mobile")
    activate(page, "start", surface == "mobile")
    page.locator("#language").click()
    expect(page.locator("html")).to_have_attribute("lang", "ar" if lang == "en" else "en")
    state_check(page, "active")
    expect(page.locator("main time")).to_have_attribute("datetime", end)
    page.clock.fast_forward(121 * 1000)
    state_check(page, "expired")
    counts["expiries"] += 1


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="Local Chromium executable")
    parser.add_argument("--shots", type=Path, help="Write a full-page PNG for each state")
    args = parser.parse_args()
    if not SAMPLE.is_file():
        parser.error(f"Missing {SAMPLE}")
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    counts = Counter()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium)
        for surface in ("web", "mobile"):
            mobile = surface == "mobile"
            page = browser.new_page(offline=True, reduced_motion="reduce", is_mobile=mobile, has_touch=mobile)
            page.clock.install()
            page.set_default_timeout(3000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("requestfailed", lambda req: errors.append("failed " + urlsplit(req.url).path))
            page.on("request", lambda req: errors.append("network request " + req.url)
                    if urlsplit(req.url).scheme not in ("file", "data") else None)
            page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
            for width, height in WIDTHS.items():
                page.set_viewport_size({"width": width, "height": height})
                for lang in ("en", "ar"):
                    print(f"Checking {surface} {lang} at {width}px", flush=True)
                    verify(page, surface, lang, width, args.shots, counts)
                    if errors:
                        raise AssertionError(errors)
            page.close()
        browser.close()
    print(f"{counts['views']} views, {counts['targets']} targets, {counts['paths']} decision paths "
          f"and {counts['expiries']} timed expiries passed")


if __name__ == "__main__":
    run()
