// Gate B review. These examples never send a request or read a real document.
(() => {
  'use strict';
  const roles = {
    parent: ['Parent or guardian','Robin Chen','user-round'],
    teacher: ['Teacher','Sam Rivera','book-open'],
    caregiver: ['Caregiver','Jo Park','heart-handshake'],
    therapist: ['Therapist','Casey Lee','message-circle']
  };
  const relationships = {parent:'Parent',legal_guardian:'Legal guardian',step_parent:'Stepparent',grandparent:'Grandparent'};
  const specialties = {speech:'Speech and language',occupational:'Occupational therapy',physical:'Physical therapy',behavioral:'Behavioral therapy'};
  const allowed = (plan,role) => role==='parent'||plan==='Aivo Premium'||(plan==='Aivo Pro'&&role==='caregiver');
  const routeNames = ['contributors','contributorReview','record','claims','readiness'];
  window.familyReadiness = shared => {
    const {s,name,button,main,actions,stage,icon,box,facts,form,pick,esc,manual,nav,render}=shared;
    const data=s.preparation??={people:{},draft:null,submitted:false,record:'',check:null,claim:''};
    const people=()=>Object.entries(data.people).filter(([role])=>allowed(s.plan,role));
    const ready=()=>Boolean(s.assessed&&data.check?.canStartBaseline===true);
    const roleName=key=>roles[key][0];
    const status=p=>p.received?'Received':p.required?'Required before Discovery':'Optional';
    const evidence=()=>data.record==='included'?data.documents?.length===1?'One reviewed record':data.documents?.length+' reviewed records':data.record==='excluded'?'Reviewed and left out':'Skipped for now';
    const missing=()=>people().filter(([,p])=>p.required&&!p.received);
    const selection=()=>Object.keys(roles).filter(r=>allowed(s.plan,r)).map(r=>{
      const [title,person,symbol]=roles[r], d=data.people[r];
      return '<div class="rdItem"><div class="rdLabel">'+icon(symbol,20)+'<div><strong>'+title+'</strong><small>'+person+(d?' · '+status(d):'')+'</small></div></div><div class="rdLinks">'+button('rd-add-'+r,(d?'Edit ':'Add ')+title.toLowerCase())+(d?button('rd-remove-'+r,'Remove '+title.toLowerCase()):'')+'</div></div>';
    }).join('');
    function editor(){
      const d=data.draft,r=d.role;
      return stage('Ask a '+roleName(r).toLowerCase()+' to contribute','This request is for an assessment only. It does not give access to the learner’s profile.',
        form('rd-save',
          '<label class="onField">Example email address<input name="rdEmail" type="email" maxlength="120" required value="'+esc(d.email)+'"></label>'+
          (r==='parent'?pick('rdRelation','Relationship to '+name,d.relationship,relationships):r==='therapist'?pick('rdSpecialty','Area of practice',d.discipline,specialties):'')+
          '<label class="onCheck"><input type="checkbox" name="rdRequired" '+(d.required?'checked':'')+'><span><b>Wait for this assessment before Discovery</b><small>Leave this unchecked to let '+name+' start without this response.</small></span></label>'+
          '<label class="onField">Requested by date (optional)<input type="date" name="rdDate" value="'+esc(d.date)+'"></label>'+
          '<p class="subtle">Use an example address. No email will be sent.</p>',
          'Save request for review','rd-cancel','Cancel'),'user-round');
    }
    function contributors(){
      if(data.draft)return editor();
      const chosen=people().length;
      return stage('Who else should contribute?','Your parent assessment is submitted. You can continue with your own answers.',
        '<div class="rdList">'+selection()+'</div>'+
        '<p class="subtle">'+esc(s.plan)+' · These are the family invitations available in this example. A request for input is separate from access to the learning profile.</p>'+
        actions(button('home','Save and leave'),chosen?main('rd-review','Review requests'):main('rd-skip','Continue with my assessment')),'users');
    }
    function review(){
      return stage('Review assessment requests','Only the people listed here would receive a request. They will not see your assessment answers.',
        people().map(([role,p])=>'<div class="rdReview"><h3>'+roleName(role)+'</h3>'+facts([['Address','<bdi>'+esc(p.email)+'</bdi>'],
          ...(role==='parent'?[['Relationship',relationships[p.relationship]]]:role==='therapist'?[['Area of practice',specialties[p.discipline]]]:[]),
          ['Response',status(p)],['Requested by',esc(p.date)||'No date chosen']])+'</div>').join('')+
        actions(button('rd-edit','Edit requests'),main('rd-confirm','Confirm example requests'))+
        manual('rd-failure','Show a request that fails'),'clipboard-check');
    }
    const record=window.officialRecordReview(shared,data,sampleProjection);
    // Stand-in for the readiness service. Only the returned canStartBaseline flag
    // governs the handoff. Production must never infer readiness from the list.
    function sampleProjection(){
      data.check={canStartBaseline:!!(s.assessed&&s.intake?.status!=='sync_pending'&&data.submitted&&data.record&&!missing().length)};
      nav('readiness');
    }
    function readiness(){
      if(data.responding){
       const role=data.responding
       return stage(roleName(role)+' assessment · Example response',roles[role][1]+' · '+name+' · Math',form('rd-response',box('Proposed observation','Use fictional information. This example shows how a submitted assessment could inform the first activity.')+pick('math','What has the learner shared equally without help?',role==='teacher'?'six':'four',window.DiscoveryPreview.options),'Submit example response','rd-cancel-response'),'clipboard-list')
      }
      const open=ready(), pending=missing();
      const sync=s.intake?.status==='sync_pending';const rows=[['Parent assessment',sync?'Maya Chen · Submitted, still syncing':'Maya Chen · Submitted'],...people().map(([key,p])=>[roleName(key),status(p)]),['Official record',evidence()],...(s.recordChoices?[['Reviewed support','Offer two choices at a time.']]:[])];
      const reason=sync?'The parent assessment is still syncing. Discovery will wait.':open?'The example readiness check is complete. You decide when to invite '+name+'.':!data.check?'Readiness needs to be checked again.':pending.length?'The required assessments must arrive before '+name+' can start.':'Aivo has not confirmed that Discovery is ready.';
      const plan=window.DiscoveryPreview.seed(s)
      const preview='<section class="dpDraft"><h3>Where Discovery will start</h3><p>Math · Share '+plan.start+' objects between two rows.</p>'+facts(plan.reports)+'<p>'+plan.explanation+'</p><p class="subtle">Proposed first activity. Each learner response guides the next activity. Adult reports do not count toward placement.</p></section>'
      const examples=people().filter(([,p])=>!p.received).map(([key])=>manual('rd-received-'+key,['teacher','caregiver'].includes(key)?'Preview '+roleName(key).toLowerCase()+' assessment':'Show '+roleName(key).toLowerCase()+' response received')).join('');
      return stage(open?'Ready for Discovery':'Waiting for Discovery',reason,
        facts(rows)+'<p class="subtle">This is a sample readiness result. Optional requests do not hold up Discovery.</p>'+
        actions(button('home','Save and leave'),open?main('rd-invite','Review Discovery invitation'):main('rd-refresh','Check readiness again'))+
        (sync?manual('rd-synced','Show sync completed'):'')+examples+(open?preview:''),open?'circle-check':'clock');
    }
    function view(){
      if(!routeNames.includes(s.page))return '';
      if(!s.assessed)return stage('Parent assessment needed','Submit the parent assessment before continuing.',actions(button('home','Leave setup')),'clipboard-check');
      if(s.page==='contributors')return contributors();
      if(s.page==='contributorReview')return data.failed?stage('The request was not confirmed','No invitation has been sent. Your choices are saved in this preview.',
        actions(button('rd-edit','Edit requests'),main('rd-retry','Review and try again')),'mail'):review();
      if(s.page==='record')return record.view();
      return readiness();
    }
    function click(cmd){
      if(record.click(cmd))return true;
      if(!cmd.startsWith('rd-'))return false;
      if(!s.assessed)return true;
      const r=cmd.split('-').slice(2).join('-');
      if(cmd.startsWith('rd-add-')&&Object.hasOwn(roles,r)&&allowed(s.plan,r)){
        data.draft={role:r,required:r==='parent',email:'example.'+r+'@example.test',date:'',relationship:'parent',discipline:'speech',...data.people[r]};render();
      }else if(cmd.startsWith('rd-remove-')){delete data.people[r];render()}
      else if(cmd==='rd-cancel-response'){data.responding='';render()}
      else if(cmd==='rd-cancel'){data.draft=null;render()}
      else if(cmd==='rd-review'&&people().length){data.failed=false;nav('contributorReview')}
      else if(cmd==='rd-edit'){data.failed=false;nav('contributors')}
      else if(cmd==='rd-failure'||cmd==='rd-retry'){data.failed=cmd==='rd-failure';render()}
      else if((cmd==='rd-skip'&&!people().length)||(cmd==='rd-confirm'&&!data.failed&&s.page==='contributorReview')){
        data.submitted=true;data.check=null;nav('record');
      }else if(cmd.startsWith('rd-received-')&&data.people[r]){
        if(r==='parent'||r==='therapist'){data.people[r].received=true;data.check=null;render()}
        else{data.responding=r;render()}
      }else if(cmd==='rd-synced'){s.intake.status='synced';sampleProjection()}else if(cmd==='rd-refresh')sampleProjection();
      else if(cmd==='rd-invite'&&ready())nav('invite');
      return true;
    }
    function submit(id,fields){
      if(record.submit(id,fields))return true;
      if(!id.startsWith('rd-'))return false;
      if(!s.assessed)return true;
      if(id==='rd-response'&&data.responding&&data.people[data.responding]){
        Object.assign(data.people[data.responding],{received:true,math:fields.math||'unknown'});data.responding='';data.check=null;render()
      }else if(id==='rd-save'&&data.draft){
        const role=data.draft.role;
        data.people[role]={role,required:!!fields.rdRequired,date:fields.rdDate||'',email:fields.rdEmail.trim(),relationship:fields.rdRelation||'parent',discipline:fields.rdSpecialty||'speech',received:false};
        data.draft=null;data.check=null;nav('contributors');
      }
      return true;
    }
    return {view,click,submit,ready};
  };
})();
