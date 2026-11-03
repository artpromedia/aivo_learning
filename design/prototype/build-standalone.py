"""Inline tokens.css, proto.css, fonts and before-screenshots into one self-contained HTML."""
import base64, pathlib, re
here = pathlib.Path(__file__).parent
html = (here / "index.html").read_text()
def b64(p, mime): return f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode()
css = (here / "tokens.css").read_text() + "\n" + (here / "proto.css").read_text()
css = re.sub(r"url\((fonts/[^)]+)\)", lambda m: f"url({b64(here / m.group(1), 'font/woff2')})", css)
html = html.replace('<link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="proto.css">', f"<style>{css}</style>")
def img(m):
    p = (here / m.group(1)).resolve()
    return f'src="{b64(p, "image/png")}"' if p.exists() else m.group(0)
html = re.sub(r'src="(\.\./\.\./audit/[^"]+|assets/[^"]+)"', img, html)
(here / "prototype-standalone.html").write_text(html)
print("bytes", len(html))
