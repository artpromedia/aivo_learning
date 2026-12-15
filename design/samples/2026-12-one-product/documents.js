
(()=>{
 const root=document.querySelector('.doc-workspace');
 if(!root)return;
 const sheets=Array.from(root.querySelectorAll('.doc-sheet'));
 const links=Array.from(root.querySelectorAll('.doc-rail a'));
 const select=()=>{
   if(location.hash==="#content"&&root.hasAttribute("data-ready"))return;
   const sheet=sheets.find(s=>s.id===location.hash.slice(1))||sheets[0];
   for(const s of sheets)s.classList.toggle('doc-active',s===sheet);
   for(const a of links){
     if(a.hash==='#'+sheet.id)a.setAttribute('aria-current','page');
     else a.removeAttribute('aria-current');
   }
   root.setAttribute('data-ready','');
   const lang=document.querySelector('.switch-language');
   if(lang)lang.hash=sheet.id;
 };
 select();
 window.addEventListener('hashchange',select);
 for(const a of links)a.addEventListener('click',event=>{
   event.preventDefault();
   if(location.hash!==a.hash)history.pushState(null,'',a.hash);
   select();
   const sheet=document.getElementById(a.hash.slice(1));
   sheet.focus({preventScroll:true});
   if(matchMedia('(max-width:950px)').matches)sheet.scrollIntoView({block:'start'});
 });
 root.querySelectorAll('[data-doc-print]').forEach(btn=>btn.addEventListener('click',()=>{
   root.toggleAttribute('data-all',btn.dataset.docPrint==='all');
   window.print();
 }));
 window.addEventListener('afterprint',()=>root.removeAttribute('data-all'));
})();
