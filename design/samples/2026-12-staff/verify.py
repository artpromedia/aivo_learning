"""Run from a checkout with Playwright for Python and Chromium installed.

python design/samples/2026-12-staff/verify.py [--chromium PATH] [--shots DIR]

This opens the review from disk with the network disabled. No application,
account, service, npm package or build is required.
"""
import argparse
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from playwright.sync_api import Error, sync_playwright

INDEX = Path(__file__).resolve().with_name("index.html")
VIEWS = """sales support marketing approval security incident activity care engineering
content pipeline tenant pilot deployment provision export denied signin mfa
contact request consent plan quote""".split()
WIDTHS = {1440: 900, 1024: 768, 768: 1024, 390: 844}
STATES = ["loading", "empty", "partial", "failed", "denied", "readonly"]
# SHA-256 pin for aivo-logo-purple-sm.png in scripts/ci/check-official-logo.mjs.
LOGO = "3b7eb36dc8e24deee1d8587ba08ca77f33d1480cb56b0b0f0a32b97f350f1ed5"

CHECK = r"""async ({views, view, state, lang, width, pin}) => {
  await document.fonts.ready;
  const issues = [];
  const all = s => [...document.querySelectorAll(s)];
  const visible = e => e && e.getClientRects().length && e.getBoundingClientRect().width > 0 &&
    e.getBoundingClientRect().height > 0 && getComputedStyle(e).visibility === 'visible' &&
    Number(getComputedStyle(e).opacity) > 0;
  const single = s => all(s).length === 1 && visible(document.querySelector(s));
  const doc = document.documentElement;
  if (doc.lang !== lang || doc.dir !== (lang === 'ar' ? 'rtl' : 'ltr')) issues.push('locale or direction');
  if (all('.s-band, [name=band]').length) issues.push('internal band is retired');
  const entries = all('#pages nav a').map(a => new URL(a.href).searchParams.get('page'));
  const current = document.querySelector('#pages nav [aria-current=page]');
  if (entries.length !== views.length || views.some(v => !entries.includes(v))) issues.push('navigation inventory');
  if (!current || new URL(current.href).searchParams.get('page') !== view) issues.push('wrong view');
  if (!single('main') || !single('main h1') || !single('main #sample') ||
      !document.querySelector('main h1')?.innerText.trim() ||
      !document.querySelector('#sample')?.innerText.trim()) issues.push('missing main content');
  if (doc.clientWidth !== width || Math.max(doc.scrollWidth, document.body.scrollWidth) > width)
    issues.push('page width ' + doc.scrollWidth + ' at ' + width);
  const selection = document.querySelector('#set-preview [name=state]');
  if (selection?.value !== state) issues.push('state selection');
  if (state !== 'ready' && !single('#sample [data-state="' + state + '"]'))
    issues.push('missing ' + state + ' message');
  if (state === 'denied' && all('#sample form').length) issues.push('denied view exposes a form');
  if (state === 'readonly' && all('#sample :is(input,textarea,select,button):enabled').some(visible))
    issues.push('editable control in read-only view');

  const images = all('img[data-aivo-logo]');
  const img = images[0];
  if (images.length !== 1 || !visible(img) || img.alt !== 'Aivo Learning' ||
      !img.currentSrc.startsWith('data:image/png;base64,') || !img.naturalWidth) {
    issues.push('missing or invalid brand image');
  } else {
    const bytes = Uint8Array.from(atob(img.currentSrc.split(',')[1]), c => c.charCodeAt(0));
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
      .map(b => b.toString(16).padStart(2, '0')).join('');
    if (hash !== pin) issues.push('logo bytes');
    const r = img.getBoundingClientRect();
    if (r.left < 0 || r.top < 0 || r.right > width || r.bottom > innerHeight ||
        Math.abs(r.height - r.width * img.naturalHeight / img.naturalWidth) > 1 ||
        document.elementFromPoint(r.left + r.width/2, r.top + r.height/2) !== img)
      issues.push('logo cropped, stretched or obscured');
  }

  let count = 0;
  // The skip link is intentionally clipped until focused. Closed menus are not targets.
  for (const el of all('a[href]:not(.skip),button,summary,select,input,textarea,[role=button]')) {
    if (!visible(el)) continue;
    count++;
    const target = el.matches('input[type=checkbox],input[type=radio]') ?
      [...el.labels].find(visible) || el : el;
    const r = target.getBoundingClientRect();
    const name = el.tagName + ' ' + (el.getAttribute('aria-label') || el.name ||
      el.innerText || el.className || '').trim().slice(0, 36);
    if (r.width < 44 || r.height < 44)
      issues.push('small target ' + name + ' ' + r.width + 'x' + r.height);
    if (r.left < -0.5 || r.right > width + 0.5 || r.top < -0.5 ||
        (el.clientWidth && el.scrollWidth > el.clientWidth + 1) ||
        (!el.matches('textarea') && el.clientHeight && el.scrollHeight > el.clientHeight + 1))
      issues.push('clipped control ' + name);
    for (let a=target.parentElement; a && a!==document.body; a=a.parentElement) {
      const style = getComputedStyle(a);
      const bounds = a.getBoundingClientRect();
      if ((['hidden','clip'].includes(style.overflowX) && (r.left < bounds.left-1 || r.right > bounds.right+1)) ||
          (['hidden','clip'].includes(style.overflowY) && (r.top < bounds.top-1 || r.bottom > bounds.bottom+1))) {
        issues.push('ancestor clips ' + name);
        break;
      }
    }
  }
  return {issues, count};
}"""

# Use the review's own settings dialog and submit handler instead of fabricating
# alternate content in the page. Each submission navigates to another local URL.
CHOOSE = """state => {
  document.querySelector('header [data-ui=options]').click();
  const form = document.querySelector('dialog[open] #set-preview');
  const picker = form.elements.state;
  picker.value = state;
  if (picker.value !== state) throw new Error('Missing preview option ' + state);
  picker.dispatchEvent(new Event('change', {bubbles:true}));
  form.requestSubmit();
}"""


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chromium", help="Path to a local Chromium executable")
    parser.add_argument("--shots", type=Path, help="Save one viewport PNG per default view")
    parser.add_argument("--all-widths", action="store_true", help="Check all six alternate states at every width")
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    counts = Counter()
    failures = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=args.chromium, headless=True)
        page = browser.new_page(offline=True, reduced_motion="reduce", device_scale_factor=1)
        page.set_default_timeout(5000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("requestfailed", lambda req: errors.append("failed asset " + urlsplit(req.url).path))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        for lang in ["en", "ar"]:
            for width, height in WIDTHS.items():
                page.set_viewport_size({"width": width, "height": height})
                for view in VIEWS:
                    url = INDEX.as_uri() + "?" + urlencode({"page": view, "lang": lang})
                    default = "denied" if view == "denied" else "ready"
                    for requested in [None] + (STATES if args.all_widths or width == 390 else []):
                        state = requested or default
                        label = f"{view}/{lang}/{width}/{requested or 'default'}"
                        errors.clear()
                        counts["states" if requested else "defaults"] += 1
                        try:
                            if requested is None:
                                page.goto(url)
                            else:
                                with page.expect_event("load"):
                                    page.evaluate(CHOOSE, state)
                            result = page.evaluate(CHECK, {
                                "views": VIEWS, "view": view, "state": state,
                                "width": width, "lang": lang, "pin": LOGO,
                            })
                            errors.extend(result["issues"])
                            counts["targets"] += result["count"]
                            if not requested and args.shots:
                                path = args.shots / f"{view}-{width}-{lang}.png"
                                page.screenshot(path=path, full_page=False)
                                counts["shots"] += 1
                        except Error as exc:
                            errors.append(str(exc).splitlines()[0])
                        if errors:
                            failures.append((label, "; ".join(dict.fromkeys(errors))))
                        else:
                            counts["passed"] += 1
        browser.close()
    for label, issue in failures:
        print(f"{label}  {issue}", file=sys.stderr)
    print(f"{counts['defaults']} default views, {counts['states']} alternate selections, "
          f"{counts['targets']} target measurements, {counts['shots']} screenshots, "
          f"{counts['passed']} passed, {len(failures)} failed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(run())
