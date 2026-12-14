// Local, fictional data only. None of these handlers make network requests.
(() => {
  'use strict';
  window.staffViews = (page,{t,go,icon,q}) => {
    const later=(fn)=>queueMicrotask(()=>{if(!['partial','readonly'].includes(q.get('state')))fn()});
    const target=id=>document.getElementById(id);
    const link=(key,text,primary=false)=>`<a class="btn ${primary?'primary':''}" href="${go(key)}">${text}${icon('arrow')}</a>`;
    const badge=(word,cls='good',symbol='check')=>`<span class="pill ${cls}">${icon(symbol)} ${word}</span>`;
    const panel=(heading,content)=>`<section class="card s-ops"><h2>${heading}</h2>${content}</section>`;
    const group=(body)=>`<div class="s-ops">${body}</div>`;
    const esc=str=>String(str).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const time=iso=>`<time datetime="${iso}">${new Intl.DateTimeFormat(t('en-US','ar-EG'),{
      month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortOffset'
    }).format(new Date(iso))}</time>`;
    const pick=(label,id,list)=>`<label>${label}<select id="${id}">${list.map((x,i)=>`<option value="${i}">${x}</option>`).join('')}</select></label>`;
    const line=(head,description,aside)=>`<div class="s-row between"><div><strong>${head}</strong><p class="sub">${description}</p></div>${aside}</div>`;
    const table=(headers,rows)=>`<table><thead><tr>${headers.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(row=>`<tr>${row.map((cell,i)=>`<${i?'td':'th scope="row"'} data-label="${headers[i]}">${cell}</${i?'td':'th'}>`).join('')}</tr>`).join('')}</tbody></table>`;
    const sales=t('Sales','المبيعات'),security=t('Security','الأمن'),finance=t('Finance','المالية');
    const support=t('Support','الدعم'),engineering=t('Engineering','الهندسة'),devops=t('DevOps','عمليات التطوير');
    const marketing=t('Marketing','التسويق'),care=t('Customer care','خدمة العملاء');
    const superAdmin=t('Super admin','المسؤول الأعلى');
    const sampleDate='2026-12-14T16:00:00Z';
    const school=t('Cedar Grove School','مدرسة سيدار غروف');
    const noWrite=t('This preview makes no changes to live records.','لا تغيّر هذه المعاينة أي سجلات حقيقية.');
    const signIn=()=>{
      if(page==='signin')return group(`<section class="card s-ops">
        <div class="s-symbol">${icon('lock')}</div>
        <div><h2>${t('Sign in to your workspace','تسجيل الدخول إلى مساحة عملك')}</h2>
          <p>${t('Use the same work account you verified with Cloudflare Access.','استخدم حساب العمل نفسه الذي تحقّقت منه عبر Cloudflare Access.')}</p></div>
        <div class="s-block"><strong>${t('Example work account','نموذج لحساب العمل')}</strong><br><bdi>staff@example.invalid</bdi></div>
        <p class="sub">${t('This preview uses an example password. No credentials are needed.','تستخدم هذه المعاينة كلمة مرور تجريبية. لا حاجة إلى إدخال بيانات الدخول.')}</p>
        <a class="btn primary" href="${go('mfa')}">${icon('lock')}${t('Continue with example password','متابعة بكلمة المرور التجريبية')}</a></section>`);
      later(()=>{
        target('verify-example').onclick=e=>{
          e.currentTarget.hidden=true;
          target('mfa-ok').hidden=false;
          target('mfa-go').focus();
        };
      });
      return group(`<section class="card s-ops">
        <span class="s-symbol">${icon('shield')}</span>
        <div><h2>${t('Verify with your passkey','تحقّق بمفتاح المرور')}</h2>
          <p>${t('Confirm your sign-in on your device or use your security key.','أكّد تسجيل الدخول على جهازك أو استخدم مفتاح الأمان.')}</p></div>
        <div class="s-block"><bdi>staff@example.invalid</bdi><p class="sub">${t('Simulated verification. Your device will not be contacted.','التحقّق تجريبي. لن نتصل بجهازك.')}</p></div>
        <button id="verify-example" class="btn primary">${t('Simulate verification','محاكاة التحقّق')}</button>
        <div id="mfa-ok" class="s-ops" hidden role="status">${badge(t('Verified in this preview','تم التحقق في المعاينة'))}
          <a id="mfa-go" class="btn primary" href="${go('sales')}">${t('Open sales workspace','افتح مساحة المبيعات')}${icon('arrow')}</a>
        </div>${link('signin',t('Back to sign-in','العودة إلى تسجيل الدخول'))}</section>`);
    };

    function content(){
      const reader=q.get('viewer')==='marketing';
      const seat=t('Content seat','مسؤول المحتوى');
      const areas=[
        [t('Content packs','حزم المحتوى'),t('Reading practice · revision 4','تدريب على القراءة · المراجعة ٤')],
        [t('Corrections','التصحيحات'),t('Ambiguous instruction · case 1048','تعليمات غامضة · الحالة ١٠٤٨')],
        [t('Content sufficiency','كفاية المحتوى'),t('Two skills need more practice items','مهارتان تحتاجان إلى تمارين إضافية')],
        [t('Curriculum mappings','مواءمة المناهج'),t('Reading · grade 3','القراءة · الصف الثالث')],
        [t('Item bank','بنك الأسئلة'),t('Six revised items awaiting review','ستة أسئلة معدّلة قيد المراجعة')]
      ];
      const context=`<section class="card between">
        <div><h2>${icon('book')} ${seat} · ${superAdmin}</h2>
          <p class="sub">${t('The super admin holds this seat until a content reviewer is named.','يتولى المسؤول الأعلى هذه المهمة إلى حين تعيين مراجع للمحتوى.')}</p></div>
        <a class="btn" href="${go('content',reader?{}:{viewer:'marketing'})}">${reader?
          t('Preview content reviewer','معاينة دور مراجع المحتوى'):t('Preview Marketing access','معاينة صلاحيات التسويق')}</a>
      </section>`;
      const summary=`<div class="between"><h2>${t('Reading practice','تدريب على القراءة')}</h2>
        ${reader?badge(t('Read only','للقراءة فقط'),'warn','lock'):badge(t('Review due','حان موعد المراجعة'),'warn','clock')}</div>
        <p class="sub">${t('Revision 4','المراجعة ٤')} · ${time(sampleDate)}</p>
        <div class="s-block"><h3>${t('What changed','التغييرات')}</h3>
          <p>${t('One activity asked for two responses in a single step. The revision separates the instructions and keeps the learning goal.','طلب أحد الأنشطة إجابتين في خطوة واحدة. يفصل التعديل بين التعليمات ويحافظ على الهدف التعليمي.')}</p></div>`;
      const review=reader?`<p id="content-readonly">${t('Marketing can read all five areas. Only the content reviewer can request changes or submit a revision.','يمكن لفريق التسويق الاطّلاع على المجالات الخمسة. يقتصر طلب التغييرات وإرسال المراجعات على مراجع المحتوى.')}</p>`:
        `<form class="s-ops" id="content-review">
          <label>${t('Review note','ملاحظة المراجعة')}<textarea required maxlength="400" rows="3" dir="auto"></textarea></label>
          <div class="flex"><button class="btn" value="return">${t('Request changes','طلب تغييرات')}</button>
          <button class="btn primary" value="review">${t('Submit for review','إرسال للمراجعة')}</button></div>
          <p class="sub">${t('An independent reviewer checks the revision before publication.','يتحقق مراجع مستقل من التعديلات قبل النشر.')}</p>
        </form><div role="status" id="content-outcome" tabindex="-1" hidden></div>`;
      if(!reader)later(()=>{
        const form=target('content-review');
        const note=form.querySelector('textarea');
        note.oninput=()=>note.setCustomValidity('');
        form.onsubmit=event=>{
          event.preventDefault();
          if(!note.value.trim()){
            note.setCustomValidity(t('Add a review note.','أضف ملاحظة للمراجعة.'));
            note.reportValidity();
            return;
          }
          const returned=event.submitter?.value==='return';
          const result=target('content-outcome');
          form.hidden=true;
          result.hidden=false;
          result.innerHTML=`<div class="s-note">${badge(returned?t('Changes requested','طُلبت تغييرات'):t('Sent for review','أُرسل للمراجعة'))}
            <p dir="auto">${esc(note.value.trim())}</p><p class="sub">${superAdmin} · ${time('2026-12-14T16:02:00Z')}</p></div>`;
          result.focus();
        };
      });
      return group(context+`<div class="duo major">
        <section class="card s-ops">${summary}${review}</section>
        <section class="card s-ops"><h2>${t('Content areas','مجالات المحتوى')}</h2>
          <div>${areas.map(([label,detail])=>line(label,detail,icon(reader?'lock':'file'))).join('')}</div>
        </section></div>`);
    }
    function activity(){
      const teams=[t('All teams','كل الفرق'),sales,support,marketing,finance,security,devops,engineering,care,superAdmin];
      const rows=[
        [1,t('Sales lead','مسؤول المبيعات'),t('Logged a call','سجّل مكالمة'),school,1],
        [3,t('Campaign owner','مسؤول الحملة'),t('Requested a code','طلب رمزًا'),'WELCOME20',1],
        [4,t('Finance reviewer','مراجع المالية'),t('Reviewed a request','راجع الطلب'),'WELCOME20',1],
        [2,t('Case owner','مسؤول الحالة'),t('Added a note','أضاف ملاحظة'),t('Case 1042','الحالة ١٠٤٢'),1],
        [1,t('Sales lead','مسؤول المبيعات'),t('Sent invitation','أرسل الدعوة'),school,0],
        [5,t('Security reviewer','مراجع الأمن'),t('Checked a control','راجع إجراءً'),t('Access review','مراجعة الوصول'),1],
        [6,t('Incident lead','مسؤول الحادث'),t('Posted an update','نشر تحديثًا'),t('Delayed reports','تأخّر التقارير'),1],
        [7,t('Service owner','مسؤول الخدمة'),t('Received a hand-off','تسلّم إحالة'),t('Reports','التقارير'),1],
        [8,t('Care agent','موظف خدمة العملاء'),t('Updated a case','حدّث حالة'),t('Case 1038','الحالة ١٠٣٨'),1],
        [9,t('Access reviewer','مراجع الوصول'),t('Checked an assignment','راجع تعيينًا'),t('Finance role','دور المالية'),1],
        [1,t('Sales lead','مسؤول المبيعات'),t('Created a pilot','أنشأ تجربة'),school,1]
      ].map((r,i)=>[...r,time(new Date(Date.parse(sampleDate)-i*300000).toISOString())]);
      const list=(team,result,needle)=>{
        const filtered=rows.filter(([n,a,b,c,ok])=>(!team||n===team)&&(!result||ok===2-result)&&[a,b,c].join(' ').toLowerCase().includes(needle));
        const total=filtered.length.toLocaleString(t('en','ar'));
        return `<p role="status" class="sub">${t('Matching events','الأحداث المطابقة')} · ${total}</p>`+(filtered.length?
          table([t('Action','الإجراء'),t('Staff','الموظف'),t('Team','الفريق'),t('Target','الهدف'),t('Local time','التوقيت المحلي'),t('Outcome','النتيجة')],
            filtered.map(([n,a,b,c,ok,stamp])=>[b,a,teams[n],c,stamp,ok?badge(t('Succeeded','نجح')):badge(t('Failed','فشل'),'bad','alert')])) :
          `<p>${t('No matching events. Clear the filters to see the full log.','لا توجد أحداث مطابقة. امسح المرشحات لعرض السجل.')}</p>`);
      };
      later(()=>{
        const team=target('team'),outcome=target('outcome'),needle=target('needle');
        team.value='1';
        const change=()=>{ target('events').innerHTML=list(+team.value,+outcome.value,needle.value.trim().toLowerCase()); };
        team.onchange=outcome.onchange=needle.oninput=change;
        target('reset-log').onclick=()=>{team.value=outcome.value='0';needle.value='';change();team.focus()};
      });
      return group(`<section class="card s-ops"><div class="between"><div><h2>${t('Staff actions across teams','إجراءات الموظفين عبر الفرق')}</h2>
        <p class="sub">${t('Proposed combined log','السجل الموحّد المقترح')} · ${time(sampleDate)}</p></div>
        <button class="btn" id="reset-log">${t('Clear filters','مسح المرشحات')}</button></div>
        <div class="s-filters">${pick(t('Team','الفريق'),'team',teams).replace('value="1"','value="1" selected')}
          ${pick(t('Outcome','النتيجة'),'outcome',[t('All outcomes','جميع النتائج'),t('Succeeded','نجح'),t('Failed','فشل')])}
          <label>${t('Search actions, staff or targets','البحث بالإجراء أو الموظف أو الهدف')}<input id="needle" type="search" placeholder="${school}"></label>
        </div><div class="s-ops" id="events">${list(1,0,'')}</div></section>`);
    }
    function registers(){
      const items=[
       [t('Controls','الضوابط'),'shield',t('Access reviews','مراجعات الوصول'),t('Check privileged assignments each quarter.','مراجعة الصلاحيات المميّزة كل ربع سنة.'),t('Review due','حان موعد المراجعة'),t('Evidence retention','الاحتفاظ بالأدلة')],
       [t('Risks','المخاطر'),'alert',t('Delayed access removal','تأخر إلغاء الوصول'),t('Confirm the sign-out policy with operations.','تأكيد سياسة تسجيل الخروج مع العمليات.'),t('Open','مفتوح'),t('Incomplete reviews','مراجعات غير مكتملة')],
       [t('Vendors','المورّدون'),'building',t('Classroom scheduling','جدولة الحصص'),t('Request the latest assurance report before renewal.','اطلب تقرير الضمان الحديث قبل التجديد.'),t('Pending','قيد الانتظار'),t('School directory','دليل المدرسة')],
       [t('Vulnerabilities','الثغرات'),'lock',t('Report viewer update','تحديث عارض التقارير'),t('Confirm the maintenance date with Engineering.','أكّد موعد الصيانة مع الهندسة.'),t('Assigned','تم الإسناد'),t('Export library update','تحديث مكتبة التصدير')]
      ];
      const details=(i)=>{
        const [label,,title,body,status,other]=items[i];
        return `<div class="between"><h2>${label}</h2><span class="sub">${t('Sample register','سجل تجريبي')} · ${time(sampleDate)}</span></div>
          <div>${line(title,security,badge(status,'warn','clock'))}
          <details class="s-block"><summary>${t('Review details','تفاصيل المراجعة')}</summary><p>${body}</p><p class="sub">${t('Next review','المراجعة التالية')} · ${time('2026-12-17T17:00:00Z')}</p></details>
          ${line(other,security,badge(t('Reviewed','تمت المراجعة')))}</div>`;
      };
      later(()=>document.querySelectorAll('[data-register]').forEach(btn=>btn.onclick=()=>{
        document.querySelectorAll('[data-register]').forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));
        target('register').innerHTML=details(+btn.dataset.register);
      }));
      return group(`<div class="s-register">${items.map(([label,symbol],i)=>`<button data-register="${i}" aria-pressed="${i===0}" class="card"><span class="s-symbol">${icon(symbol)}</span><strong>${t('2','٢')}</strong><span>${label}</span></button>`).join('')}</div>
        <section id="register" class="card s-ops" aria-live="polite">${details(0)}</section>`);
    }
    function incident(){
      const statuses=[t('Investigating','قيد البحث'),t('Monitoring','تحت المراقبة'),t('Resolved','تم الحل')];
      const message=t('Some school reports are taking longer than usual. Lessons are available.','يستغرق إعداد بعض التقارير المدرسية وقتًا أطول من المعتاد. الدروس متاحة.');
      const draw=(status,text,posted=false)=>`<div class="s-ops" role="status">
        ${badge(status,posted?'good':'warn',posted?'check':'clock')}<h3>${t('School reports','التقارير المدرسية')}</h3>
        <p>${esc(text)}</p><div class="sub">${time(sampleDate)}</div>
        ${posted?`<p class="s-note">${t('Posted to the example status page by the incident lead.','نشر مسؤول الحادث التحديث على صفحة الحالة التجريبية.')}</p>`:''}</div>`;
      later(()=>{
        const form=target('incident'),out=target('post'),field=target('update'),status=target('progress');
        const drawPost=posted=>{
          out.innerHTML=draw(statuses[+status.value],field.value,posted);
          target('post-title').textContent=posted?t('Status post','منشور الحالة'):t('Public preview','معاينة عامة');
        };
        form.oninput=()=>{ field.setCustomValidity('');drawPost(false); };
        form.onsubmit=e=>{
          e.preventDefault();
          if(!field.value.trim()){field.setCustomValidity(t('Write a status update.','اكتب تحديثًا.')); field.reportValidity();return;}
          drawPost(true);target('post-title').focus();
        };
      });
      return `<div class="duo major"><form class="card s-ops" id="incident">
        <div><h2>${t('Delayed school reports','تأخّر التقارير المدرسية')}</h2><p class="sub">${devops} · ${time(sampleDate)}</p></div>
        <div class="s-grid">${pick(t('Incident status','حالة الحادث'),'progress',statuses)}
        ${pick(t('Impact','التأثير'),'severity',[t('Partial disruption','تعطّل جزئي'),t('Outage','انقطاع'),t('No current disruption','لا يوجد تعطّل حالي')])}</div>
        <label>${t('Public update','التحديث العام')}<textarea required maxlength="400" id="update" rows="5">${message}</textarea></label>
        <p class="sub">${t('Keep account details and internal notes out of the public update.','لا تُدرج تفاصيل الحساب أو الملاحظات الداخلية في التحديث العام.')}</p>
        <div><button class="btn primary">${icon('edit')}${t('Post sample update','نشر التحديث التجريبي')}</button></div>
      </form><section class="card s-ops"><h2 id="post-title" tabindex="-1">${t('Public preview','معاينة عامة')}</h2><div id="post">${draw(statuses[0],message)}</div><small>${noWrite}</small></section></div>`;
    }
    function followUp(){
      const eng=page==='engineering';
      const label=eng?t('Delayed school reports','تأخّر التقارير المدرسية'):t('Account invitation','دعوة الحساب');
      later(()=>{target('claim').onclick=e=>{
        e.currentTarget.disabled=true;e.currentTarget.textContent=t('Assigned to you','مسندة إليك');
        target('picked').textContent=t('Added to your work in this preview.','أُضيفت إلى مهامك في المعاينة.');
      }});
      return group(panel(eng?t('From support','من الدعم'):t('Waiting for a reply','بانتظار الرد'),
        `<div>${line(label,t('Case 1038','الحالة ١٠٣٨')+' · '+time(sampleDate),badge(t('Open','مفتوح'),'warn','clock'))}</div>
        <p>${eng?t('Confirm when the reports finish and send an update back to support.','تحقّق من اكتمال التقارير وأرسل تحديثًا إلى الدعم.'):t('Check whether the school invitation arrived. Ask support to resend it if needed.','تأكّد من وصول دعوة المدرسة. اطلب من الدعم إعادة إرسالها عند الحاجة.')}</p>
        <div class="flex"><button class="btn primary" id="claim">${t('Assign to me','إسناد إليّ')}</button></div>
        <div id="picked" role="status"></div>`));
    }
    return ({signin:signIn,mfa:signIn,content,incident,activity,security:registers,care:followUp,engineering:followUp})[page]();
  };
})();

