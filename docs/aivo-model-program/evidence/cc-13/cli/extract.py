import re,html,sys,json,os
def text(f):
    b=open(f,'rb').read().decode('utf-8','replace')
    b=re.sub(r'<script.*?</script>','',b,flags=re.S); b=re.sub(r'<style.*?</style>','',b,flags=re.S)
    t=re.sub(r'<[^>]+>',' ',b); t=html.unescape(t); t=re.sub(r'\s+',' ',t)
    return t
keys=sys.argv[1].split(',')
pats=sys.argv[2].split(';;')
maxn=int(sys.argv[3]) if len(sys.argv)>3 else 6
for key in keys:
    f=f'fetch/{key}.body'
    if not os.path.exists(f): print('=====',key,'MISSING'); continue
    t=text(f); print('=====',key,len(t))
    seen=[]; n=0
    for p in pats:
        for m in re.finditer(p,t,flags=re.I):
            s=t[max(0,m.start()-150):m.end()+250].strip()
            if any(s[:80]==x for x in seen): continue
            seen.append(s[:80]); print('  ['+p+'] ...',s,'...'); n+=1
            if n>=maxn: break
        if n>=maxn: break
