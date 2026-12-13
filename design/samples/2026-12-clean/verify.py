#!/usr/bin/env python3
"""Run the offline Wave 1 sample checks. Requires Python 3.10+, Playwright and Chromium.

    python verify.py --browser /path/to/chromium
    python verify.py --pages home lesson math --no-shots --report /tmp/focused.json

Supply CHROMIUM or --browser if Playwright's Chromium is not installed.
The samples themselves run without a browser driver, package manager or server.
"""
import argparse
import asyncio
from collections import Counter
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit, unquote

from playwright.async_api import async_playwright, Error as PlaywrightError

HERE = Path(__file__).resolve().parent
REQUIRED = set("""index home home-ar lesson lesson-ar math math-ar teen teen-lesson aac
parent parent-progress teacher teacher-progress therapist therapist-progress school
district operator operator-detail email marketing pricing families""".split())
VIEWS = {390: 844, 834: 1112, 1112: 834, 1440: 960}
STATES = ("empty", "loading", "error", "offline")


def arguments():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", default=os.getenv("CHROMIUM"))
    parser.add_argument("--root", type=Path, default=HERE)
    parser.add_argument("--report", type=Path, default=HERE / "verification.json")
    parser.add_argument("--pages", nargs="+", help="Run just these file stems")
    parser.add_argument("--no-shots", action="store_true", help="Do not write screenshots")
    args = parser.parse_args()
    args.root = args.root.resolve()
    return args


def inventory(args):
    actual = {f.stem for f in args.root.glob("*.html")}
    required = {Path(p).stem for p in args.pages} if args.pages else REQUIRED
    return sorted((required & actual) if args.pages else actual), sorted(required - actual)


def save(args, report):
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf8")


def main():
    args = arguments()
    pages, missing = inventory(args)
    report = {"views": VIEWS, "missing": missing, "tests": [], "pairs": []}
    if missing:
        print(f"Missing {len(missing)} required pages: " + ", ".join(missing), file=sys.stderr)
    if not pages:
        report["summary"] = dict(pages=0,missing=len(missing),passed=0,failed=0)
        save(args, report)
        return 1
    return asyncio.run(run(args, pages, report))


# Work on actual Chromium-computed values. Pixels in pictures, shadows, overlays,
# pseudo-elements and chart hatching still need a visual review.
CHECK = r"""async ({slug, variant, embedded}) => {
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const style = e => getComputedStyle(e);
  const rect = e => e.getBoundingClientRect();
  const visible = e => e && e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})
    && rect(e).width > 0 && rect(e).height > 0 && !e.closest('[hidden],.sr-only,.visually-hidden');
  const select = s => all(s).filter(visible);
  const label = e => (e.getAttribute('aria-label') || e.innerText || e.title || e.alt || e.textContent || '')
    .replace(/\s+/g,' ').trim().slice(0,50);
  const where = e => e.tagName.toLowerCase()+(e.id?'#'+e.id:e.classList.length?'.'+e.classList[0]:'')+' '+label(e);
  const errors = new Set();
  const err = s => errors.add(s);
  const root = document.documentElement;
  const learner = document.body.classList.contains('learner');
  const target = learner ? 64 : 44;
  const textSize = learner ? 18 : 16;
  const state = variant.startsWith('state=') ? variant.split('=')[1] : '';
  const pairs = new Map();
  let targets = 0, minTarget = Infinity, texts = 0, minText = Infinity, icons = 0, boundaries = 0, fold = null;
  const rgb = value => {
    const m = value.match(/[\d.]+/g);
    if (!m || !value.startsWith('rgb')) throw Error('Non-sRGB CSS value '+value);
    const [r,g,b,a=1] = m.map(Number);
    return [r,g,b,a];
  };
  const code = c => '#'+c.slice(0,3).map(x => Math.round(x).toString(16).padStart(2,'0')).join('').toUpperCase();
  const white = [255,255,255,1];
  const over = (a,b) => a.slice(0,3).map((x,i) => x*a[3]+b[i]*(1-a[3])).concat(1);
  const background = e => {
    if (!e) return white;
    const c = rgb(style(e).backgroundColor);
    return c[3] === 1 ? c : over(c,background(e.parentElement));
  };
  const luminance = c => c.slice(0,3).reduce((sum,x,i) => {
    const s = x/255;
    return sum+[0.2126,0.7152,0.0722][i]*(s <= 0.04045 ? s/12.92 : ((s+0.055)/1.055)**2.4);
  },0);
  const ratio = (a,b) => {
    const x=luminance(a), y=luminance(b);
    return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
  };
  function pair(kind, e, fore, back, threshold) {
    // Include translucent ink and opacity applied to a whole control or group.
    let fg = over(fore,back), bg = back;
    for (let n=e; n; n=n.parentElement) {
      const opacity = Number(style(n).opacity);
      if (opacity < 1) {
        const beneath = background(n.parentElement);
        fg = over([...fg.slice(0,3),opacity],beneath);
        bg = over([...bg.slice(0,3),opacity],beneath);
      }
    }
    const r = ratio(fg,bg);
    const key = [kind,code(fg),code(bg),r.toFixed(3),threshold].join(' ');
    pairs.set(key,(pairs.get(key)||0)+1);
    if (r < threshold) err(kind+' '+r.toFixed(2)+' < '+threshold+' '+code(fg)+' on '+code(bg)+' at '+where(e));
  }
  if (root.scrollWidth > root.clientWidth+1) err('Horizontal overflow '+root.scrollWidth+' > '+root.clientWidth);
  if (!document.title || !root.lang) err('Missing title or language');
  if (slug.endsWith('-ar') && (root.lang!=='ar' || style(root).direction!=='rtl')) err('Arabic language/direction missing');
  if (state) {
    const sections=select('#state-card [data-example]');
    if (!visible($('#state-card')) || visible($('#sample')) || sections.length!==1 ||
        sections[0]?.dataset.example!==state || !visible(sections[0]?.querySelector('h1'))) err('Missing isolated '+state+' panel');
  } else if (!visible($('#sample')) || visible($('#state-card'))) err('Missing ready surface');
  if (variant.includes('=') && !state) {
    const [key,value]=variant.split('=');
    if (root.dataset[key]!==value) err('Variant not active: '+variant);
  }
  const fonts = [...new Set([...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family))].sort();
  for (const f of document.fonts) if (f.status==='error') err('Font load failed '+f.family);
  if (!fonts.length) err('No local web font loaded');
  if (slug.endsWith('-ar') && !fonts.includes('NotoArabic')) err('Arabic web font not loaded');
  if (variant==='type=readable' && !fonts.includes('Atkinson')) err('Readable font not loaded');
  if (variant==='type=round' && (!fonts.includes('Fredoka') || !fonts.includes('Nunito'))) err('Rounded fonts not loaded');
  for (const e of select('img')) {
    if (!e.complete || !e.naturalWidth) err('Image failed '+e.getAttribute('src'));
    if (!e.hasAttribute('alt')) err('Missing image alternative '+e.getAttribute('src'));
  }
  for (const e of select('body *')) {
    const s=style(e);
    const durations = xs => xs.split(',').map(x => parseFloat(x)*(x.trim().endsWith('ms') ? 1 : 1000));
    const times = [...durations(s.animationDuration),...durations(s.transitionDuration)];
    if (times.some(x=> x>(learner ? 0 : 200))) err('Motion exceeds limit '+where(e));
    if (s.filter.includes('blur(') && label(e)) err('Blurred text '+where(e));
    const hasText = [...e.childNodes].some(n=>n.nodeType===Node.TEXT_NODE && n.nodeValue.trim());
    const input = e.matches('input:not([type=checkbox],[type=radio],[type=range],[type=hidden]),textarea,select');
    if ((!hasText && !input) || e.matches('option,script,style,template,title,desc')) continue;
    const placeholder = input && !e.value && e.placeholder;
    if (input && !placeholder && !e.value) continue;
    const face = placeholder ? getComputedStyle(e,'::placeholder') : s;
    const px = parseFloat(face.fontSize), large = px>=24 || (px>=18.666 && parseInt(face.fontWeight,10)>=700);
    texts++;
    minText = Math.min(minText,px);
    if (px+0.01 < textSize) err('Small text '+px+'px at '+where(e));
    pair(large?'large':'text',e,rgb(face.color),background(e),large ? 3 : 4.5);
  }
  for (const e of select('svg.glyph,svg[role="img"][stroke="currentColor"]')) {
    icons++;
    pair('icon',e,rgb(style(e).color),background(e),4.5);
  }
  for (const e of select('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=radio],[role=switch],[role=tab],[role=checkbox],[tabindex="0"],[contenteditable=true]')) {
    // A native input with an enclosing or associated label has a larger clickable target.
    let b=rect(e);
    if (e.labels) for (const l of e.labels) {
      if (visible(l) && Math.min(rect(l).width,rect(l).height)>Math.min(b.width,b.height)) b=rect(l);
    }
    targets++;
    minTarget=Math.min(minTarget,b.width,b.height);
    if (Math.min(b.width,b.height)+0.01<target) err('Small target '+b.width.toFixed(1)+'×'+b.height.toFixed(1)+' at '+where(e));
    if (learner && e.querySelector('svg.glyph') && !e.innerText.trim() && !e.getAttribute('aria-label')) err('Unlabelled icon control '+where(e));
    const s=style(e);
    // Required outlines: text fields, marked boundaries, and visibly outlined
    // action controls. A contrasting solid fill can also define a button edge.
    const outlined = parseFloat(s.borderTopWidth)>=1 && !['none','hidden'].includes(s.borderTopStyle)
      && rgb(s.borderTopColor)[3]>0;
    const field=e.matches('input:not([type=checkbox],[type=radio],[type=range]),textarea,select');
    if (!field && !e.matches('[data-boundary],.btn,button,[role=button]')) continue;
    if (!field && !outlined && !e.matches('[data-boundary]')) continue;
    const outer=background(e.parentElement), fill=background(e);
    const line=outlined ? over(rgb(s.borderTopColor),fill) : fill;
    const border=ratio(line,outer)>=ratio(fill,outer)?line:fill;
    boundaries++;
    pair('boundary',e,border,outer,3);
  }
  // Only the chart series, marker outlines and brand silhouette carry meaning.
  // Samples use a white gap between adjacent bars. Compare series to that canvas.
  for (const e of select('.ad-mark,.ad-seg,.ad-track>[class^="ad-"],.aivo-mark>span,.node,.math-axis button>span')) {
    const s=style(e);
    const swatch=e.matches('.node,.math-axis button>span')?s.borderTopColor:s.backgroundColor;
    if (rgb(swatch)[3]>0) {
      boundaries++;
      pair('boundary',e,rgb(swatch),background(e.parentElement),3);
    }
  }
  if (!state && !embedded && slug.startsWith('lesson')) {
    const path = select('#beats li');
    if (innerWidth===390 && variant!=='path=full') {
      if (path.length || !visible($('#beat-toggle'))) err('Expected compact path');
    } else if (path.length!==6) err('Expected six path labels');
  }
  if (!state && !embedded && ['home-ar','math-ar','lesson-ar'].includes(slug)) {
    const mirror = slug==='lesson-ar' ? '#beats li' : slug==='math-ar' ? '.math-keys button' : '.home-top nav>*';
    const items=select(mirror);
    if (items.length>1 && rect(items[0]).x<=rect(items[1]).x) err('Expected mirrored controls at '+mirror);
    if (slug==='math-ar' && style($('#answer')).direction!=='ltr') err('Mathematical input must retain LTR order');
    const points=select('#sample [data-point]');
    if (points.length>1 && rect(points[0]).x>=rect(points[1]).x) err('Number line changed mathematical direction');
  }
  if (!state && !embedded && innerWidth===390 && ['home','home-ar','lesson','lesson-ar','teen','teen-lesson'].includes(slug)) {
    const xs=select(slug.includes('lesson')?'#sample [data-point]':'#sample #start');
    if (!xs.length) err('No Start or placeable activity');
    else {
      fold=Math.ceil(Math.max(...xs.map(e=>rect(e).bottom)));
      if (fold>innerHeight) err('Primary content below fold at '+fold);
    }
  }
  if (!embedded && !state && ['math','math-ar'].includes(slug)) {
    const review = $('#review-answer');
    if (!visible(review)) err('Missing visible Math Review action');
    else {
      const box = rect(review);
      fold = Math.ceil(box.bottom);
      if (box.left < 0 || box.right > innerWidth || box.top < 0 || fold > innerHeight)
        err('Math Review outside '+innerWidth+'×'+innerHeight+' viewport, bottom at '+fold+'px');
    }
    const keys = select('button[data-key]').map(e=>e.dataset.key);
    for (const key of [...'0123456789/.−()','fraction','backspace']) if (!keys.includes(key)) err('Missing keypad control '+key);
    if (!visible($('#answer-label')) || !visible($('#format'))) err('Missing answer label or format hint');
  }
  if (!embedded && !state && ['home','home-ar','lesson','lesson-ar','math','math-ar'].includes(slug) &&
      !$('.scan-map li')) err('No scan order map');
  const links = all('a[href],link[rel=stylesheet],script[src],img[src],iframe[src]').map(e=>e.href||e.src)
    .filter(u=>u && !u.startsWith('data:') && !u.startsWith('blob:'));
  for (const a of all('a[href]')) {
    const h=a.getAttribute('href');
    if (!h || h==='#') err('Empty link '+where(a));
    if (a.hash && a.pathname===location.pathname && !document.getElementById(decodeURIComponent(a.hash.slice(1)))) err('Missing anchor '+a.hash);
  }
  return {texts,minText:isFinite(minText)?minText:null,icons,targets,minTarget:isFinite(minTarget)?minTarget:null,boundaries,fonts,fold,links,errors:[...errors],pairs:Object.fromEntries(pairs)};
}"""

ACCESS = r"""() => {
  const errors=[];
  const controls=[...document.querySelectorAll('body *')].filter(e=>e.checkVisibility() && e.getBoundingClientRect().height);
  const cards=controls.filter(e=>e.matches('.card,article,[data-card]'));
  if (!matchMedia('(forced-colors: active)').matches || !matchMedia('(prefers-reduced-motion: reduce)').matches)
    errors.push('Media emulation unavailable');
  for (const e of controls) {
    const s=getComputedStyle(e);
    if ([s.animationDuration,s.transitionDuration].some(x=>x.split(',').some(t=>parseFloat(t)>0)))
      errors.push('Motion with reduced motion for '+e.tagName+'.'+e.classList[0]);
  }
  for(const e of cards) {
    const s=getComputedStyle(e);
    if (['Top','Bottom','Left','Right'].some(side=>parseFloat(s['border'+side+'Width'])<1 ||
       ['hidden','none'].includes(s['border'+side+'Style']) ||
       s['border'+side+'Color']===s.backgroundColor || s['border'+side+'Color']==='rgba(0, 0, 0, 0)'))
      errors.push('Forced-colors border missing for '+e.tagName+'.'+e.classList[0]);
  }
  return {errors:[...new Set(errors)],forcedCards:cards.length};
}"""


def variants(slug):
    yield "ready"
    if slug == "index":
        return
    yield from ("state=" + state for state in STATES)
    if slug in ("home", "lesson"):
        yield from ("type=round", "type=readable", "calm=1", "palette=warm")
    if slug in ("home-ar", "lesson-ar"):
        yield "calm=1"
    if slug in ("lesson", "lesson-ar"):
        yield "path=full"
    if slug in ("parent", "marketing"):
        yield from ("action=violet", "palette=warm")


def shot_name(slug, width, variant):
    if variant == "ready":
        return f"shots/{slug}-{width}.png"
    if width == 390 and slug in ("home", "lesson", "parent") and not variant.startswith("state="):
        tag = variant.split("=")[1] if variant != "calm=1" else "calm"
        return f"shots/{slug}-{tag}-{width}.png"
    return None


def check_links(links):
    problems = []
    for link in set(links):
        url = urlsplit(link)
        path = Path(unquote(url.path))
        if url.scheme != "file":
            problems.append("Nonlocal link " + link[:100])
        elif not path.is_file():
            problems.append("Broken link " + path.name)
        elif url.fragment and path.suffix == ".html":
            fragment = unquote(url.fragment)
            source = path.read_text(encoding="utf8")
            if not any(f"id={q}{fragment}{q}" in source for q in ("'", '"')):
                problems.append(f"Missing destination {path.name}#{fragment}")
    return problems


async def inspect(page, args, slug, width, variant, errors, colors):
    result = dict(file=slug + ".html", width=width, height=VIEWS[width], variant=variant, errors=errors,
                  targets=0, minTarget=None, texts=0, minText=None, icons=0, boundaries=0, forcedCards=0,
                  fonts=[], fold=None, shot=None)
    src = (args.root / result["file"]).as_uri()
    if variant != "ready":
        src += "?" + variant
    await page.goto(src, wait_until="load")
    # Resolve lazy assets without a network connection or a scroll offset.
    await page.evaluate("""async () => {
      for(const e of document.querySelectorAll('img,iframe')) e.loading='eager';
      await document.fonts.ready;
      await Promise.allSettled([...document.images].map(img=>img.decode()));
    }""")
    shot = shot_name(slug, width, variant)
    if shot and not args.no_shots:
        await page.screenshot(path=str(args.root / shot), full_page=False)
        result["shot"] = shot
    if variant == "ready":
        await page.evaluate("""async () => {
          for(const e of document.querySelectorAll('details.review-control,details.scan-map')) e.open=true;
          await document.fonts.ready;
        }""")
    visible_embeds = 0
    for frame in page.frames:
        embedded = frame != page.main_frame
        # An alternative-state panel hides the whole normal surface, including
        # its lesson frame. Chromium defers fonts in a display:none frame.
        if embedded and not await (await frame.frame_element()).is_visible():
            continue
        if frame.url == "about:blank":
            errors.append("Blank embedded frame")
            continue
        name = Path(urlsplit(frame.url).path).stem
        if embedded and name == "lesson":
            visible_embeds += 1
        await frame.evaluate("document.fonts.ready.then(()=>true)")
        audit = await frame.evaluate(CHECK, dict(slug=name, variant="ready" if embedded else variant, embedded=embedded))
        prefix = f"{name} frame: " if embedded else ""
        errors.extend(prefix + error for error in audit["errors"])
        if not embedded:
            result["fold"] = audit["fold"]
        errors.extend(check_links(audit["links"]))
        colors.update(audit["pairs"])
        for key in ("targets", "texts", "icons", "boundaries"):
            result[key] += audit[key]
        for key in ("minText", "minTarget"):
            size = audit[key]
            if isinstance(size, (int, float)):
                result[key] = round(min(size, result[key] if result[key] is not None else size), 2)
        result["fonts"] = sorted(set(result["fonts"]) | set(audit["fonts"]))
    if slug == "marketing" and not variant.startswith("state=") and visible_embeds != 1:
        errors.append("Expected one visible lesson preview")
    if variant == "ready":
        try:
            await page.emulate_media(forced_colors="active", reduced_motion="reduce")
            for frame in page.frames:
                if frame != page.main_frame and not await (await frame.frame_element()).is_visible():
                    continue
                audit = await frame.evaluate(ACCESS)
                result["forcedCards"] += audit["forcedCards"]
                errors.extend(audit["errors"])
        finally:
            await page.emulate_media(forced_colors="none", reduced_motion="no-preference")
    result["errors"] = sorted(set(errors))
    return result


async def verify_width(browser, args, pages, width, colors):
    context = await browser.new_context(viewport=dict(width=width, height=VIEWS[width]),
                                        service_workers="block", offline=True, device_scale_factor=1)
    page = await context.new_page()
    page.set_default_timeout(10000)
    errors = []

    async def local_only(route):
        if urlsplit(route.request.url).scheme in {"file", "data", "blob", "about"}:
            await route.continue_()
        else:
            errors.append("Blocked external request " + route.request.url[:100])
            await route.abort()

    await context.route("**/*", local_only)
    page.on("requestfailed", lambda r: errors.append("Request failed " + Path(urlsplit(r.url).path).name))
    page.on("pageerror", lambda e: errors.append("JavaScript error " + str(e)[:200]))
    page.on("console", lambda m: errors.append("Console " + m.text[:180]) if m.type == "error" else None)
    tests = []
    try:
        for slug in pages:
            for variant in variants(slug):
                errors = []
                try:
                    result = await inspect(page, args, slug, width, variant, errors, colors)
                except PlaywrightError as e:
                    result = dict(file=slug + ".html", width=width, height=VIEWS[width], variant=variant,
                                  errors=errors + ["Playwright error " + str(e)[:400]])
                tests.append(result)
                if result["errors"]:
                    print(f"{slug} {width} {variant}: " + " | ".join(result["errors"]), flush=True, file=sys.stderr)
    finally:
        await context.close()
    return tests


async def run(args, pages, report):
    colors = Counter()
    if not args.no_shots:
        (args.root / "shots").mkdir(exist_ok=True)
    executable = str(Path(args.browser).resolve()) if args.browser else None
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=executable, args=["--disable-gpu"])
        report["browser"] = "Chromium " + browser.version
        try:
            groups = await asyncio.gather(*(verify_width(browser, args, pages, w, colors) for w in VIEWS))
        finally:
            await browser.close()
    tests = sorted((t for group in groups for t in group), key=lambda t: (t["file"], t["width"], t["variant"]))
    report["tests"] = tests
    for key, count in sorted(colors.items()):
        kind, fg, bg, ratio, required = key.split()
        report["pairs"].append(dict(kind=kind, fg=fg, bg=bg, ratio=float(ratio), minimum=float(required), count=count))
    failed = sum(bool(t["errors"]) for t in tests)
    summary = {k: sum(t.get(k, 0) for t in tests) for k in ("targets", "icons", "texts", "boundaries", "forcedCards")}
    summary.update(pages=len(pages), missing=len(report["missing"]), passed=len(tests)-failed, failed=failed,
                   shots=sum(bool(t.get("shot")) for t in tests), pairs=len(report["pairs"]))
    report["summary"] = summary
    save(args, report)
    print(json.dumps(summary))
    return int(bool(report["missing"] or failed))


if __name__ == "__main__":
    sys.exit(main())
