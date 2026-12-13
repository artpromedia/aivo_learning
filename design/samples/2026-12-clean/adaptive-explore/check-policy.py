"""Exercise the reviewer preference, check protections and phone support geometry offline."""
import hashlib
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

source = Path(__file__).with_name("Aivo-Adaptive-Explore.html").resolve()
stats = dict(html_sha256=hashlib.sha256(source.read_bytes()).hexdigest(),
             structured_cases=0, independent_cases=0, held_cases=0,
             visible_phone_supports=0)
errors = []


def require(ok, reason):
    if not ok:
        raise AssertionError(reason)


def inspect(page):
    ev = page.evaluate
    element = page.locator
    ev("document.fonts.ready")
    require(element("#routine").count() == 1, "structured practice control missing")
    require(ev("view.phase==='explore'"), "start in exploration")
    element("#options").click()
    element("#example").select_option("9")
    element("#apply").click()
    require(ev("view.phase==='structured' && active==='p5'"), "practice plan")
    cue = element(".coach p")
    first = cue.inner_text()
    element(".order-tile").nth(1).click()
    require(cue.inner_text() != first, "cue follows the reversible selection")
    element(".hint").click()
    element(".hint").click()
    require(cue.inner_text() != first, "cue after hint")
    element("#subject").select_option("math")
    require(ev("view.phase==='structured'"), "practice preference lost")
    element("#subject").select_option("reading")
    require(ev("view.state.first===1"), "draft lost")
    element(".order-tile").nth(0).click()
    require(cue.inner_text() == first, "cue after swap")
    element("#options").click()
    element("#routine").select_option("explore")
    element("#apply").click()
    require(ev("view.phase==='explore' && view.state.order[0]==='item:1'"),
            "practice edit was lost on change of preference")

    for width, height in [(390, 844), (834, 1112), (1112, 834), (1440, 900)]:
        page.set_viewport_size(dict(width=width, height=height))
        for mode in ev("Object.keys(modes)"):
            for task in ev("Object.keys(tasks)"):
                phase = ev("""([id,mode])=>{
                  cfg={grade:'10',mode,routine:'structured'};
                  drafts.clear();render(id);return view.phase;
                }""", [task,mode])
                if mode == "pre_symbolic":
                    require(phase == "hold" and element(".cause-tap").count() == 1
                            and element(".use-answer,.hint,.answer-buttons").count() == 0,
                            "held work must stay separate")
                    stats["held_cases"] += 1
                elif task in ("p1","p3"):
                    require(phase == "check", "check was treated as practice")
                    require(ev("""()=>{
                      const confirm=$('.use-answer');
                      if(!confirm.disabled || $('.hint') || $('#beats [aria-current]').textContent!=='Show What You Know')return false;
                      const b=confirm.getBoundingClientRect();
                      if(Math.min(b.width,b.height)<p.target)return false;
                      $('.card-tile').click();
                      if(!confirm.disabled || view.state.confirmed!=null)return false;
                      $('.answer-buttons button').click();
                      if(confirm.disabled || view.state.confirmed!=null)return false;
                      confirm.click();
                      if(view.state.confirmed!==0||!$('.answer-buttons button').disabled)return false;
                      confirm.click();
                      if(view.state.confirmed!=null||$('.answer-buttons button').disabled)return false;
                      for(const name of ['menu','coach']){
                        openTools(name);
                        if(/Hint|Ask my coach/i.test(support.innerText))return false;
                        if(!['Hear again','My words','Get my adult'].every(k=>support.innerText.includes(k)))return false;
                        shut(support);
                      }
                      return $('.floor').innerText.includes('Break')&&
                        !/score|correct|incorrect|misconception|mastery/i.test(root.innerText);
                    }"""), "check coaching, reversible marking or confirmation")
                    stats["independent_cases"] += 1
                else:
                    require(phase == "structured" and element(".coach h2").inner_text() == "Try this"
                            and cue.inner_text() and not element(".use-answer").count(),
                            "structured practice cue")
                    require(element("#beats [aria-current]").text_content()=="Practice", "practice stage")
                    stats["structured_cases"] += 1
                require(ev("document.documentElement.scrollWidth<=innerWidth+1"),
                        "out of bounds")
    page.set_viewport_size(dict(width=390,height=844))
    for task, grade, mode, routine in [("math0",4,"standard","explore"),
                                        ("p5",4,"low_verbal","structured"),
                                        ("p1",7,"standard","explore")]:
        stats["visible_phone_supports"] += ev("""([task,g,mode,routine])=>{
          cfg={grade:String(g),mode,routine};drafts.clear();render(task);scrollTo(0,0);
          return [...document.querySelectorAll('.floor button')].filter(x=>{
            const r=x.getBoundingClientRect();
            return r.top>=0 && r.bottom<=innerHeight && Math.min(r.height,r.width)>=p.target;
          }).length;
        }""", [task,grade,mode,routine])
    require(stats["visible_phone_supports"]==9, "three key phone support rows must fit")
    require(ev("""()=>{
      const old=samples[1];samples[1]=structuredClone(old);
      const refused=!render('p1') && support.open && view.phase==='check';
      samples[1]=old;return refused;
    }"""), "unbound mark input must not default to practice")
    require((stats["structured_cases"],stats["independent_cases"],stats["held_cases"]) ==
            (1380,40,284), "phase coverage")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
    page = browser.new_page(offline=True, service_workers="block", viewport=dict(width=390,height=844))
    page.on("pageerror", lambda _: errors.append("page error"))
    page.on("request", lambda r: None if r.url == source.as_uri() or r.url.startswith(("data:","blob:"))
            else errors.append("network request"))
    page.goto(source.as_uri())
    inspect(page)
    browser.close()
    require(not errors, "page or network error")
stats["status"]="passed"
print(json.dumps(stats, sort_keys=True))
