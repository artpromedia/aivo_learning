"""Run locally in d12. Set CHROMIUM_PATH to override Playwright Chromium."""
from pathlib import Path
import os,base64,hashlib,re
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent
out=Path(os.environ['CAPTURES']) if 'CAPTURES' in os.environ else None
if out:out.mkdir(exist_ok=True,parents=True)
brand='3b7eb36dc8e24deee1d8587ba08ca77f33d1480cb56b0b0f0a32b97f350f1ed5'
coach=root.parent/'cloud-coach'
sizes=[(390,844),(834,1112),(1112,834),(1440,900),(320,680)]
layouts=0
errors=[]
forbidden=re.compile(r'\b(Nova|Sage|Harmony|Echo|Tutor|Tutors|نوفا|المعلّمون)\b',re.I)

def snapshot(key):
    if out:page.screenshot(path=out/f'{key}-{width}.png')

def inspect(file,query=''):
    global layouts
    page.goto((root/file).as_uri()+query)
    page.evaluate('document.fonts.ready')
    assert not errors,errors
    header=page.locator('header#learner-header')
    assert header.count()==1 and header.evaluate('e=>e.childElementCount===1 && !e.textContent.trim()'),(file,'logo only')
    logo=header.locator(':scope > img')
    assert logo.is_visible() and logo.get_attribute('alt')=='Aivo Learning'
    assert hashlib.sha256(base64.b64decode(logo.get_attribute('src').split(',')[1])).hexdigest()==brand
    assert not forbidden.search(page.inner_text('body')+' '+page.title())
    assert not forbidden.search(page.evaluate("""[...document.querySelectorAll('[alt],[aria-label]')].map(e=>[e.alt,e.getAttribute('aria-label')].join(' ')).join(' ')"""))
    findings=page.evaluate("""()=>{
        const bad=[];
        if(document.documentElement.scrollWidth>innerWidth)bad.push('horizontal overflow');
        for(const el of document.querySelectorAll('button,a,summary')){
            const r=el.getBoundingClientRect();
            if(!r.width)continue;
            if(r.width<63.95||r.height<63.95||r.x<-.1||r.right>innerWidth+.1||el.scrollWidth>el.clientWidth+1||parseFloat(getComputedStyle(el).fontSize)<18)bad.push(el.innerText);
        }
        const logo=document.querySelector('header#learner-header > img'), r=logo.getBoundingClientRect();
        if(r.width<72||Math.abs(r.width/r.height-640/258)>.01||document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)!==logo)bad.push('brand');
        if([...document.querySelectorAll('*')].some(e=>getComputedStyle(e).backgroundImage.includes('gradient(')))bad.push('gradient');
        return bad
    }""")
    assert not findings,(width,file,query,findings)
    layouts+=1

with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width,height in sizes:
        page=b.new_page(viewport=dict(width=width,height=height),offline=True)
        page.set_default_timeout(3000)
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('request',lambda r:errors.append('Unexpected request') if not r.url.startswith(('data:','file:')) else None)
        for name in ('index.html','home-ar.html','lesson.html'):
            for state in ('empty','offline','error','loading'):
                inspect(name,'?state='+state)
                assert page.locator('#alternative,#home-state').is_visible()
                assert not page.locator('#start,#review').is_visible()
            inspect(name,'?calm=1')
            if name=='lesson.html':
                assert page.locator('.intro img').get_attribute('src').endswith(base64.b64encode((coach/'quiet.svg').read_bytes()).decode())
            else:
                assert not page.locator('.scene-art').is_visible()
            if name!='home-ar.html':
                for font in ('readable','round'):
                    inspect(name,'?type='+font)
                    assert page.evaluate("getComputedStyle(document.body).fontFamily").startswith('Atkinson' if font=='readable' else 'Nunito')
            inspect(name)
            if name=='lesson.html':
                snapshot('lesson')
                assert page.locator('section img').get_attribute('src').endswith(base64.b64encode((coach/'presenting.svg').read_bytes()).decode())
                assert page.locator('.buttons button').all_inner_texts()==['Read it to me','Show me again','Hint','Break','Get my adult']
                assert not page.locator('input,textarea,[contenteditable]').count()
                assert page.locator('#review').evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')
                assert page.locator('#beats li').count()==6
                assert page.locator('#beats').is_visible()==(width>760)
                if width<=760:
                    page.click('#path')
                    assert page.locator('#beats').is_visible()
                    page.click('#path')
                page.click('#review')
                assert page.locator(':focus').get_attribute('aria-label')=='Zero'
                page.keyboard.press('Enter')
                page.click('[aria-label="Point B"]')
                page.click('#review')
                assert 'Point B' in page.inner_text('#detail')
                page.keyboard.press('Escape')
                page.click('[aria-label="Point A"]')
                page.click('#review')
                page.click('#keep')
                assert page.inner_text('#words').startswith('Choice kept')
                page.click('#read')
                assert page.evaluate("""()=>new Promise(resolve=>{const a=document.querySelector("audio");if(a.currentTime>0)resolve(true);a.ontimeupdate=()=>resolve(a.currentTime>0);setTimeout(()=>resolve(false),2500)})""")
                page.click('#model')
                assert 'half' in page.inner_text('#words')
                page.click('#hint')
                assert 'Count' in page.inner_text('#words')
                for aid in ('rest','calmbtn','adult','board'):
                    page.click('#'+aid)
                    assert page.locator('dialog').is_visible()
                    if aid=='board':
                        page.click('.choices button:nth-child(2)')
                        assert page.inner_text('#title')=='Please wait.'
                    page.click('#close')
                assert page.locator('[aria-pressed=true]').get_attribute('aria-label')=='Point A'
                page.click('.lesson-bar > a[href^="index.html"]')
                assert page.url.endswith('index.html')
                continue
            ar=name=='home-ar.html'
            snapshot('arabic' if ar else 'home')
            assert page.locator('.home-top > nav > *').all_inner_texts()==(['اليوم','المواد','مساعدة الواجبات','أعمالي'] if ar else ['Today','Subjects','Homework help','My work'])
            assert page.locator('header#learner-header > img').evaluate('(e)=>e.getBoundingClientRect().left>innerWidth/2')==ar
            assert page.locator('#start').evaluate("e=>getComputedStyle(e).backgroundColor==='rgb(99, 49, 200)'")
            assert page.locator('.lead').evaluate("e=>getComputedStyle(e).backgroundColor==='rgb(255, 255, 255)'")
            assert page.evaluate("getComputedStyle(document.body).backgroundColor==='rgb(249, 248, 254)'")
            assert not page.locator('.lead img').count()
            assert page.locator('.meta').inner_text()==('الرياضيات · الكسور' if ar else 'Math · Fractions')
            for control in page.locator('.home-top > nav > *,.preferences button,#start,[data-help]').all():
                page.keyboard.press('Tab')
                assert control.evaluate('e=>document.activeElement===e')
            for sel in ['[data-help=talk]','[data-help=adult]','[data-help=calm]','[data-panel=display]','[data-panel=work]']:
                page.click(sel)
                if sel=='[data-help=talk]':
                    page.locator('[data-say]').first.click()
                    assert page.inner_text('#aid-out')==('ساعدني' if ar else 'Help me')
                assert page.locator('dialog[open]').count()==1
                assert not forbidden.search(page.inner_text('dialog[open]'))
                page.keyboard.press('Escape')
                assert page.locator(sel).evaluate('e=>e===document.activeElement')
            page.click('#start')
            assert page.url.endswith('lesson.html')
        page.click('a[href="subjects.html"]')
        assert page.locator('[data-subject]').count()==10
        snapshot('subjects')
        page.click('[data-subject=math]')
        page.click('[data-topic=fractions-decimals]')
        page.click('a[href="lesson.html"]')
        page.click('.lesson-bar > a[href^="index.html"]')
        page.click('a[href="homework.html"]')
        snapshot('homework')
        page.click('#hw-review')
        page.click('#hw-start')
        assert page.inner_text('#hw-coach')=='Cloud Coach'
        assert not forbidden.search(page.inner_text('#hw-guide'))
        snapshot('coaching')
        if width<=800:page.click('.menu-toggle')
        page.click('a[href="index.html"]')
        assert page.url.endswith('index.html')
        page.emulate_media(forced_colors='active')
        assert page.locator('.lead').evaluate("e=>getComputedStyle(e).borderStyle==='solid'")
        page.close()
        assert not errors,errors
        print(width,'passed',flush=True)
    b.close()
print(layouts,'layout checks. Zero page errors or external requests.')
