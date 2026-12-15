/* The approved pages already load both source stylesheets. This index is read-only. */
function exactStyles() {
  return `<details class="exact-values">
  <summary>Look up exact CSS values</summary>
  <style>
    .exact-values{container:exact / inline-size;color:var(--ink,#28233f);background:#fff;border:1.5px solid var(--line,#e4e0ec);border-radius:18px;min-width:0;max-width:100%;overflow-wrap:anywhere}
    .exact-values *{box-sizing:border-box}
    .exact-values>summary{width:100%;min-height:64px;min-width:64px;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;cursor:pointer;color:var(--accent,#6331c8);font:inherit;font-weight:850;text-align:left;list-style:none;border-radius:16px}
    .exact-values>summary::-webkit-details-marker{display:none}
    .exact-values>summary:after{content:"";width:10px;height:10px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);margin:0 6px 4px;flex:none}
    .exact-values[open]>summary:after{transform:rotate(225deg);margin-block:4px 0}
    .exact-values .ex-body{padding:0 18px 18px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
    .exact-values .ex-note,.exact-values .ex-status{font:inherit;line-height:1.45;font-size:.97rem;color:var(--muted,#5d5671);margin:0}
    .exact-values .ex-filters{display:grid;grid-template-columns:minmax(0,1fr) minmax(180px,.5fr) auto;gap:12px;align-items:end}
    .exact-values .ex-filters label{display:grid;gap:6px;min-width:0;font-size:1rem;font-weight:800}
    .exact-values .ex-filters :is(input,select,button){font:inherit;font-size:1rem;line-height:1.35;min-width:64px;min-height:64px;width:100%;padding:10px 12px;border:1.5px solid #8b839b;border-radius:16px;color:var(--ink,#28233f);background:#fff}
    .exact-values .ex-filters input{font-weight:650}
    .exact-values .ex-filters button{font-weight:800;color:var(--accent,#6331c8);border-color:var(--accent,#6331c8);cursor:pointer;padding-inline:18px}
    .exact-values .ex-filters button:hover,.exact-values summary:hover{background:var(--tint,#f5f3ff)}
    .exact-values .ex-list{display:block;min-width:0;min-height:64px;max-height:min(415px,52dvh);overflow:auto;overscroll-behavior:contain;scroll-padding-block:12px;background:#fff;border:1.5px solid var(--line,#e4e0ec);border-radius:16px;padding-inline:14px}
    .exact-values .ex-entry{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,6fr);gap:16px;align-items:start;padding:14px 0;line-height:1.45}
    .exact-values .ex-entry+.ex-entry{border-top:1px solid var(--line,#e4e0ec)}
    .exact-values .ex-entry :is(dt,dd){margin:0;min-width:0;display:grid;gap:6px}
    .exact-values .ex-entry code{display:block;white-space:pre-wrap;overflow-wrap:anywhere;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:.91rem;line-height:1.5;letter-spacing:0;background:none;border:0;padding:0;color:inherit}
    .exact-values .ex-entry dt code{font-weight:750;color:var(--accent,#6331c8)}
    .exact-values .ex-origin{display:block;font-size:.91rem;color:var(--muted,#5d5671);font-weight:700}
    .exact-values .ex-list dl{margin:0;padding:0}
    .exact-values .ex-list .ex-empty{padding:18px 0;margin:0;font-size:1rem}
    .exact-values :is(input,select,summary,button,.ex-list):focus-visible{outline:4px solid #1649ad!important;outline-offset:3px;box-shadow:0 0 0 3px white!important}
    @container exact (max-width:630px){
      .exact-values .ex-filters{grid-template-columns:minmax(0,1fr) auto}
      .exact-values .ex-filters label:first-child{grid-column:1/-1}
      .exact-values .ex-entry{grid-template-columns:minmax(0,1fr);gap:10px}
      .exact-values .ex-body{padding-inline:13px}
      .exact-values .ex-list{padding-inline:12px}
    }
    @container exact (max-width:365px){
      .exact-values .ex-filters{grid-template-columns:minmax(0,1fr)}
    }
  </style>
  <div class="ex-body">
    <p class="ex-note">Search the approved Studio and activity styles by selector, value or breakpoint. Try “.primary”, “#6331c8” or “660px”. The browser may display hex colors as RGB and expand shorthand. Rules appear in source order, including conditional overrides.</p>
    <div class="ex-filters">
      <label>Search styles<input class="ex-query" type="text" autocomplete="off" spellcheck="false" inputmode="search"></label>
      <label>Property group<select class="ex-group">
        <option value="all">All properties</option><option value="colour">Color</option><option value="type">Typography</option><option value="space">Spacing and size</option><option value="radius">Radius</option><option value="depth">Elevation</option><option value="motion">Motion</option><option value="focus">Focus</option>
      </select></label>
      <button type="button" class="ex-reset">Clear</button>
    </div>
    <p role="status" aria-live="polite" aria-atomic="true" class="ex-status"></p>
    <div tabindex="0" role="region" aria-label="Matching CSS declarations" class="ex-list"></div>
  </div>
  </details>`;
}

function bindExactStyles() {
  const html = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const groups = {
    colour:/color|background|border|shadow|outline|fill|stroke|tint|accent|--(?:ink|page|line|muted|brand|ac-(?:deep|lower))|saturate|opacity|#[0-9a-f]{3,8}|rgba?\(/i,
    type:/^(?:font|letter-spacing|line-height|word-|text-|white-space|overflow-wrap|--head|src:)/,
    space:/^(?:margin|padding|gap|row-gap|column-gap|(?:min-|max-)?(?:width|height)|inset|inline-size|block-size|grid-|flex|top:|right:|bottom:|left:|scroll-|box-sizing)/,
    radius:/^border-.*radius|^--round/,
    depth:/shadow|^z-index|^opacity|^isolation/,
    motion:/^(?:animation|transition|transform|scroll-behavior)/,
    focus:/^outline|^box-shadow|^scroll-(?:margin|padding)/
  };
  // CSSOM standardizes many hex values to rgb(). Retain both forms in the search index.
  function searchable(text) {
    const aliases=[];
    for(const m of text.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([.\d]+))?\s*\)/gi)){
      const channels=m.slice(1,4).map(Number);
      if(m[4]!==undefined)channels.push(Math.round(Number(m[4])*255));
      const codes=channels.map(v=>v.toString(16).padStart(2,'0'));
      aliases.push('#'+codes.join(''));
      if(codes.every(pair=>pair[0]===pair[1]))aliases.push('#'+codes.map(pair=>pair[0]).join(''));
    }
    return (text+' '+aliases.join(' ')).toLowerCase();
  }
  function readSheets(){
    const records=[],found=new Set(),expected=['studio.css','activities.css'];
    function collect(rules,source,conditions) {
      for(const rule of Array.from(rules)) {
        const header=rule.cssText.split('{',1)[0].trim();
        if(rule.cssRules && !rule.selectorText){
          collect(rule.cssRules,source,conditions.concat(header));continue;
        }
        if(!rule.style)continue;
        const selector=rule.selectorText||header;
        const origin=[source,...conditions].join(' · ');
        const declarations=Array.from(rule.style, prop=>{
          const value=rule.style.getPropertyValue(prop).trim();
          const css=prop+': '+value+(rule.style.getPropertyPriority(prop)?' !important':'')+';';
          return {css,search:searchable(css)};
        });
        if(declarations.length)records.push({selector,origin,shared:searchable(selector+' '+origin),declarations});
      }
    }
    for(const sheet of Array.from(document.styleSheets)){
      const file=(sheet.href||'').split(/[?#]/)[0].split('/').pop();
      if(!expected.includes(file)||sheet.disabled)continue;
      try{collect(sheet.cssRules,file,[]);found.add(file)}catch{/* A protected sheet cannot be inspected. */}
    }
    return {records,missing:expected.filter(file=>!found.has(file))};
  }
  for(const box of document.querySelectorAll('details.exact-values')){
    if(box.dataset.exactBound)continue;
    box.dataset.exactBound='true';
    const query=box.querySelector('.ex-query'),group=box.querySelector('.ex-group'),reset=box.querySelector('.ex-reset');
    const list=box.querySelector('.ex-list'),status=box.querySelector('.ex-status');
    let index;
    function draw(){
      if(!box.open)return;
      if(!index||index.missing.length)index=readSheets();
      const terms=query.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const category=group.value,output=[];
      let total=0;
      for(const row of index.records){
        const required=terms.filter(term=>!row.shared.includes(term));
        const matches=row.declarations.filter(d=>{
          if(category!=='all'&&!groups[category].test(d.css)&&!(category==='focus'&&row.selector.includes(':focus'))&&!(category==='motion'&&row.origin.includes('reduced-motion')))return false;
          return required.every(term=>d.search.includes(term));
        });
        if(!matches.length)continue;
        total+=matches.length;
        output.push('<div class="ex-entry"><dt><span class="ex-origin">'+html(row.origin)+'</span><code>'+html(row.selector)+'</code></dt><dd>'+matches.map(d=>'<code>'+html(d.css)+'</code>').join('')+'</dd></div>');
      }
      status.textContent=total.toLocaleString('en-US')+' '+(total===1?'declaration':'declarations')+' in '+output.length+' '+(output.length===1?'rule':'rules')+'.'+(index.missing.length?' Unavailable stylesheets include '+index.missing.join(' and ')+'.':'');
      list.innerHTML=output.length?'<dl>'+output.join('')+'</dl>':'<p class="ex-empty">'+(index.records.length?'No matches. Try a shorter search or clear the filters.':'The approved stylesheets could not be read.')+'</p>';
      list.scrollTop=0;
    }
    box.addEventListener('toggle',draw);
    query.addEventListener('input',draw);
    group.addEventListener('change',draw);
    reset.addEventListener('click',()=>{query.value='';group.value='all';draw();query.focus()});
    draw();
  }
}
