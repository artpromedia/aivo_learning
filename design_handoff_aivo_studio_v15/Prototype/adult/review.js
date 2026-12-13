const $=s=>document.querySelector(s),main=$('#main'),prefs=$('#prefs'),params=new URLSearchParams(location.search);
const pages=[['preview','Adult preview','panels-top-left'],['system','Design system','columns-2'],['permissions','Permissions','shield-check']];
const roles=['parent','caregiver','teacher','therapist'],cap=t=>t[0].toUpperCase()+t.slice(1);
$('#options').innerHTML=ico('sliders-horizontal',18)+'<span>Preview</span>';$('#options').setAttribute('aria-label','Preview settings');$('[data-close]').innerHTML=ico('x');$('[data-close]').onclick=()=>prefs.close();
$('#options').onclick=()=>prefs.showModal();$('#reset').onclick=()=>HTMLFormElement.prototype.reset.call($('#previewForm'));
for(const id of ['who','size','state','direction']){let el=$('#'+id);if([...el.options].some(o=>o.value===params.get(id)))el.value=params.get(id)}
function change(){prefs.close();for(const id of ['who','size','state','direction'])params.set(id,$('#'+id).value);history.replaceState(null,'','?'+params+'#preview');show()}
$('#previewForm').onsubmit=e=>{e.preventDefault();change()};$('#who').onchange=change;
new ResizeObserver(()=>document.documentElement.style.setProperty('--bar',$('.reviewbar').offsetHeight+'px')).observe($('.reviewbar'))
function show(){
 const view=pages.find(x=>x[0]===location.hash.slice(1))?.[0]||'preview';
 $('#views').innerHTML=pages.map(([key,name,icon])=>'<a href="#'+key+'" '+(view===key?'aria-current="page"':'')+'>'+ico(icon,18)+name+'</a>').join('');
 $('#knobs').hidden=view!=='preview';main.className=view==='preview'?'':'bound';main.innerHTML='';window.scrollTo(0,0);
 if(view==='preview'){const f=document.createElement('iframe');f.title='Shared adult components';f.className='frameview';f.src='preview.html?'+params;if($('#size').value!=='fluid')f.style.maxWidth=$('#size').value+'px';main.appendChild(f)}
 if(view==='system'){systemMount(main);main.insertAdjacentHTML('beforeend','<section class="sheet downloads"><h2>Gate A design references</h2><p class="subtle">Review all 17 additions, the shared design values and the proposed visibility rules for 108 information types.</p><div class="row"><a class="asbtn" href="Aivo-Adult-Gate-A.zip" download>'+ico('download')+'Download reference files</a><a href="../circle/#handoff" target="_top">See additions for all four roles</a><a href="#permissions">Open permission matrix</a></div></section>')};
 if(view==='permissions')matrix()
}
async function matrix(){
 const desc={see:['Sees','eye'],summary:['Summary','file-text'],grant:['Only if granted','key-round'],never:['Never','ban']},mark=v=>'<span class="permit '+v+'">'+ico(desc[v][1],16)+desc[v][0]+'</span>';
 main.innerHTML='<div class="matrix"><div class="row"><div><div class="eyebrow">Gate A · Information access</div><h1>Who can see what</h1></div><a class="asbtn" href="permissions.csv" download>'+ico('download',18)+'Download matrix</a></div><p class="intro">An active relationship is required for every view. When access ends, the learner disappears from the list. An old link opens a neutral message without a name or record title.</p><div class="rights"><strong>These rules describe the proposed design.</strong> Existing permissions still apply. Viewing a record gives no right to change, sign or share it. The server must check every request.</div><div class="sheet"><div class="row"><h2>Information by role</h2><a href="authority.md" download>Review source notes</a></div><div class="filters"><label>Search information<input type="search" id="find" placeholder="Try talk board"></label><label>Category<select id="group"><option value="">All categories</option></select></label><label>Compare roles<select id="roleFilter"><option value="">All four roles</option>'+roles.map(r=>'<option value="'+r+'">'+cap(r)+'</option>').join('')+'</select></label></div><div class="legend">'+Object.keys(desc).map(mark).join('')+'</div><p class="subtle">Summary shows only what this role needs. A grant must cover the specific learner, information and purpose. Never means this role has no route to the data here.</p><p id="total" role="status"></p><div class="scrollbox" tabindex="0" role="region" aria-label="Permission matrix. Scroll for other roles."></div></div></div>';
 let data;try{data=await(await fetch('permissions.json')).json()}catch{if($('#total'))$('#total').textContent='The matrix did not load. Open the downloaded copy.';return}if(!$('#group'))return;
 for(let g of new Set(data.map(x=>x.group)))$('#group').add(new Option(g,g));if(innerWidth<670)$('#roleFilter').value=$('#who').value;
 function filter(){
 const q=$('#find').value.trim().toLowerCase(),cat=$('#group').value,r=$('#roleFilter').value,cols=r?[r]:roles;
 const items=data.filter(x=>(!cat||x.group===cat)&&(x.label+' '+x.note+' '+x.group).toLowerCase().includes(q));$('#total').textContent=items.length+' of '+data.length+' information types';let prev='';
 $('.scrollbox').innerHTML=items.length?'<table class="'+(r?'single':'all')+'"><caption class="sr">Visibility by active adult relationship</caption><thead><tr><th scope="col">Information</th>'+cols.map(k=>'<th scope="col">'+cap(k)+'</th>').join('')+'</tr></thead>'+items.map((x,i)=>{let h=prev===x.group?'':(i?'</tbody>':'')+'<tbody><tr class="group"><th scope="rowgroup" colspan="'+(1+cols.length)+'">'+x.group+'</th></tr>';prev=x.group;return h+'<tr><th scope="row">'+x.label+'<span class="note">'+x.note+'</span></th>'+cols.map(k=>'<td>'+mark(x[k])+'</td>').join('')+'</tr>'}).join('')+'</tbody></table>':'<p class="sheet">No matches. Try a different word or category.</p>';
 }
 $('#find').oninput=filter;$('#group').onchange=filter;$('#roleFilter').onchange=filter;filter()
}
window.addEventListener('hashchange',()=>{show();main.focus({preventScroll:true})});show()
