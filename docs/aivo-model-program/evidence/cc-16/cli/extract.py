import sys,re,html
from html.parser import HTMLParser
class P(HTMLParser):
    def __init__(s): super().__init__(); s.links=[]; s.text=[]; s.skip=0
    def handle_starttag(s,t,a):
        if t in ('script','style'): s.skip+=1
        if t=='a':
            d=dict(a); 
            if d.get('href'): s.links.append((d.get('href'),''))
    def handle_endtag(s,t):
        if t in ('script','style') and s.skip>0: s.skip-=1
    def handle_data(s,d):
        if not s.skip: s.text.append(d)
b=open(sys.argv[1],'rb').read().decode('utf-8','replace')
p=P(); p.feed(b)
txt=re.sub(r'\s+',' ',' '.join(p.text))
mode=sys.argv[2] if len(sys.argv)>2 else 'text'
if mode=='text': print(txt[:int(sys.argv[3]) if len(sys.argv)>3 else 4000])
elif mode=='links':
    kw=sys.argv[3].lower().split('|') if len(sys.argv)>3 else None
    seen=set()
    for h,_ in p.links:
        if h in seen: continue
        seen.add(h)
        if kw is None or any(k in h.lower() for k in kw): print(h)
elif mode=='grep':
    for k in sys.argv[3].split('|'):
        for m in re.finditer(re.escape(k), txt, re.I):
            s=max(0,m.start()-200); print('...',txt[s:m.end()+250],'...\n')
