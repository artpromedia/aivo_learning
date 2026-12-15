"""Check the offline Phase A samples in Chromium. Use --shots to refresh review images."""
import argparse
from collections import Counter
from io import BytesIO
import os
from pathlib import Path
import shutil
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright

root = Path(os.environ.get("REVIEW_ROOT", Path(__file__).parent)).resolve()
homes = "district school sponsor platform".split()
pages = ["index", "shell", *homes, "queue", "pipeline", "settings", "parts", "states"]
widths = (390, 834, 1112, 1440)
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--shots", action="store_true", help="Write lossless WebP files to shots/")
args = parser.parse_args()
missing = [name for name in pages if not (root / (name + ".html")).is_file()]
if missing:
    print("Page presence:", len(pages)-len(missing), "passed,",len(missing),"failed:", *missing)
    raise SystemExit(1)

# Evaluate the rendered page, including elements below the fold. Composite sRGB text
# against its ancestor surfaces. Paths and chart fills are measured separately.
audit = r"""({name, ar, first, forced, pages}) => {
  const errors = new Set(), all = s => [...document.querySelectorAll(s)];
  const css = el => getComputedStyle(el), rect = el => el.getBoundingClientRect();
  const shown = el => el.checkVisibility({visibilityProperty:true}) &&
    rect(el).height > 0 && rect(el).width > 0;
  const label = el => (el.getAttribute('aria-label') || el.innerText || el.id ||
    el.className || el.localName).toString().trim().slice(0,42);
  const links = all('a[href]').map(a => a.href);
  const doc = document.documentElement;
  const main = document.querySelector('#app main');
  if (!main || !shown(main) || !main.querySelector('h1')?.innerText.trim())
    errors.add('Missing main heading');
  if (doc.lang !== (ar?'ar':'en') || doc.dir !== (ar?'rtl':'ltr')) errors.add('Locale');
  if (forced && !(matchMedia('(forced-colors:active)').matches &&
      matchMedia('(prefers-reduced-motion:reduce)').matches)) errors.add('Emulation');
  if (doc.scrollWidth > doc.clientWidth) errors.add('Page width '+doc.scrollWidth);
  if (parseFloat(css(document.body).fontSize) < 16) errors.add('Body below 16px');
  if (name==='index') for (const p of pages)
    if (p!==name && !links.some(h => new URL(h).pathname.endsWith('/'+p+'.html')))
      errors.add('Missing link to '+p);
  for (const href of links) {
    const u = new URL(href);
    if (u.pathname === location.pathname && u.hash && !document.getElementById(decodeURIComponent(u.hash.slice(1))))
      errors.add('Missing target '+u.hash);
  }
  for (const img of document.images) if (!img.naturalWidth || !img.hasAttribute('alt'))
    errors.add('Broken or unlabelled image '+img.src);
  if ([...document.fonts].some(f => f.status==='error')) errors.add('Broken font');
  if (first) for (const [selector, n] of [['.attention',1],['.kpi',4],['#main-chart',1],['#target',1]]) {
    const cells = all('#app main '+selector).filter(shown);
    if (cells.length!==n) errors.add(selector+' count '+cells.length);
    for (const cell of cells) {
      const r = rect(cell);
      if (r.top<0 || r.bottom>900 || r.left<0 || r.right>1440)
        errors.add(selector+' outside viewport, bottom '+Math.ceil(r.bottom));
    }
  }

  const rgb = s => {
    if (!/^rgba?\(/.test(s)) throw Error('Expected sRGB, got '+s);
    return s.match(/[\d.]+/g).map(Number);
  };
  const blend = (a,b) => b.map((v,i)=>v+(a[i]-v)*(a[3]??1));
  const lum = rgb => rgb.reduce((sum,v,i) => sum+[.2126,.7152,.0722][i]*
    (v<=10.31475 ? v/3294.6 : ((v/255+.055)/1.055)**2.4),0);
  const surfaces = new Map([[null, [255,255,255]]]);
  function surface(el) {
    if (!surfaces.has(el)) surfaces.set(el,blend(rgb(css(el).backgroundColor),surface(el.parentElement)));
    return surfaces.get(el);
  }
  let count=0, low=Infinity;
  for (const el of all('body *')) {
    if (!shown(el) || !el.checkVisibility({opacityProperty:true}) || css(el).clipPath==='inset(50%)' ||
        !([...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()) ||
        el.matches('select, input[type=text], input[type=search]'))) continue;
    const s=css(el);
    if (parseFloat(s.fontSize)<14) errors.add('Below 14px '+label(el));
    const bg=surface(el), colour=rgb(el.matches('svg text, svg tspan') ? s.fill :
      el.matches('input:placeholder-shown') ? getComputedStyle(el,'::placeholder').color : s.color);
    colour[3]=(colour[3]??1)*Number(s.opacity);
    const fg=blend(colour,bg), a=lum(bg), b=lum(fg);
    const contrast=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    if (!(contrast>=4.5)) errors.add('Contrast '+contrast.toFixed(2)+' '+label(el));
    low=Math.min(low,contrast);
    count++;
  }
  const controls=all('button,a[href],input,select,textarea,summary,[role=button],[tabindex]')
    .filter(el => shown(el) && !el.matches(':disabled,[inert], [inert] *'));
  if (!controls.length || !count) errors.add('Empty render');
  for (const el of controls) {
    el.focus({preventScroll:true});
    const target=el.closest('label') || el, r=rect(target);
    if (r.width<44 || r.height<44) errors.add('Small target '+r.width+'x'+r.height+' '+label(el));
    if (document.activeElement!==el) errors.add('Unfocusable '+label(el));
    const s=css(target===el || css(el).opacity!=="0" ? el : target);
    if (s.outlineStyle==='none' || !parseFloat(s.outlineWidth))
      errors.add('Missing focus outline '+label(el));
    if (el.tabIndex>0) errors.add('Positive tab index '+label(el));
  }
  return {errors:[...errors],links,count,low,controls:controls.length};
}"""


def cases():
    for name in pages:
        for width in (*widths, 320, 720):
            yield name, width, False, False
        yield name, 720, False, True
        if name in homes:
            for width in widths:
                yield name, width, True, False


def check(browser, name, width, ar, forced, first_use=False):
    errors = []
    first = name in homes and width == 1440
    page = browser.new_page(viewport={"width": width, "height": 900}, offline=True,
                            forced_colors="active" if forced else "none", reduced_motion="reduce")
    try:
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("requestfailed", lambda r: errors.append(f"{r.failure} {r.url}"))
        page.on("request", lambda r: errors.append("Nonlocal " + r.url)
                if urlsplit(r.url).scheme not in ("file", "data", "blob") else None)
        options = (["lang=ar"] if ar else []) + (["first"] if first_use else [])
        page.goto((root / (name + ".html")).as_uri() + ("?" + "&".join(options) if options else ""))
        page.evaluate("async () => { await document.fonts.ready; await new Promise(requestAnimationFrame) }")
        if first_use and (page.locator(".first-note").count() != 1 or page.locator(".kpi .flat").count() != 4):
            errors.append("Expected four cards without comparisons on first use")
        capture = args.shots and not first_use and width in widths and (not ar or first)
        if capture:
            png = page.screenshot(full_page=not first, animations="disabled")
        page.keyboard.press("Tab")  # Establish keyboard modality before probing focus styles.
        result = page.evaluate(audit, dict(name=name, ar=ar, first=first, forced=forced, pages=pages))
        errors.extend(result["errors"])
        for href in set(result["links"]):
            u = urlsplit(href)
            if u.scheme != "file" or not Path(unquote(u.path)).is_file():
                errors.append("Broken or external link " + href)
        if capture and not errors:
            from PIL import Image
            path = root / "shots" / f"{name}-{width}{'-ar' if ar else ''}.webp"
            path.parent.mkdir(exist_ok=True)
            with Image.open(BytesIO(png)) as image:
                image.save(path, lossless=True, method=3)
            result["capture"] = True
        return errors, result
    finally:
        page.close()


passed, failed = Counter(), Counter()
labels = controls = images = 0
minimum = float("inf")
with sync_playwright() as playwright:
    binary = os.environ.get("CHROMIUM") or shutil.which("chromium")
    chromium = playwright.chromium.launch(executable_path=binary)
    runs = [(*case, False) for case in cases()]
    runs.extend((name, 1440, ar, False, True) for name in homes for ar in (False, True))
    for name, width, ar, forced, first_use in runs:
        category = "First use" if first_use else "Forced colours" if forced else "Arabic" if ar else "English" if width in widths else "Reflow"
        try:
            problems, data = check(chromium, name, width, ar, forced, first_use)
            labels += data["count"]
            controls += data["controls"]
            images += int(data.get("capture", False))
            if data["low"] is not None:
                minimum = min(minimum, data["low"])
        except Exception as exc:
            problems = [str(exc)]
        if problems:
            failed[category] += 1
            print(f"FAIL {category} {name} {width}:", " | ".join(problems), flush=True)
        else:
            passed[category] += 1
    chromium.close()
for category in ("English", "Arabic", "Reflow", "Forced colours", "First use"):
    print(f"{category}: {passed[category]} passed, {failed[category]} failed")
print(f"Layouts: {sum(passed.values())} passed, {sum(failed.values())} failed")
print(f"Text elements: {labels}, minimum contrast {minimum:.2f}. Controls: {controls}. Captures: {images}.")
raise SystemExit(1 if failed else 0)
