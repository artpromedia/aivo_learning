
(()=>{
  const root = document.querySelector("[data-patterns]");
  if(!root) return;
  const panelSets = root.querySelectorAll("[data-pat-tabs]");
  const byId = id => document.getElementById(id);
  const show = (set, target, focus=false, update=true) => {
    const buttons = [...set.querySelectorAll('[role="tab"]')];
    const active = buttons.find(button=>button.getAttribute("aria-controls")===target);
    if(!active) return;
    buttons.forEach(button=>{
      const chosen=button===active;
      button.setAttribute("aria-selected",String(chosen));
      button.tabIndex=chosen ? 0 : -1;
      byId(button.getAttribute("aria-controls")).hidden=!chosen;
    });
    if(update) {
      try { history.replaceState(null, "", "#"+target); } catch {}
    }
    if(focus) active.focus();
  };
  panelSets.forEach(set=>{
    const buttons=[...set.querySelectorAll('[role="tab"]')];
    const rtl = getComputedStyle(set).direction==="rtl";
    buttons.forEach((button,i)=>{
      button.addEventListener("click",()=>show(set,button.getAttribute("aria-controls")));
      button.addEventListener("keydown",event=>{
        const step=rtl?-1:1;
        const next={Home:0, End:buttons.length-1, ArrowLeft:i-step, ArrowRight:i+step}[event.key];
        if(next===undefined) return;
        event.preventDefault();
        const target=buttons[(next+buttons.length)%buttons.length].getAttribute("aria-controls");
        show(set,target,true);
      });
    });
    const fromLocation=()=>show(set,location.hash.slice(1),false,false);
    fromLocation();
    window.addEventListener("hashchange",fromLocation);
  });
  root.querySelectorAll("[data-pat-retry]").forEach(button=>button.addEventListener("click",()=>{
    const set=root.querySelector("[data-pat-tabs]");
    show(set,"state-ready");
    const panel=byId("state-ready");
    panel.focus();
    panel.scrollIntoView({block:"nearest"});
  }));
  root.querySelectorAll("[data-pat-draft]").forEach(entry=>{
    const field=entry.querySelector("textarea");
    const result=entry.querySelector("[role=status]");
    const save=entry.querySelector("button");
    field.addEventListener("input",()=>{
      result.textContent=field.value.trim()?entry.dataset.unsaved:entry.dataset.empty;
      save.disabled=!field.value.trim();
    });
    save.addEventListener("click",()=>{
      result.textContent=entry.dataset.saved;
    });
  });
  const log=root.querySelector("[data-pat-entry]");
  if(log){
    const undo=log.querySelector("[data-pat-undo]");
    const entries=[];
    const readout=log.querySelector("[role=status]");
    const list=log.querySelector("ol");
    function update(text){
      readout.textContent=text;
      undo.disabled=!entries.length;
      list.replaceChildren();
      entries.forEach(label=>{
        const item=document.createElement("li");
        item.textContent=label;
        list.appendChild(item);
      });
    }
    const buttons=log.querySelectorAll("[data-pat-add]");
    buttons.forEach(button=>button.addEventListener("click",()=>{
      const value=button.textContent.trim();
      entries.push(value);
      update(log.dataset.added+" "+value);
    }));
    undo.addEventListener("click",()=>{
      const removed=entries.pop();
      if(!entries.length) buttons[0].focus();
      update(log.dataset.undone+" "+removed);
    });
  }
  const draft=root.querySelector("[data-pat-auto]");
  if(draft){
    const field=draft.querySelector("textarea");
    const indicator=draft.querySelector("[role=status]");
    let timer;
    field.addEventListener("input",()=>{
      clearTimeout(timer);
      indicator.textContent=draft.dataset.dirty;
      if(field.value.trim()){
        timer=setTimeout(()=>{indicator.textContent=draft.dataset.saved;},800);
      }
    });
  }
  const conflict=root.querySelector("[data-pat-conflict]");
  if(conflict){
    const field=conflict.querySelector("textarea");
    let mine=field.value;
    field.addEventListener("input",()=>{mine=field.value;});
    conflict.querySelectorAll("button").forEach(button=>button.addEventListener("click",()=>{
      field.value=button.dataset.text ?? mine;
      conflict.querySelector("[role=status]").textContent=button.dataset.outcome;
      field.focus();
    }));
  }
  const check=root.querySelector("[data-pat-errors]");
  if(check){
    const summary=check.querySelector(".notice");
    const inputs=[...check.querySelectorAll("[required]")];
    check.querySelector("button").addEventListener("click",()=>{
      let count=0;
      inputs.forEach(input=>{
        const missing=!input.value.trim();
        if(missing)count++;
        input.setAttribute("aria-invalid",String(missing));
        summary.querySelector('[href="#'+input.id+'"]').hidden=!missing;
      });
      summary.hidden=!count;
      check.querySelector("[role=status]").textContent=count?"":check.dataset.complete;
      if(count)summary.focus();
    });
  }
})();
