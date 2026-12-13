"""Offline activity-sheet coverage. Run python matrix.py after installing Playwright
and its Chromium, or set CHROMIUM_PATH. Add --write to regenerate the CSV first.
Only the five primary axes select a row. The remaining controls compose with it.
A held row names the missing requirement and displays zero answer choices.
"""
import argparse
import csv
import itertools
import json
import os
import re
from pathlib import Path
from urllib.parse import urlencode

HERE = Path(__file__).resolve().parent
SHEET = "Aivo-Activity-Sheets.html"
CSV = HERE / "activity-matrix.csv"
GRADES = {"prek2": "1", "g35": "4", "g68": "7", "g912": "11"}
FLOORS = dict(prek2=72, g35=64, g68=48, g912=44)


def matrix(c):
    if c["registers"] != FLOORS:
        raise ValueError("Register floors changed")
    axes = c["types"], GRADES, c["choiceLoad"], c["readingLoad"], c["responseModes"]
    for activity, band, load, reading, route in itertools.product(*axes):
        floor = FLOORS[band]
        grade = GRADES[band]
        cap = min(load, 4 if band == "prek2" else 6)
        state = "symbols" if reading == "symbols" else "ready"
        params = dict(type=activity, grade=grade, load=load, reading=reading, route=route)
        yield dict(
            variant=f"{activity}/{band}/c{load}/{reading}/{route}",
            activity=activity, register=band, example_grade=grade, floor_px=floor,
            choice_load=load, reading=reading, first_response=route, input_control="number_keys" if route=="typing" and reading=="none" else route, supplied=6, visible_cap=cap,
            state=state, visible_now=cap if state == "ready" else 0,
            target_px=max(floor, 64), minimum="max(floor|plan)", placement="shore",
            locale="ar|de|en|es|fr|hi|ja|ko|pt|zh",
            pacing="self|extended", stimulation="usual|calm", cvi="single",
            captions="off|on", audio="required" if reading == "none" else "opt|req",
            confirm="always" if route in ("eye_gaze", "partner_assisted") else "plan",
            hand="both|left|right", text="usual|large", voice="required:hold",
            assisted_timing={"switch": "manual|3s|5s", "eye_gaze": "select|1s|2s"}.get(route, "self"),
            independent="confirm:no-cues", review=f"{SHEET}?{urlencode(params)}")


# Reuse the live query parser without thousands of page reloads. Check each
# orthogonal constraint independently, then render a combined support profile.
CHECK = r"""rows => {
  const stats = {links:0, ready:0, symbols:0, equivalent:0, gradeCases:0, modifiers:0, baseDOM:0, combinedDOM:0};
  const groups={prek2:['PRE_K','K','1','2'],g35:['3','4','5'],g68:['6','7','8'],g912:['9','10','11','12']};
  const edits = [
    {total:2},{total:3},{total:4},
    ...[1,44,48,64,72,88,240].map(minimum=>({minimum})),
    {pacing:'extended'},{hand:'left'},{hand:'right'},{calm:true},{cvi:true},
    {captions:true},{audio:true},{confirm:false},{large:true},{vocal:true},
    {independent:true,confirm:false},{scan:3000},{scan:5000},{dwell:1000},{dwell:2000},
    ...['missing','audio','offline','loading','empty','error'].map(media=>({media})),
    ...['ar','de','es','fr','hi','ja','ko','pt','zh'].map(locale=>({locale})),
    {content:'text'},{audio:true,media:'audio'},{audio:true,locale:'ar'},
    {content:'text',audio:true,locale:'ar'}, {content:'text',independent:true,confirm:false},
  ];
  for(const delta of edits) {
    const sample={...defaults,...delta};
    writeSettings(sample);
    const o=readSettings();
    for(const [key,val] of Object.entries(sample)) {
      if(o[key]!==val)throw Error('Preview controls missing '+key+'='+val);
    }
  }
  for(const r of rows) {
    const require = (pass,what) => {
      if (!pass) throw Error(r.variant+' '+what);
    };
    const link = new URL(r.review,location.href);
    require(link.origin===location.origin && link.pathname===location.pathname,'review file');
    for (const k of [...query.keys()]) query.delete(k);
    for (const [k,v] of link.searchParams) query.set(k,v);
    const o=initial(), d=describe(o);
    require(o.total===r.supplied && o.content===r.placement && o.locale==='en' &&
      Object.keys(locales).sort().join('|')===r.locale &&
      o.grade===r.example_grade && o.type===r.activity && o.load===r.choice_load &&
      o.reading===r.reading && o.route===r.first_response,'initial values');
    require(d.variant===r.variant && d.band===r.register && d.floor===r.floor_px &&
      d.target===r.target_px && d.limit===r.visible_cap && (d.hold||'ready')===r.state,
      'mapping '+JSON.stringify(d));
    stats.links++;stats[r.state]++;
    for (const grade of groups[r.register]){
      const age=describe({...o,grade});
      require(age.variant===r.variant && age.floor===r.floor_px, 'grade '+grade);
      stats.gradeCases++;
    }
    for (const delta of edits) {
      const x={...o,...delta}, z=describe(x);
      const why=JSON.stringify(delta);
      require(z.variant===r.variant && z.target===Math.max(r.floor_px,x.minimum) &&
        z.limit===(x.cvi?1:r.visible_cap) && z.quiet===(x.cvi||x.calm) &&
        z.confirm===(x.confirm||x.independent||r.confirm==='always') &&
        z.stepBack===(x.cvi||x.independent||x.load===2||x.reading==='none'||x.reading==='symbols'),why);
      let hold=d.hold;
      if (['loading','empty','error'].includes(x.media)) hold='media';
      else if (x.vocal) hold='voice';
      else if (x.reading!=='symbols') {
        if (x.content==='text' && x.type!=='choose') hold='equivalent';
        else if (x.independent && x.content!=='text') hold='check';
        else if (x.independent && (x.audio||x.reading==='none')) hold='access';
        else if (x.media==='missing' && ['guided','draw'].includes(x.type)) hold='picture';
        else if ((x.audio||x.reading==='none') && (x.media==='audio'||x.locale!=='en')) hold='audio';
      }
      require(z.hold===hold,why+' expected hold '+hold+' received '+z.hold);
      stats.modifiers++;
    }
    for(const combined of [false,true]){
      const x=combined?{...o,cvi:true,calm:true,pacing:'extended',minimum:88,large:true,
        captions:true,audio:true,confirm:false,hand:r.choice_load<=3?'left':'right'}:o;
      writeSettings(x);
      const staged=readSettings();
      require(Object.keys(x).every(k=>x[k]===staged[k]),'preview changes values');
      apply(staged);
      const visible=combined?Math.min(1,r.visible_now):r.visible_now;
      require(main.dataset.variant===r.variant && main.dataset.hold===d.hold &&
        main.dataset.hand===x.hand && main.querySelectorAll('.tile').length===visible &&
        document.body.style.getPropertyValue('--hit')===(combined?88:r.target_px)+'px',
        'render '+(combined?'combined':'base'));
      require(!D.stepBack || !main.querySelector('.coach img'),'coach should step back');
      if(r.input_control==='number_keys'){
        require(main.querySelectorAll('.digit').length===visible&&!main.querySelector('textarea'),'audio with number keys')
      }
      const target=combined?88:r.target_px;
      for (const tile of main.querySelectorAll('.tile')){
        const box=tile.getBoundingClientRect();
        require(box.width>=target && box.height>=target,'minimum '+target+' found '+box.width+'x'+box.height);
      }
      require(Boolean(main.querySelector('.finish'))===(r.state==='ready'),'answer availability');
      require(Boolean(main.querySelector('.listen'))===(r.state==='ready'),'English listening');
      if (combined) {
        require(main.innerText.includes(N[29]) && document.body.dataset.cvi==='true' &&
          document.body.dataset.large==='true' && D.confirm===(r.confirm==='always'),'combined controls');
        stats.combinedDOM++;
      } else stats.baseDOM++;
    }
  }
  return stats;
}"""


def check(sheet, rows):
    from playwright.sync_api import sync_playwright
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(offline=True, viewport={"width": 390, "height": 844})
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(sheet.resolve().as_uri())
        page.evaluate("() => document.fonts.ready")
        totals = {}
        for i in range(0, len(rows), 128):
            counts = page.evaluate(CHECK, rows[i:i+128])
            for key, n in counts.items():
                totals[key] = totals.get(key, 0) + n
        browser.close()
    if errors:
        raise ValueError(errors[:3])
    print(json.dumps(totals))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Regenerate before checking")
    parser.add_argument("--sheet", type=Path, default=HERE / SHEET)
    args = parser.parse_args()
    raw = args.sheet.read_text(encoding="utf-8")
    data, = re.findall(r'<script id="contract" type="application/json">(.*?)</script>', raw, re.S)
    rows = list(matrix(json.loads(data)))
    if not (len(rows) == len({r['variant'] for r in rows}) == len({r['review'] for r in rows}) == 3584):
        raise ValueError("Expected 3,584 unique variants and review links")
    if args.write:
        with CSV.open("w", encoding="utf-8", newline="") as out:
            writer = csv.DictWriter(out, rows[0].keys(), lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows)
    with CSV.open(encoding="utf-8", newline="") as file:
        actual = list(csv.DictReader(file))
    expected = [{k:str(v) for k,v in r.items()} for r in rows]
    if actual != expected or any(not v.strip() for r in actual for v in r.values()):
        raise ValueError("Missing or stale matrix cells. Inspect the changes before regenerating.")
    check(args.sheet, rows)


if __name__ == "__main__":
    main()
