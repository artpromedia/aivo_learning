"""Exercise the local D12 HTML. Optionally export screenshots and single-page printouts."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import homework_check
import subjects_check

HERE = Path(__file__).resolve().parent
WIDTHS = {390: 844, 834: 1112, 1112: 834, 1440: 900}
PAGES = ("subjects", "homework", "handwriting")
DIGEST = "3b7eb36dc8e24deee1d8587ba08ca77f33d1480cb56b0b0f0a32b97f350f1ed5"
parser = argparse.ArgumentParser()
parser.add_argument("--export", type=Path)
dest = parser.parse_args().export
if dest:
    dest.mkdir(parents=True, exist_ok=True)

def catalogue():
    source = Path(os.getenv("AIVO_REPO_ROOT", HERE.parents[3])) / "packages/skill-graphs/data/catalogue.generated.json"
    rows = {r["id"]: r for r in json.loads(source.read_text())["skills"]}
    contents = (HERE/"subjects.html").read_text().split("const topics = ", 1)[1]
    data, _ = json.JSONDecoder().raw_decode(contents)
    seen = set()
    for subject, topics in data.items():
        for topic, skills in topics.items():
            for key, label, summary in skills:
                row = rows[key]
                assert (row["subject"],row["subDomain"],row["label"],row["summary"]) == (subject,topic,label,summary), key
                assert "draft" not in str(row["source"]).lower() and not row.get("subDomainNeedsReview")
                seen.add(key)
    assert len(data) == 16 and len(seen) == 326
    assert {"aivo.writing.k.copy-letters-top-down","ccss.math.k.cc.a.3","ccss.math.k.cc.b.5"} <= rows.keys()

def contrast(a,b):
    def luminance(colour):
        c = [int(colour[i:i+2],16)/255 for i in (1,3,5)]
        return sum(weight * (v / 12.92 if v <= .04045 else ((v+.055)/1.055)**2.4)
                   for weight,v in zip((.2126,.7152,.0722),c))
    lo,hi = sorted((luminance(a),luminance(b)))
    return (hi+.05)/(lo+.05)

def check_surface(page):
    """Compare the rendered surfaces with the approved tablet Home."""
    issues=page.evaluate("""() => {
       const errors=[];
       const white='rgb(255, 255, 255)', ink='rgb(40, 35, 63)', canvas='rgb(249, 248, 254)',
             soft='rgb(241, 240, 246)', violet='rgb(99, 49, 200)';
       const visible = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
       const items = selector => [...document.querySelectorAll(selector)].filter(visible);
       const paint=(selector,fill,text,shadow)=>{
         for (const el of items(selector)) {
           const s=getComputedStyle(el);
           if (s.backgroundImage!=='none' || s.backgroundColor!==fill || (text && s.color!==text) ||
               (shadow && s.boxShadow!==shadow)) errors.push([selector,s.backgroundImage,s.backgroundColor,s.color,s.boxShadow]);
         }
       };
       const quiet=document.documentElement.hasAttribute('data-quiet');
       // Let the current browser serialize the alpha values from the reference CSS.
       const probe=document.createElement('span');
       document.body.append(probe);
       function shadow(value) {
         probe.style.boxShadow=value;
         return quiet?'none':getComputedStyle(probe).boxShadow;
       }
       const card=shadow('0 12px 38px #28233F0A, 0 2px 5px #28233F06');
       const action=shadow('0 4px 10px #28233F1C');
       probe.remove();
       paint('html',canvas,ink);
       paint('.pen-tools button[aria-pressed=true],.hw-tabs [aria-pressed=true]',soft,ink);
       if (innerWidth >=834 && getComputedStyle(document.querySelector('.shellbar')).borderRadius!=='32px')
         errors.push('tablet header corners');
       paint('.shellbar, .panel, .sub-grid button',white,null,card);
       paint('.shellbar [aria-current],.sub-glyph',soft,ink,'none');
       paint('#sample .primary:not(.adult .primary)',violet,white,action);
       if (innerWidth >= 834 && (items('#destinations > *').length!==4 || items('#destinations [aria-current=page]').length!==1))
         errors.push('tablet and desktop must show four destinations with one current page');
       for (const el of items('html,body,.shellbar,main,main *:not(svg *)')){
          if (getComputedStyle(el).backgroundImage.includes('gradient(')) errors.push(['gradient',el.id||el.className]);
       }
       return errors;
    }""")
    assert not issues, (page.url,issues[:3])

def audit(page):
    check_surface(page)
    result = page.evaluate("""() => {
      const bad = [], colours = new Set();
      let count=0;
      const visible = e => e.getClientRects().length && getComputedStyle(e).visibility!=='hidden';
      const rgb = c => '#'+c.match(/\\d+/g).slice(0,3).map(n=>Number(n).toString(16).padStart(2,'0')).join('');
      const bg = el => {
        while(el) {
          const c=getComputedStyle(el).backgroundColor;
          if(c.startsWith('rgb('))return rgb(c);
          el=el.parentElement;
        }
        return '#ffffff'
      };
      if(document.documentElement.scrollWidth>innerWidth)bad.push('horizontal scroll');
      for(const e of document.querySelectorAll('button,summary,select,input,textarea,a[href]')){
        if(!visible(e))continue;
        const box=e.type==='checkbox'?e.closest('label'):e;
        const r=box.getBoundingClientRect();
        const min=e.closest('.mapping,.reviewbar,.adult')?44:parseFloat(getComputedStyle(e).getPropertyValue('--target'));
        if(Math.min(r.width,r.height)<min-.1 || r.x<-.5 || r.right>innerWidth+.5 ||
           e.scrollWidth > e.clientWidth+1)bad.push([e.outerHTML.slice(0,90),r.width,r.height,min]);
        count++;
      }
      for(const e of document.querySelectorAll('body *:not(script,style,option,svg *)')){
        if(!visible(e))continue;
        const s=getComputedStyle(e);
        if(![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&!e.matches('textarea,select'))continue;
        const min=e.closest('.adult,.reviewbar,.mapping')?16:18;
        if(parseFloat(s.fontSize)<min)bad.push(['size',e.tagName,e.innerText.slice(0,35),s.fontSize]);
        colours.add(rgb(s.color)+' '+bg(e));
        if(s.animationName!=='none')bad.push('motion');
      }
      const logo=document.querySelector('#learner-header img'),r=logo.getBoundingClientRect();
      if(!logo.complete||logo.alt!=='Aivo Learning'||r.width<72||r.top<0||r.bottom>innerHeight||
        Math.abs(r.width/r.height-640/258)>.01||document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==logo)bad.push('logo');
      return {bad,count,colours:[...colours]};
    }""")
    assert not result['bad'], (page.url,result['bad'])
    for pair in result['colours']:
        ratio=contrast(*pair.split())
        assert ratio>=4.5,(pair,ratio)
        pairs[pair]=round(ratio,2)
    stats["layouts"]+=1
    stats["targets"]+=result["count"]

def shot(page, name):
    page.evaluate("window.scrollTo(0,0)")
    page.mouse.move(0,0)
    page.evaluate("document.fonts.ready")
    audit(page)
    if dest:
        page.screenshot(path=dest/f"{name}-{page.viewport_size['width']}.png", full_page=True)

def writing(page):
    pick=page.locator
    click=page.click
    # Start too low. Require a single neutral fix and allow a fresh attempt.
    pick("#pen-pad").scroll_into_view_if_needed()
    def stroke(a,b):
        box=pick("#pen-pad").bounding_box()
        def move(pt):page.mouse.move(box['x']+box['width']*pt[0]/400,box['y']+box['height']*pt[1]/272,steps=5)
        move(a)
        page.mouse.down()
        move(b)
        page.mouse.up()
    stroke((140,136),(140,220))
    assert pick('#pen-cue').inner_text()=='Start at the top.'
    assert 'Undo' in pick('#pen-extra').inner_text()
    click('#pen-undo')
    for a,b in [((140,52),(140,220)),((260,52),(260,220)),((140,136),(260,136))]:
        stroke(a,b)
    assert pick('#pen-cue').inner_text()=='Your strokes follow the model.'
    click('#pen-clear')
    click('#pen-undo')
    assert 'follow the model' in pick('#pen-cue').inner_text()
    click('#pen-clear')
    click('#pen-step')
    assert pick('#pen-step').inner_text()=='Show second stroke'
    click('#pen-reset')
    click('#pen-demo')
    for n in range(3):
        pick(f'[data-line="{n}"]').press('Enter')
    assert 'followed' in pick('#pen-cue').inner_text()
    click('#pen-pressure')
    assert 'cannot measure' in pick('#pen-extra').inner_text()
    shot(page,'pressure')
    click('[data-pen=grip]')
    click('#pen-mirror')
    assert 'right' in pick('#pen-mirror').inner_text()
    click('[data-result=grip] button:nth-child(2)')
    assert 'With a prompt' in pick('[data-result=grip] output').inner_text()
    shot(page,'grip')
    click('[data-pen=pages]')
    for i,kind in enumerate(['letters','numbers']):
        click(f'[data-paper={kind}]')
        assert not pick('[data-result=paper] output').inner_text()
        click(f'[data-result=paper] button:nth-child({1+2*i})')
        assert pick('[data-result=paper] output').inner_text()
        shot(page,kind)
        data=page.pdf(prefer_css_page_size=True,print_background=True)
        import fitz
        with fitz.open(stream=data,filetype="pdf") as doc:
            assert len(doc)==1 and len(doc[0].get_images())>=1
            text=doc[0].get_text()
            assert ('Count and write' if i else 'Start at the top') in text
            assert 'Adult check' not in text and 'Review' not in text
            assert len(doc[0].get_drawings())>=15
        if dest and page.viewport_size['width']==1440:
            (dest/f"{kind}.pdf").write_bytes(data)
        stats['printouts']+=1
    click('[data-paper=letters]')
    assert 'Did it alone' in pick('[data-result=paper] output').inner_text()

def run(page,key):
    page.goto((HERE/(key+".html")).as_uri())
    page.evaluate("document.fonts.ready")
    logo=page.locator('#learner-header img')
    assert hashlib.sha256(base64.b64decode(logo.get_attribute("src").split(",")[1])).hexdigest()==DIGEST
    assert page.locator('nav > *').count()==4
    shot(page,key)
    if page.locator('.menu-toggle').is_visible():
        page.click('.menu-toggle')
        shot(page,'menu-'+key)
        page.click('.menu-toggle')
    if page.viewport_size["width"] >= 834:
        for i in range(1,5):
            page.keyboard.press("Tab")
            assert page.locator(f"#destinations > :nth-child({i}):focus-visible").count() == 1
        page.keyboard.press("Tab")
        assert page.locator(".pause:focus-visible").count() == 1
        audit(page)
    page.click('.pause')
    assert page.locator('dialog[open]').count()==1
    page.keyboard.press("Escape")
    assert page.locator('.pause:focus').count()==1
    page.click('.reviewbar summary')
    for value in ('empty','loading','error','offline'):
        page.select_option('#pagestate',value)
        assert page.locator('#shellstate').is_visible() and not page.locator('#sample').is_visible()
        audit(page)
        page.click('#shellstate button')
        assert page.locator('#sample').is_visible()
    page.select_option('#targetsize','96')
    page.click('#calmer')
    shot(page,'large-'+key)
    page.click('#calmer')
    page.select_option('#targetsize','72' if key=='handwriting' else '64')
    page.click('.reviewbar summary')
    page.emulate_media(forced_colors='active',reduced_motion='reduce')
    assert page.locator('.shellbar').evaluate("e=>getComputedStyle(e).borderTopStyle==='solid'")
    page.emulate_media(forced_colors='none',reduced_motion='no-preference')
    if key=='subjects':
        subjects_check.check(page)
        page.click('[data-subject=math]')
        shot(page,'topics')
        page.click('[data-topic=fractions-decimals]')
        page.locator('.sub-choice summary').first.click()
        shot(page,'skills')
        page.click('#sub-adult summary')
        shot(page,'adult')
    elif key=='homework':
        homework_check.check(page)
        page.reload()
        for selector in ['#hw-review','#hw-start','#hw-hint']:
            page.click(selector)
        shot(page,'guidance')
    else:writing(page)

catalogue()
pairs={}
stats=dict(layouts=0,targets=0,printouts=0)
with sync_playwright() as playwright:
    browser=playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    failures=[]
    for width,height in WIDTHS.items():
        for key in PAGES:
            page=browser.new_page(viewport=dict(width=width,height=height),offline=True,reduced_motion="reduce")
            page.set_default_timeout(4000)
            page.on('pageerror',lambda e:failures.append(str(e)))
            page.on('request',lambda r: failures.append(r.url[:85]) if not r.url.startswith(('file:','data:')) else None)
            run(page,key)
            page.close()
            assert not failures,failures
            print(width,key,"passed",flush=True)
    browser.close()
print(json.dumps(dict(stats,contrast=pairs,errors=len(failures)),indent=2))
