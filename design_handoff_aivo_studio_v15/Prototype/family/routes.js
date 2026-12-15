window.FAMILY_ROUTES=[
 ['The family',['home','Home','house'],['start','Set up a family','user-round'],['iep','Existing IEP or 504','file-check-2'],['profile','Learning profile','clipboard-check'],['calendar','Calendar and breaks','calendar-days'],['together','Learn together','book-open']],
 ['Learning',['learning','Learning progress','chart-column'],['levels','Levels and goals','target'],['sessions','Sessions and work','folder-open'],['assignments','Homework and classwork','notebook-text'],['gradebook','Gradebook','book-open-check'],['observations','Adult observations','notebook-pen'],['reports','Reports and digest','file-text']],
 ['Choices and plans',['decision','Proposed changes','clipboard-list'],['supports','Learner supports','sliders-horizontal'],['focus','Screen time and focus','clock'],['plan','Education plan','files'],['transition','Life after school','compass']],
 ['People and help',['team','Team and access','users'],['invitations','Family invitations','user-plus'],['district','District invitations','school'],['messages','Messages','mail'],['alerts','Requests and alerts','bell'],['corrections','Lesson corrections','file-check-2'],['help','Help and support','circle-question-mark']],
 ['Account',['account','Account and billing','circle-user-round'],['resources','Family resources','library-big'],['privacy','Privacy and consent','shield-check']],
 ['Cross-role journeys',['j1','J1 · A new learner','user-round-check'],['j2','J2 · A proposed change','list-checks'],['j4','J4 · Asking for an adult','hand-heart']]
];
window.FAMILY_LOOKUP=Object.fromEntries(FAMILY_ROUTES.flatMap(g=>g.slice(1).map(([id,title,icon])=>[id,{title,icon,group:g[0]}])));
