"""Offline visual contract for I1. Reads local HTML only and writes no images."""
import base64
from hashlib import sha256
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

page_path = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).with_name("index.html").resolve()
assert page_path.is_file(), "Missing store sample"
formats = {"iphone": 8, "android": 8, "ipad": 6, "tablet": 6, "feature": 1, "arabic": 1}
poses = ["wave", "reading", "quiet", "presenting", "listening", "hint", "well-done"]
art = Path(__file__).resolve().parent.parent / "2026-12-clean" / "cloud-coach"
logo = "d03b0d6b6eaf5b2524276a7647c3675287c92e23e34a940f2702713f71dd4031"
inspect = """async ([format, n]) => {
  const q = s => document.querySelector(s);
  const f = q(".frame"), well = q(".well"), rtl = format === "arabic", feature = format === "feature";
  await Promise.all([...document.images].map(img => img.decode()));
  await document.fonts.ready;
  const rect = el => el.getBoundingClientRect();
  const bounds = rect(f);
  const check = (value, why) => { if (!value) throw Error([innerWidth, format, n+1, why].join(" ")); };
  const style = el => getComputedStyle(el);
  check(document.documentElement.scrollWidth <= innerWidth, "page overflow");
  check(Math.abs(bounds.height * formats[format][1]/formats[format][2] - bounds.width) < 1, "artboard ratio");
  check(getComputedStyle(f).backgroundColor === "rgb(249, 248, 254)", "canvas");
  check(f.dir === (rtl ? "rtl" : "ltr") && (rtl === (f.lang === "ar")), "direction");
  check(document.fonts.check(rtl ? '700 16px Arabic' : '700 16px Inter'), "font");
  check([...f.querySelectorAll("*")].filter(el => style(el).color === "rgb(99, 49, 200)").length === (n===7?0:1), "accent");
  check(!/14 AI|diagnos|medical|therapy|focus|virtual brain/i.test(f.innerText), "excluded wording");
  check((/AI tutor/.test(f.innerText)) === (n===5), "homework only");
  check(!f.querySelector("svg,canvas,video,button,input,iframe") && !f.querySelector("img:not(.brand,.coach)"), "screen substitute");
  check(q("#archive").src.startsWith("data:image/jpeg;base64,") && q("#archive").naturalWidth <= 480, "archive");
  check(!!well !== feature, "capture reserved");
  if (well) {
    check(Math.abs(rect(well).width * bounds.height / bounds.width - rect(well).height) < 1, "well distortion");
    check(!well.querySelector("img") && style(well).backgroundColor === "rgb(255, 255, 255)", "empty white placeholder");
  }
  if (n===7) check(!q(".coach") && !q(".copy h3") && !/profile/i.test(f.innerText), "hold");
  else {
    check((rect(q(".brand")).left > rect(q(".coach")).left) === rtl || ["ipad","tablet"].includes(format), "logo and coach");
    check(q(".copy h3") && (feature || q(".copy p")), "caption");
    check(style(q(".brand")).transform === "none" && style(q(".coach")).transform === "none", "original artwork");
  }
  for (const el of f.querySelectorAll("*")) {
    const r = rect(el);
    check(r.left >= bounds.left-1 && r.top >= bounds.top-1 && r.bottom <= bounds.bottom+1 && r.right <= bounds.right+1 && el.scrollWidth <= el.clientWidth+1, "overflow " + el.className);
  }
  const parts = [...f.children].map(rect);
  parts.forEach((a,i)=> parts.slice(i+1).forEach(b=>check(
    Math.min(a.right,b.right)-Math.max(a.left,b.left)<=1 ||
    Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)<=1, "overlap")));
  return [q(".brand").src, q(".coach")?.getAttribute("src"), q("#archive").src.slice(-64)];
}"""

with sync_playwright() as api:
    browser = api.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
    page = browser.new_page(offline=True)
    errors, external, previous = [], [], set()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: external.append(r.url) if r.url.startswith(("http:", "https:")) else None)
    page.goto(page_path.as_uri())
    checked = 0
    for width in (1440, 1024, 768, 390):
        page.set_viewport_size({"width": width, "height": 900})
        for name, count in formats.items():
            page.locator(f'#formats [data-format="{name}"]').click()
            assert page.locator("#topics button").count() == count
            page.evaluate("show(0)")
            for pos in range(count):
                if pos:
                    page.keyboard.press("ArrowRight")
                assert page.locator("#topics button").nth(pos).get_attribute("aria-pressed") == "true"
                brand, source, archive = page.evaluate(inspect, [name, pos])
                if name != "arabic":
                    previous.add(archive)
                assert sha256(base64.b64decode(brand.split(",")[1])).hexdigest() == logo
                if pos != 7:
                    pose = "presenting" if name == "feature" else poses[pos]
                    expected = (art / (pose + ".svg")).read_bytes()
                    if source.startswith("data:"):
                        assert base64.b64decode(source.split(",")[1]) == expected
                    else:
                        assert (page_path.parent / source).read_bytes() == expected
                checked += 1
    page.set_viewport_size({"width": 1600, "height": 960})
    page.locator('#formats button[data-format="feature"]').click()
    page.locator("#mode").click()
    assert page.locator(".old").is_hidden()
    area = page.locator(".frame").bounding_box()
    assert area["width"] == 1024 and area["height"] == 500, area
    page.locator("#mode").click()
    page.locator("#choices").click()
    assert page.locator("dialog li").count() == 6
    page.keyboard.press("Escape")
    assert page.locator("dialog").is_hidden() and len(previous) == 29
    assert not errors and not external, (errors, external)
    browser.close()
    print(f"Passed {checked} panel views, 29 archives, exact 1024 × 500 graphic and 6 review choices offline.")
