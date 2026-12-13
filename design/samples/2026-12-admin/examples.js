'use strict';
function indexPage(){
  const preview=(key,label)=>`<article class="card preview">
    <a href="${key}.html" class="thumbnail" aria-label="Open ${label}"><iframe title="${label} preview" tabindex="-1" inert aria-hidden="true" src="${key}.html"></iframe></a>
    <div class="between">${link(label,key+'.html')}<div class="flex"><a class="link" href="${key}.html?first">First use</a>
    <a class="link" href="${key}.html?lang=ar" lang="ar">العربية</a></div></div></article>`;
  const topics=[['shell','menu','Console navigation'],['queue','review','Plan reviews'],['pipeline','layers','School rollout'],
    ['settings','settings','District settings'],['parts','grid','Card variants & charts'],['states','pulse','Data states']];
  const decisions=[
    ['Partner access','Use the sponsor console for foundations and nonprofits.','sponsor','Sponsor home'],
    ['KPI treatment','Keep cards white and tint the icon tile. Compare both treatments with identical values.','parts','Compare A and B'],
    ['Chart implementation','Extend the shared SVG charts with touch, keyboard and table views.','parts#charts','Explore charts'],
    ['Platform release','Rebuild the newer home and switch it on separately. The wider switch also changes sign-in and other consoles.','platform','Platform home'],
    ['Mobile access','Keep the dashboards on the responsive web. The navigation becomes a drawer on smaller screens.','shell','Try the drawer'],
    ['Appearance','Keep the approved light theme and support system forced colours.','states','Inspect states']
  ];
  return `<main class="catalog stack">
    <div class="between">${brand}<div class="flex">${sample}<span class="sub">D14 · Phase A</span></div></div>
    <div class="between intro"><div><h1>Admin dashboards</h1><p class="muted">Open a console or see how its cards look before comparison data arrives.</p></div>
    <a class="btn primary" href="#decisions">Review six choices ${icon('down')}</a></div>
    <div class="duo">${homes.map(k=>preview(k,context[k][2])).join('')}</div>
    <h2>Navigation, tasks and components</h2>
    <nav class="topics">${topics.map(([k,g,l])=>`<a class="card between" href="${k}.html"><span class="flex"><span class="tile">${icon(g)}</span>${l}</span>${icon('arrow')}</a>`).join('')}</nav>
    <section class="card" id="decisions"><h2>Recommendations for approval</h2>
      ${decisions.map(([topic,copy,href,name])=>`<div class="decision"><h3>${topic}</h3><p>${copy}</p>${link(name,href.replace(/^(\w+)/,'$1.html'))}</div>`).join('')}
    </section><p class="sub">All records are fictional. Interactions are local to this preview. No changes are sent to Aivo.</p></main>`;
}
function shellSample(){
  return `<div class="stack">
    <section class="card stack"><div class="between"><h2>Choose a console</h2>
      <nav class="tabs">${['district','sponsor','platform'].map(k=>`<a ${k===role?'aria-current="page"':''} href="shell.html?role=${k}">${context[k][1]}</a>`).join('')}</nav></div>
      <div class="between"><p>${org} · ${position}</p>${link('Open dashboard',homeUrl)}</div>
    </section>
    <div class="modes">${['Expanded','Icon rail','Drawer'].map((label,i)=>`<section class="card stack">
      <h2>${label}</h2><div class="scene mode-${i}" aria-hidden="true"><div class="sketch">
        ${['home','pin','users','book','settings'].map((k,j)=>`<span>${icon(k)}${i===1?'':['Home','Pinned','People','Learning','Settings'][j]}</span>`).join('')}
      </div><div class="lines-demo"></div></div>
      <button class="btn" data-${['expanded','rail','drawer'][i]}>${['Expand sidebar','Try icon rail','Open drawer'][i]}${icon('arrow')}</button>
    </section>`).join('')}</div>
    <section class="card stack"><h2>Find a destination</h2><p>Press Ctrl or ⌘ and K to search. Pin up to three destinations. Below 1112 px, open the drawer with the navigation button.</p>
      <div class="flex"><button class="btn primary" data-pins>${icon('pin')}Edit pins</button>${link('Open Arabic home',role+'.html?lang=ar')}</div>
      <p class="sub">These are the destinations for this role. Pages outside the review show their route and keep you in the sample.</p></section>
    <div class="duo">${groups.map(([name,,items])=>`<section class="card"><h2>${name}</h2>${items.map(navItem).join('')}</section>`).join('')}</div></div>`;
}
function parts(){
  const examples=[
    ['trend','On track',89,'Participation',[62,71,65,82,74,86,89],'good','%'],
    ['school','Active schools',12,'Schools'],
    ['alert','At risk',8,'Participation',[9,7,11,8,6,5,8],'bad','%'],
    ['check','Lesson completion',86,'Lessons',[89,87,90,87,85,88,86],'good','%']
  ];
  const compare=(v,name)=>`<section class="stack"><h2>${v} · ${name}</h2>
    <div class="kpis pair style-${v}">${examples.map(k=>kpi(k)).join('')}</div></section>`;
  return `<div class="stack">
    <p>Both treatments use the same daily observations. A higher share of learners at risk carries a warning. Changes in rates use percentage points (pp).</p>
    <div class="duo compare">${compare('A','White cards')+compare('B','Tinted cards')}</div>
    <div class="duo" id="charts">
      <section class="card stack"><h2>Sparkline</h2><p>Focus the line and use the arrow keys. Select it to open all seven observations.</p>
        ${kpi(overview.school.cards[3])}</section>
      ${overview.district.main()}
      ${overview.district.rank()}${overview.school.mix()}
      ${overview.district.mix()}${overview.sponsor.goal()}</div>
    <section class="card stack"><h2>Status labels</h2><div class="flex">
      ${pill('Connected','good')+pill('Due soon','warn')+pill('Overdue','bad')+pill('Scheduled')}</div>
    </section>
    <div class="between"><h2>Count filters</h2>${link('Open plan reviews','queue.html')}</div>
    <div class="p-page"><div class="p-tiles">${[['All reviews',24,'all'],['Overdue',6,'overdue'],['Next 7 days',8,'week'],['In 8–30 days',10,'later']].map(([s,n,q])=>
      `<a class="card p-tile" href="queue.html?status=${q}"><span class="p-symbol">${icon('calendar')}</span><span>${s}</span><strong>${n}</strong></a>`).join('')}</div>${source('District IEP register')}</div>
    ${workCard(overview.platform.jobs)}
    <div class="duo">
      <section class="card stack"><h2>Settings tabs</h2>
        <div class="tabs" aria-label="Settings preview">${['Notifications','Branding','Privacy'].map((v,i)=>`<button aria-pressed="${!i}" data-tab="${i}">${v}</button>`).join('')}</div>
        <p id="tab-copy">Choose which district updates arrive by email.</p>${link('Explore settings','settings.html')}</section>
      <section class="card stack"><h2>Board card</h2>
        <article class="card stack"><div class="between"><h3>Birch Hill</h3>${pill('Due soon','warn')}</div>
          <p>Launching · Review on Dec 16</p>${source('School deployments')}
          <div>${link('Move on rollout board','pipeline.html')}</div></article></section></div></div>`;
}
const conditions=[
  ['Loading','Waiting for the roster.','clock'],['Empty','No enrolments in this period.','users'],
  ['Partial','One school has reported. The second report is pending.','alert'],
  ['Stale','Last verified on Dec 9.','clock'],['Failed','Unavailable','alert'],
  ['No earlier period','Only the current window is available.','calendar'],
  ['Suppressed','Fewer than five learners. Cohort results are private.','lock']
];
function stateRow([name,note,glyph],i){
  const report=i===6?'Cohort impact':'Roster';
  const at=i===3?'Dec 9 · 08:14':i===0||i===4?'requested 09:12':'as of 09:12';
  const body=`<div class="empty-box"><span class="tile">${icon(glyph)}</span><strong>${i===4?'Unavailable':name}</strong>
    ${i===0?'<div class="skeleton" aria-hidden="true"></div>':''}
    ${i===4?'<button class="btn" data-attempt>Retry</button><span class="sub" role="status"></span>':''}</div>`;
  const partial=i===2;
  const rows=[['Cedar Grove',i===3?582:600],['Northgate',i===3?709:712]];
  if(partial) rows.pop();
  const total=rows.reduce((acc,r)=>acc+r[1],0);
  const label=partial?'Reported learners':i===6?'Cohort learners':'Enrolled learners';
  const k=`<article class="card kpi"><h3><span class="tile">${icon('users')}</span>${label}</h3>
      ${[2,3,5].includes(i)?`<strong class="value">${num(total)}</strong><span class="sub">${name}</span>`:i===1?'<strong class="value">0</strong><p>No enrolments</p>':body}
      ${source(report,at)}</article>`;
  const bar=[2,3,5].includes(i)?ranked('Learners by school',report,[...rows].reverse(),'Learners','','',name).replace(stamp,at):
    `<section class="card stack"><h2>${i===6?'Cohort attendance':'Learners by school'}</h2>${body}${source(report,at)}</section>`;
  const table=`<section class="card stack"><h2>${i===6?'Cohort impact':'Enrolment register'}</h2>
    ${[2,3,5].includes(i)?dataTable(['School','Learners'],rows,name):`<table class="data"><thead><tr><th>${i===6?'Cohort':'School'}</th><th>Learners</th></tr></thead><tbody><tr><td colspan="2">${body}</td></tr></tbody></table>`}
    ${source(report,at)}</section>`;
  return `<section class="stack" data-state="${i}"><div class="flex"><h2>${name}</h2><p class="muted">${note}</p></div>
    <div class="examples-row">${k+bar+table}</div></section>`;
}
const examples={shell:shellSample,parts,states:()=>`<div class="stack conditions"><p>Examples use two schools unless a source is incomplete. Only a confirmed empty roster shows zero.</p>${conditions.map(stateRow).join('')}</div>`};
function wireExamples(){
  if(page==='parts'){
    wireWork();
    $$('[data-tab]').forEach(b=>b.onclick=()=>{
      $$('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',b===x));
      $('#tab-copy').textContent=['Choose which district updates arrive by email.','Set the display name and primary colour.','Check which records appear in district reports.'][b.dataset.tab];
    });
  }
  if(page==='shell'){
    const narrow=matchMedia('(max-width:1111px)');
    function adapt(){
      for(const btn of $$('[data-rail],[data-expanded]')){
        if(!btn.dataset.label)btn.dataset.label=btn.innerText;
        btn.textContent=narrow.matches?'Preview '+(btn.hasAttribute('data-rail')?'rail':'sidebar'):btn.dataset.label;
        btn.onclick=()=>{if(narrow.matches){
          popup(btn.innerText,sidebar(),btn.hasAttribute('data-rail')?'drawer rail':'drawer');
          if(btn.hasAttribute('data-rail')){
            const hint=document.createElement('div');
            hint.id='rail-name';hint.setAttribute('role','status');modal.append(hint);
            const explain=e=>{const node=e.target.closest('[aria-label]');if(node)hint.textContent=node.getAttribute('aria-label')};
            $('.sidenav',modal).onfocusin=explain;
            $('.sidenav',modal).onpointerover=explain;
          }
        }};
      }
    }
    narrow.onchange=adapt;adapt();
  }
  for(const btn of $$('[data-attempt]'))btn.onclick=()=>{
    btn.nextElementSibling.textContent='Still unavailable. Try again later.';
  };
}
