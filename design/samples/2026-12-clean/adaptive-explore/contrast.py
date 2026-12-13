#!/usr/bin/env python3
"""Offline learner text and icon check. Run python contrast.py beside the HTML.

The check uses computed style colors for visible text, text inputs and currentColor
button glyphs. A translucent text panel is tested against black and white backdrops
and every luminance in between. Gradients, chart text above artwork, illustration
details, decorative lines, text rasterization and focus rings need visual review.
It does not interpret SVG pictures as icons or claim a full accessibility audit.
Reviewer settings and the operating system's forced color palette are separate.
"""
import hashlib
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

HTML = Path(__file__).resolve().with_name("Aivo-Adaptive-Explore.html")

SCAN = r"""
enhanced => {
  const pairs=new Map(), manual=new Map(), errors=new Set();
  let texts=0, icons=0, scenes=0, minSize=Infinity;
  const bump=(key) => manual.set(key,(manual.get(key)||0)+1);
  const rgba = value => {
    if (!/^rgba?\(/.test(value)) return null;
    const [r,g,b,a=1]=value.match(/[\d.]+/g).map(Number);
    return [r,g,b,a];
  };
  const hex = c => '#'+c.slice(0,3).map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
  const lum = rgb => rgb.slice(0,3).reduce((n,v,i)=>{
    const s=v/255;
    return n+[.2126,.7152,.0722][i]*(s<=.04045 ? s/12.92 : ((s+.055)/1.055)**2.4);
  },0);
  function inspect(node,kind){
    if (!node.getClientRects().length || node.closest('.sr,.cause-status,style,script')) return;
    const style=getComputedStyle(node);
    if (style.visibility!=='visible') return;
    // Exclude one-pixel live regions clipped on all sides for screen readers.
    if (style.clipPath==='inset(50%)' && node.offsetWidth<=1 && node.offsetHeight<=1) return;
    const label = node.tagName+' '+(node.closest('[class]')?.getAttribute('class')||'');
    const fail = reason => errors.add([active,p.kind,label,reason].join('/'));
    if (kind==='icon') icons++;
    else {
      texts++;
      const size=parseFloat(style.fontSize);
      minSize=Math.min(minSize,size);
      if(size<18) fail('font '+size);
    }
    const fg=rgba(node.tagName==='text' ? style.fill : style.color);
    if (!fg || fg[3]!==1) return bump('translucent or non-RGB foreground');
    for(let el=node;el;el=el.parentElement){
      const css=getComputedStyle(el);
      if(css.opacity!=='1'||css.filter!=='none') return bump('opacity or filter');
      if(css.backgroundImage!=='none') return bump('background image');
      if(el.matches('.orbit-space') && el.querySelector('.orbit-sky'))
        return bump('graph on artwork');
      const bg=rgba(css.backgroundColor);
      if(!bg) return bump('non-RGB background');
      if(bg[3]===0)continue;
      const L=lum(fg);
      const low=lum(bg.map(x=>x*bg[3]));
      const high=lum(bg.map(x=>x*bg[3]+255*(1-bg[3])));
      const ratio=L>high ? (L+.05)/(high+.05) : L<low ? (low+.05)/(L+.05) : 1;
      const key=hex(fg)+'/'+hex(bg)+(bg[3]===1?'':'@'+bg[3]);
      pairs.set(key,Number(ratio.toFixed(2)));
      if(ratio<4.5)fail('contrast '+key);
      return;
    }
    bump('unresolved background');
  }
  function inspectView(container){
    if (container.getAnimations({subtree:true}).length)
      errors.add(active+'/'+p.kind+'/animation on entry');
    for (const node of container.querySelectorAll('*')){
      if(node.matches('svg') && node.closest('button') &&
        (node.matches('[stroke=currentColor],[fill=currentColor]') ||
        node.querySelector('[stroke=currentColor],[fill=currentColor]'))) inspect(node,'icon');
      if(node.matches('textarea') || [...node.childNodes].some(x=>x.nodeType===3 && x.data.trim()))
        inspect(node,'text');
    }
  }
  for (const mode of Object.keys(modes)) {
    cfg={grade:enhanced?'10':'1', mode, big:enhanced, font:enhanced, contrast:enhanced};
    for(const task of Object.keys(tasks)){
      if (!render(task)) errors.add(task+'/render');
      scenes++;
      inspectView(root);
      if (p.cause) continue;
      const control=root.querySelector('.math-scout,.reading-tile,.card-tile,.writing-part,.lab .world button:not([aria-pressed=true])');
      if (control)control.click();
      const choice=root.querySelector('.answer-buttons button');
      if (choice)choice.click();
      if (control || choice) inspectView(root);
    }
    render('math0');
    for(const id of ['menu','note','adult','talk','different','coach']){
      openTools(id);
      inspectView(support);
      shut(support);
    }
    pauseView(false);
    inspectView(pause);
    shut(pause);
  }
  if(scenes!==426 || !icons || !texts) errors.add('missing cases');
  return {scenes,texts,icons,minSize,pairs:Object.fromEntries(pairs),
          manual:Object.fromEntries(manual),errors:[...errors]};
}
"""


def main():
    stats = {"html_sha256": hashlib.sha256(HTML.read_bytes()).hexdigest(),
             "scenes": 0, "texts": 0, "icons": 0, "pairs": {}, "manual": {},
             "minSize": float("inf"), "errors": []}
    with sync_playwright() as pl:
        browser = pl.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
        page = browser.new_page(offline=True, service_workers="block")
        page.on("pageerror", lambda _: stats["errors"].append("page error"))
        page.goto(HTML.as_uri())
        page.evaluate("document.fonts.ready")
        for width, height in ((390, 844), (834, 1112), (1440, 900)):
            page.set_viewport_size({"width": width, "height": height})
            for enhanced in (False, True):
                result = page.evaluate(SCAN, enhanced)
                for name in ("scenes", "texts", "icons"):
                    stats[name] += result[name]
                stats["minSize"] = min(stats["minSize"], result["minSize"])
                stats["pairs"].update(result["pairs"])
                for name, count in result["manual"].items():
                    stats["manual"][name] = stats["manual"].get(name, 0) + count
                stats["errors"].extend(f"{width}/{enhanced}/{s}" for s in result["errors"])
        browser.close()
    stats["status"] = "failed" if stats["errors"] else "passed"
    print(json.dumps(stats, sort_keys=True, separators=(",", ":")))
    if stats["errors"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
