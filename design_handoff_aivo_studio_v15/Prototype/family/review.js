(()=>{
const $=s=>document.querySelector(s),frame=$('#frame'),bar=$('#bar'),map=$('#catalog'),settings=$('#settings'),query=new URLSearchParams(location.search),valid=k=>Object.hasOwn(FAMILY_LOOKUP,k);
let page=valid(location.hash.slice(1))?location.hash.slice(1):'home',who=query.get('learner')==='Jordan'?'Jordan':'Alex',family=query.get('mode')==='family',width=['320','390','820','1024'].includes(query.get('width'))?query.get('width'):'full',dir=query.get('dir')==='rtl'?'rtl':'ltr',status='normal',locked=false;
const navs=[['home','Parent preview','Parent'],['j1','J1 · New learner','J1'],['j2','J2 · Change','J2'],['j4','J4 · Help','J4']];
$('#paths').innerHTML=navs.map(([id,t,short])=>'<button class="quiet" data-jump="'+id+'" aria-label="'+t+'"><span>'+t+'</span><span>'+short+'</span></button>').join('');
$('#index').innerHTML=FAMILY_ROUTES.map(([group,...links])=>'<section><h3>'+group+'</h3>'+links.map(([id,label,icon])=>'<button data-jump="'+id+'">'+ico(icon,18)+label+'</button>').join('')+'</section>').join('');
$('#map').insertAdjacentHTML('afterbegin',ico('layout-grid',17));$('#options').insertAdjacentHTML('afterbegin',ico('sliders-horizontal',17));document.querySelectorAll('[data-close]').forEach(el=>{el.innerHTML=ico('x');el.onclick=()=>el.closest('dialog').close()});
function update(){
 for(const el of document.querySelectorAll('[data-jump]')){const wanted=el.parentElement.id==='paths'&&!page.startsWith('j')?'home':page;if(el.dataset.jump===wanted)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')}
 if(locked)return;
 const u=new URL(location.href);u.search='';if(who==='Jordan')u.searchParams.set('learner',who);if(family)u.searchParams.set('mode','family');if(width!=='full')u.searchParams.set('width',width);if(dir==='rtl')u.searchParams.set('dir','rtl');u.hash=page==='home'?'':page;
 history.replaceState(null,'',u);document.title=FAMILY_LOOKUP[page].title+' · Aivo parent review';
 $('#options').title=[family?'Family only':'School linked',width==='full'?'Full width':width+' px'].join(' · ');$('#options').classList.toggle('chosen',family||dir!=='ltr'||width!=='full'||status!=='normal')
}
function resize(){frame.style.maxWidth=width==='full'?'100%':width+'px';document.documentElement.style.setProperty('--review-height',bar.offsetHeight+'px')}
const send=()=>frame.contentWindow.postMessage({kind:'family-config',page,who,family,dir,status},location.origin);
function go(key){if(!valid(key)||locked)return;page=key;status='normal';if(key==='transition')who='Jordan';if(key==='j1')who='Alex';update();send()}
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==frame.contentWindow)return;const m=e.data||{};
 if(m.kind==='family-ready')send();
 if(m.kind==='family-nav'&&valid(m.page)){who=m.who==='Jordan'?'Jordan':'Alex';family=!!m.family;page=m.page;status=m.status||'normal';update()}
 if(m.kind==='family-isolation'){locked=!!m.isolated;bar.hidden=locked;if(locked){document.title='Aivo Learning';map.close();settings.close()}else update();resize()}
});
document.addEventListener('click',e=>{const b=e.target.closest('[data-jump]');if(!b||locked)return;if(map.open)map.close();go(b.dataset.jump)});
$('#map').onclick=()=>{map.showModal();map.scrollTop=0};
$('#options').onclick=()=>{$('#mode').value=family?'family':'school';$('#device').value=width;$('#dir').value=dir;$('#person').value=who;$('#viewState').value=status;settings.showModal()};
$('#defaults').onclick=()=>HTMLFormElement.prototype.reset.call($('#setup'));
$('#setup').onsubmit=e=>{e.preventDefault();let f=$('#mode').value==='family',n=$('#person').value;if(n!==who&&page==='j1')page='home';who=n;family=f;status=$('#viewState').value;dir=$('#dir').value;width=$('#device').value;settings.close();resize();update();send()};
window.addEventListener('hashchange',()=>{if(locked)return;go(valid(location.hash.slice(1))?location.hash.slice(1):'home')});new ResizeObserver(resize).observe(bar);
resize();update();frame.src='preview.html';
})();
