"""Check the semantic text, marks and control pairs documented in README.md."""
def lum(h):
 c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
 return sum(a*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for a,v in zip([.2126,.7152,.0722],c))
def contrast(f,b):
 a,c=sorted([lum(f),lum(b)])
 return (c+.05)/(a+.05)
from pathlib import Path
sheets = ''.join(p.read_text().lower() for p in Path(__file__).parent.glob('*.css'))
sheets = sheets.replace('#fff;', '#ffffff;')
count = 0
for label,fg,bg,limit in [
 ('text','28233f 5d5671 6331c8','ffffff f9f8fe f1ebff f1f0f6',4.5),
 ('white','ffffff','28233f 6331c8',4.5),
 ('ink','28233f','e4f7ef fff0ed fff3df',4.5),
 ('success','076748','ffffff e4f7ef',4.5),
 ('danger','b42318','ffffff fff0ed',4.5),
 ('warn','92400e','ffffff fff3df',4.5),
 ('focus','1649ad','ffffff f9f8fe f1ebff f1f0f6',3),
 ('control','817d94','ffffff f9f8fe f1ebff f1f0f6',3),
 ('line','6331c8','ffffff f2edff e4d9f9 f1f0f6 ede9f5 f1ebff',3),
 ('line2','28233f','ffffff f2edff',3),
 ('segments','796b96 5d5671','ffffff',3)]:
 for f in fg.split():
  pairs=[contrast(f,b) for b in bg.split()]
  assert min(pairs)>=limit
  for colour in [f,*bg.split()]:
   assert '#'+colour in sheets, colour
  count += len(pairs)
  print(label,f,' '.join(f'{r:.2f}' for r in pairs))
print(f"{count} contrast pairs passed, 0 failed")
