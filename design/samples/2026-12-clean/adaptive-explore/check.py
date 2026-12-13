#!/usr/bin/env python3
"""Run 'python check.py' alongside Aivo-Adaptive-Explore.html.

Requires Python 3.10+, Playwright and Chromium. Use a Playwright installation
or set CHROMIUM_PATH to an installed Chromium. No web server is needed.
The browser runs offline. Only synthetic interactions are used.
"""
import base64
import hashlib
import json
import os
import sys
import traceback
from pathlib import Path

from playwright.sync_api import sync_playwright

HTML = Path(__file__).resolve().with_name("Aivo-Adaptive-Explore.html")
LAYOUTS = [(390, 844), (834, 1112), (1112, 834), (1440, 900), (320, 680), (640, 700)]
STATES = [(320, 680), (390, 844), (768, 1024), (800, 600), (834, 1112),
          (1112, 834), (1440, 900)]
MODE_MIN = {"standard": 64, "supported": 64, "low_verbal": 72,
            "non_verbal": 88, "pre_symbolic": 96, "safe_unknown": 72}

# These checks deliberately reference the offline sample's JavaScript state.
# Never evaluate a production lesson or a raw payload here.
MATRIX = r"""
({layout, gradesToTest, minima}) => {
  const rect = node => node?.getBoundingClientRect();
  const overlaps = (r,s) => !!s &&
    Math.min(r.right,s.right) - Math.max(r.left,s.left) > 1 &&
    Math.min(r.bottom,s.bottom) - Math.max(r.top,s.top) > 1;
  const spills = (r,w) => r.top < w.top-1 || r.bottom > w.bottom+1 ||
    r.left < w.left-1 || r.right > w.right+1;
  const issues = {};
  let count = 0;
  function report(reason) {
    // Limit diagnostics to the fixture, configuration and geometry check.
    const key = [active, p.kind, p.grade, p.big, reason].join('/');
    issues[key] = (issues[key] || 0) + 1;
  }
  function bounds() {
    count++;
    if (document.documentElement.scrollWidth > innerWidth+1) report('page width');
    const question = rect($('.question'));
    const observation = rect($('.observation'));
    const world = rect($('.world'));
    const covered = r => overlaps(r,question) || overlaps(r,observation);
    if (layout) {
      if (!audioFiles[view.prompt]) report('missing prompt audio');
      const controls = [...root.querySelectorAll('button,input,textarea')]
        .filter(node => node.offsetWidth);
      const boxes = controls.map(rect);
      for (const [i,control] of controls.entries()) {
        const box = boxes[i];
        const check = reason => report('control ' + i + ' ' + reason);
        if (Math.min(box.width,box.height) < p.target-0.4) check('target');
        if (box.right > innerWidth+1 || box.left < -1) check('horizontal clipping');
        if (control.closest('.world')) {
          if (covered(box)) check('obscured');
          if (spills(box,world)) check('clipped');
        }
        if (boxes.slice(0,i).some(b => overlaps(box,b))) check('overlap');
        if (control.matches('button') && control.scrollWidth > control.clientWidth+2)
          check('label width');
        if (!control.getAttribute('aria-label') && !control.textContent.trim() &&
            !control.labels?.length && !control.getAttribute('aria-labelledby'))
          check('missing name');
      }
      for (const node of root.querySelectorAll(
        '.readout,.math-totals,.writing-part,.reading-row,.science-knob'
      )) if (spills(rect(node),world)) report('outside activity');
    } else {
      for (const node of root.querySelectorAll(
        '.reading-book,.reading-tile,.writing-part,.math-scout,.math-totals,'+
        '.card-tile,.readout,.starter,.science-knob'
      )) {
        const box = rect(node);
        if (covered(box)) report('obscured');
        if (spills(box,world)) report('clipped');
        if (node.matches('.reading-tile') && overlaps(box,rect($('.reading-book'))))
          report('book overlap');
        if (node.matches('.math-scout') && overlaps(box,rect($('.math-totals'))))
          report('totals overlap');
        if (node.matches('button') && node.scrollWidth > node.clientWidth+2)
          report('label width');
      }
    }
  }
  const stateIds = ['reading0','reading1','reading2','writing0','writing1','writing2',
                    'math1','math2','p0','p3','p5','p6','science2'];
  const ids = layout ? Object.keys(tasks) : stateIds;
  const modesToTest = layout ? Object.keys(minima) :
    ['standard','low_verbal','non_verbal','safe_unknown'];
  const enlarge = layout ? [gradesToTest.length===2] : [true,false];
  for (const grade of gradesToTest) for (const mode of modesToTest)
    for (const big of enlarge) for (const id of ids) {
      cfg = {grade:String(grade),mode,big,font:big,calm:layout && big,contrast:big,speed:3000};
      if (!render(id) || active!==id || p.kind!==mode) report('render');
      if (p.target!==Math.max(grade<=2 ? 72 : 64, minima[mode])) report('target floor');
      if (layout) {
        bounds();
      } else {
        const buttons = [...root.querySelectorAll('.world button')];
        if (!buttons.length) buttons.push($('.hint'));
        for (const button of buttons) {
          const repetitions = id.startsWith('writing') ? 3 : 1;
          for (let tap=0;tap<repetitions;tap++) {
            button.click();
            bounds();
          }
        }
      }
    }
  return {count,issues};
}
"""


def require(condition, reason):
    if not condition:
        raise AssertionError(reason)


def matrix(page, layout, stats):
    key = "layouts" if layout else "interaction_states"
    rows = stats[key] = {}
    for width, height in LAYOUTS if layout else STATES:
        page.set_viewport_size({"width": width, "height": height})
        grades = ([1, 10] if width in (320, 640) else [1, 4, 7, 10]) if layout else [1]
        result = page.evaluate(MATRIX, dict(layout=layout, gradesToTest=grades, minima=MODE_MIN))
        rows[f"{width}x{height}"] = result["count"]
        if result["issues"]:
            stats["issues"] = list(result["issues"].items())[:8]
            raise AssertionError(f"{key} at {width}x{height}")
        require(result["count"] == (71 * 6 * len(grades) if layout else 448), "case count")
    require(sum(rows.values()) == (8520 if layout else 3136), key)


def interactions(page, stats):
    ev, get = page.evaluate, page.locator

    def click(selector, index=0):
        get(selector).nth(index).click()

    def opt(key, value):
        page.select_option("#" + key, str(value))

    def change(key, value):
        click("#options")
        opt(key, value)
        click("#apply")

    require(ev("""minima => {
      const knownGrades = ['PRE_K','K',...Array.from({length:12}, (_,i)=>String(i+1))];
      return Object.keys(tasks).length===71 && grades.length===14 &&
        Object.keys(modes).length===6 && grades.every((g,i)=>g===knownGrades[i] &&
          Object.keys(minima).every(m=>{
            const x=profile(g,m);
            return Object.hasOwn(modes,m) && x.band===(i<4?'prek2':i<7?'g35':i<10?'g68':'g912')
              && x.target===Math.max(i<4?72:64,minima[m]) && x.kind===m;
          }));
    }""", MODE_MIN), "profile mapping")
    stats["profile_mappings"] = 84

    change("example", 1)
    click(".math-scout")
    click(".math-scout", 2)
    click(".answer-buttons button", 2)
    require(ev("view.state.chosen.size===2 && view.state.choice===2"), "count and choice")
    change("example", 8)
    require(ev("p.teen && p.point && view.state.chosen.size===2 && "
               "$('.coach img').dataset.pose==='teen'"), "older counting")
    require(get('.math-scout[aria-pressed=true]').count() == 2 and
            get('.answer-buttons button[aria-pressed=true]').count() == 1, "preserve answers")
    click(".speakbar button", 2)
    require(ev("$('#announcement').textContent==='More time'"), "communication bar")
    subjects = {"reading":"reading2", "writing":"p3", "science":"science1",
                "music":"music2", "math":"math0"}
    for subject, task in subjects.items():
        opt("subject", subject)
        require(ev("active") == task and ev("p.point && p.teen") and
                get(".speakbar button").count() == 4, "mixed subjects")
    require(ev("view.state.chosen.size===2"), "subject draft")
    change("mode", "pre_symbolic")
    require(get(".cause-tap").count() == 1 and get(".answer-buttons").count() == 0,
            "cause and effect")
    for subject in subjects:
        opt("subject", subject)
        before = get(".cause-status").text_content()
        click(".cause-tap")
        require(get(".cause-status").text_content() != before, "tap response")
    change("mode", "standard")
    require(ev("view.state.chosen.size===2 && view.state.choice===2"), "restore draft")
    stats["mixed_subjects"] = len(subjects)

    click(".floor button")
    click(".tool-grid button", 4)
    get("#support textarea").fill("A temporary note")
    click("#support .solid")
    click(".floor button", 1)
    require(get("#pause").is_visible(), "break")
    click("#pause .solid")
    click(".floor button", 2)
    require("No message" in get("#support").inner_text(), "local request")
    click("#support .solid")
    require(ev("view.state.notes==='A temporary note'"), "note draft")

    change("example", 5)
    get(".world input").press("ArrowRight")
    require(ev("view.state.range===3"), "graph keyboard")
    change("mode", "non_verbal")
    require(get(".world input").input_value() == "3", "graph restored")
    click(".adjust button", 1)
    require(ev("view.state.range===4"), "graph more")
    change("example", 2)
    labels = get(".order-tile span")
    before = labels.all_text_contents()
    click(".order-tile", 2)
    click(".order-tile")
    require(labels.all_text_contents() == before[::-1], "event swap")
    change("mode", "standard")
    require(labels.all_text_contents() == before[::-1], "sequence restored")
    require(ev("view.prompt===view.fullPrompt"), "full prompt")
    click(".hint")
    require(get(".hint").get_attribute("aria-pressed") == "true", "toggle hint")
    change("example", 6)
    click(".starter")
    page.keyboard.type("I notice a change.")
    draft = get("#draft").input_value()
    require("As the sun moves," in draft and "a change." in draft, "sentence frame")
    change("mode", "low_verbal")
    require(draft == get("#draft").input_value() and ev("view.prompt!==view.fullPrompt"),
            "short prompt with draft")
    change("example", 7)
    require(ev("p.calm && p.unknown && p.words"), "safe fallback")
    for idx in range(5):
        click("#options")
        opt("mode", "standard")
        opt("wire", f"p{idx}")
        click("#apply")
        click(".card-tile")
        require(get(".card-tile[aria-pressed=true]").count() == 1, "mark item")
        click(".card-tile")
        require(get(".card-tile[aria-pressed=true]").count() == 0, "undo mark")
        if idx != 4:
            click(".answer-buttons button", 1)
            require(ev("view.state.choice===1"), "select choice")
        else:
            require(get(".answer-buttons").count() == 0, "placement only")
        click(".listen")
        page.wait_for_function("voice!==null && document.querySelector('.listen')"
                               ".getAttribute('aria-pressed')==='true'")
        click(".listen")
    stats["lesson_samples"] = 7

    require(ev("""()=>{
      const old=samples[0];
      render('p0');
      $('.card-tile').click();
      const n=structuredClone(old);
      n.prompt='How many crabs?';
      n.sources=['Red','Blue'].map(label=>({label,category:'item',text:true}));
      n.zones[0].capacity=2;
      n.answer.options=[1,2];
      n.answer.question='How many crabs?';
      n.greet='Choose a crab.';
      samples[0]=n;
      if(!render('p0') || view.prompt!==n.prompt || root.querySelectorAll('.card-tile').length!==2
         || view.state.chosen.size!==0 || view.state.choice!=null) return false;
      $('.card-tile').click();
      const save=view.state;
      samples[0]={...n,invalid:true};
      if(render('p0') || save!==view.state || save.chosen.size!==1) return false;
      if(!support.open || !support.innerText.includes('unavailable')) return false;
      support.querySelector('.solid').click();
      samples[0]=old;
      return render('p0') && view.state.chosen.size===1 && view.state.choice===1;
    }"""), "replacement and incompatible content")

    click("#options")
    opt("example", 1)
    click("#access summary")
    click("#scan")
    opt("speed", "8000")
    click("#apply")
    page.wait_for_selector("[data-scan=true]")
    require(ev("mark.matches('.listen')"), "scan start")
    page.keyboard.press("Space")
    require(get(".listen").get_attribute("aria-pressed") == "true", "scan listen")
    ev("advance()")
    require(ev('mark.matches(".math-scout")'), "scan order")
    page.keyboard.press("Space")
    require(ev("view.state.chosen.size===1"), "scan choose")
    page.keyboard.press("Escape")
    require(ev("scanPaused && !mark"), "pause scan")
    page.keyboard.press("Escape")
    require(ev("!scanPaused && !!mark"), "resume scan")
    page.keyboard.press("Escape")
    require(ev("profile('4','unrecognized').unknown"), "unknown profile")
    page.reload()
    require(ev("view.state.chosen.size===0 && !view.state.notes && active==='math0'"),
            "draft cleared on reload")
    page.emulate_media(forced_colors="active", reduced_motion="reduce")
    for task in ["math0", "math3", "reading2", "p6", "p5", "writing2", "music0", "science1"]:
        ev("id=>render(id)", task)
        require(ev('root.querySelector("button").getBoundingClientRect().height>=64'),
                "forced color rendering")
    stats["forced_colors_smoke_views"] = 8


def phone(page, stats):
    # Only the current activity should be on a phone. Numeric answers and
    # the sequence task are activity content, not a navigable lesson path.
    measured = {"controls": 0, "min_width": 390, "min_height": 844}
    stats["phone_390x844"] = measured

    def measure(selector, minimum):
        sizes = page.locator(selector).evaluate_all("""nodes => nodes.map(b => {
          const r=b.getBoundingClientRect();
          return [r.width,r.height,r.left,r.right];
        })""")
        require(len(sizes) > 0, "missing support controls")
        for width, height, left, right in sizes:
            require(min(width, height) >= max(64, minimum), "phone target " + selector)
            require(left >= 0 and right <= 390, "phone horizontal clipping")
            measured["min_width"] = min(measured["min_width"], width)
            measured["min_height"] = min(measured["min_height"], height)
            measured["controls"] += 1

    def button(container, label):
        page.locator(container).get_by_role("button", name=label, exact=True).click()

    for mode, minimum in MODE_MIN.items():
        require(page.evaluate("""mode => {
          cfg={grade:'10',mode};
          return render('math0') && root.querySelectorAll('article').length===1 &&
            root.querySelectorAll('.world').length===1 &&
            ![...root.querySelectorAll(
              '.stepper,.lesson-path,.path-steps,[role="progressbar"],[data-stepper],'+
              '[aria-label*="lesson path" i],[aria-label*="steps" i],nav ol'
            )].some(e=>e.getClientRects().length);
        }""", mode), "one current activity without visible stepper")
        measure("#lessons .floor button", minimum)
        if mode != "pre_symbolic":
            measure("#lessons .hint, #lessons .listen", minimum)
        for action, title in [
            ("Show differently", "Another way"),
            ("Ask my coach", "A hint from your coach"),
            ("My words", "My words"),
            ("Notes", "My notes"),
            ("Get my adult", "I need an adult"),
        ]:
            button(".floor", "Help")
            require(page.locator("#support[open] h2").inner_text() == "How can I help?",
                    "help menu")
            if action == "Show differently":
                measure("#support[open] button", minimum)
            button("#support", action)
            require(page.locator("#support[open] h2").inner_text() == title, "help action")
            measure("#support[open] button,#support[open] textarea", minimum)
            button("#support", "Back to lesson")
            require(not page.locator("#support").is_visible(), "close help")
        button(".floor", "Break")
        measure("#pause[open] button", minimum)
        button("#pause", "Return to lesson")
        require(not page.locator("#pause").is_visible(), "return from break")
    measured["modes"] = len(MODE_MIN)


def learner_header(page, stats):
    """D11-R1. Match the original file, even when verifying an exported sample."""
    repository = Path(os.environ.get("AIVO_REPO_ROOT") or HTML.parents[4])
    filename = "apps/web/public/assets/aivo-logo-purple-sm.png"
    source = repository / filename
    expected = "1c1c13199ebf8c9240888e23f54384d86eda5a62"
    logo = page.locator("header#learner-header > img#logo")
    require(logo.count() == 1, "official learner header image required")
    require(logo.get_attribute("alt") == "Aivo Learning", "complete brand alt text")
    require(page.evaluate("""() => {
      const el=document.querySelector('header#learner-header');
      return el && el.children.length===1 && !el.textContent.trim()
        && !el.closest('aside,nav,[role=toolbar]') && !el.contains(document.querySelector('#options'))
        && !document.querySelector('.brand') &&
        ['::before','::after'].every(p=>getComputedStyle(el,p).content==='none');
    }"""), "typed brand or misplaced logo")
    prefix="data:image/png;base64,"
    src=logo.get_attribute('src') or ''
    require(src.startswith(prefix), "standalone PNG")
    data=base64.b64decode(src[len(prefix):],validate=True)
    digest=hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
    require(digest == expected, "image differs from pinned Aivo logo")
    if source.is_file():
        require(source.read_bytes() == data, "image differs from repository asset")
    elif os.environ.get("AIVO_REPO_ROOT") or (repository / "apps/web").is_dir():
        raise AssertionError("missing logo in repository")
    measured = stats["logo"] = dict(asset=filename, blob=digest,
                                 comparison="bytes and pin" if source.is_file() else "pin", viewports={})
    for w,h in LAYOUTS[:4]:
        page.set_viewport_size(dict(width=w,height=h))
        for activity in ('sel0','speech0','math0','p1'):
            require(page.evaluate("id=>render(id)",activity),"logo view")
            require(logo.is_visible(), "hidden logo")
            require(logo.evaluate("""img=>{
              const r=img.getBoundingClientRect(),a=getComputedStyle(img);
              return img.naturalWidth===640 && img.naturalHeight===258 &&
                Math.abs(r.height-r.width*258/640)<0.1 && r.width>=80 &&
                r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight &&
                a.opacity==='1' && a.filter==='none' && a.transform==='none' &&
                document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===img &&
                r.right<=document.querySelector('#subject').getBoundingClientRect().left;
            }"""), "logo obscured, recolored or distorted")
        measured["viewports"][f"{w}x{h}"]=4


def lesson_path(page, stats):
    # D6. The phone shows the current step by default. The whole sequence
    # is reachable on demand and visible in both tablet orientations.
    def require_six():
        require(page.locator("#beats li").all_text_contents() ==
                ["Get Ready", "Learn", "Try Together", "Practice", "Show What You Know", "Reflect"],
                "all product stages in order")
        require(page.locator("#beats li:visible").count() == 6, "all six steps visible")
        require(page.locator("#beats [aria-current=step]:visible").count() == 1,
                "current step")
        require(page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),
                "path overflows screen")

    counts = stats["lesson_path"] = {}
    for width, height in [(390, 844), (834, 1112), (1112, 834)]:
        page.set_viewport_size({"width": width, "height": height})
        key = f"{width}x{height}"
        counts[key] = 0
        for mode, minimum in MODE_MIN.items():
            require(page.evaluate("""mode => {
              scrollTo(0,0);
              cfg={grade:'10',mode};
              return render('math0');
            }""", mode), "render path")
            toggle = page.locator("#beat-toggle")
            path = page.locator("#beats")
            if width == 390:
                require(toggle.is_visible(), "phone step toggle missing")
                require(toggle.get_attribute("aria-expanded") == "false" and
                        not path.is_visible(), "phone path collapsed on entry")
                require(toggle.get_attribute("aria-controls") == "beats" and
                        toggle.inner_text().strip(), "phone step toggle label and controls")
                box = toggle.bounding_box()
                require(min(box["width"], box["height"]) >= minimum, "step toggle target")
                require(page.evaluate("""() => {
                  const r = root.querySelector('.world').getBoundingClientRect();
                  return r.top>=0 && r.top+64<=innerHeight;
                }"""), "activity visible on entry")
                toggle.click()
                require(toggle.get_attribute("aria-expanded") == "true", "show steps")
                require_six()
                toggle.press("Enter")
                require(toggle.get_attribute("aria-expanded") == "false" and
                        not path.is_visible(), "collapse steps by keyboard")
            else:
                require(not toggle.is_visible(), "tablet path uncollapsed")
                require_six()
            counts[key] += 1


def main(stats):
    stats["html_sha256"] = hashlib.sha256(HTML.read_bytes()).hexdigest()
    stats["off_page_requests"] = 0
    stats["page_errors"] = 0

    def request(req):
        if req.url != HTML.as_uri() + "?activity=math0"  and not req.url.startswith(("data:", "blob:")):
            stats["off_page_requests"] += 1

    def error(_):
        stats["page_errors"] += 1

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        stats["chromium"] = browser.version
        context = browser.new_context(offline=True, service_workers="block",
                                      viewport={"width": 390, "height": 844})
        context.on("request", request)
        for test in (learner_header, lesson_path, interactions, phone, "layouts", "states"):
            page = context.new_page()
            page.on("pageerror", error)
            page.set_default_timeout(2600)
            page.goto(HTML.as_uri() + "?activity=math0")
            page.evaluate("document.fonts.ready")
            if callable(test):
                test(page, stats)
            else:
                matrix(page, test == "layouts", stats)
            page.close()
            require(stats["off_page_requests"] == 0 and stats["page_errors"] == 0,
                    "unexpected resource request or page error")
        context.close()
        browser.close()


if __name__ == "__main__":
    stats = {}
    try:
        main(stats)
    except Exception as exc:
        stats["status"] = "failed"
        stats["failure"] = str(exc) if isinstance(exc, AssertionError) else type(exc).__name__
        stats["line"] = [t.lineno for t in traceback.extract_tb(exc.__traceback__)
                         if t.filename == __file__][-1]
        print(json.dumps(stats))
        sys.exit(1)
    print(json.dumps({**stats, "status": "passed"}, separators=(",", ":")))
