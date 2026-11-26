#!/usr/bin/env python3
"""
Compose AIVO store screenshots from real screen captures.

Put raw captures in captures/phone/ (iPhone) and captures/tablet/ (iPad),
named as in shots.json. A size may set "captures" to read another folder;
the Google Play sizes read captures/android-phone/ and captures/android-tablet/
so Android captures never stand in for iOS slots (or the reverse).
Then run:

    pip install playwright pillow && python -m playwright install chromium
    python compose.py              # framed screenshots for every size in shots.json
    python compose.py --feature    # also the Google Play feature graphic (1024 x 500)

Output goes to out/<size-key>/<id>.png at the exact pixel size each store
requires, as RGB PNGs with no transparency (App Store Connect rejects alpha).
A missing capture produces a red-labelled PREVIEW frame in out/_preview/ and
is never written to the upload folders.
"""
import argparse
import asyncio
import json
import shutil
import sys
from pathlib import Path

from PIL import Image
from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent


async def render(page, html: Path, w: int, h: int, frame: dict | None, out: Path) -> None:
    await page.set_viewport_size({"width": w, "height": h})
    if frame is not None:
        await page.add_init_script("window.FRAME = %s;" % json.dumps(frame))
    await page.goto(html.as_uri(), wait_until="load")
    await page.evaluate("document.fonts.ready")
    await page.wait_for_timeout(250)
    tmp = out.with_suffix(".tmp.png")
    await page.screenshot(path=str(tmp), clip={"x": 0, "y": 0, "width": w, "height": h})
    img = Image.open(tmp).convert("RGB")
    if img.size != (w, h):
        img = img.resize((w, h), Image.LANCZOS)
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "PNG", optimize=True)
    tmp.unlink()


async def main(args) -> int:
    spec = json.loads((HERE / "shots.json").read_text())
    shots = spec["shots"]
    if args.only:
        shots = [s for s in shots if s["id"] in args.only.split(",")]
    out_root = HERE / "out"
    if not args.only:
        for stale in [s["key"] for s in spec["sizes"]] + ["_preview"]:
            shutil.rmtree(out_root / stale, ignore_errors=True)
    written, previews = 0, 0
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for size in spec["sizes"]:
            for shot in shots:
                cap_dir = size.get("captures", size["layout"])
                cap = HERE / "captures" / cap_dir / shot["capture"]
                frame = {
                    "w": size["w"], "h": size["h"], "layout": size["layout"],
                    "title": shot["title"], "subtitle": shot["subtitle"], "screen": shot["screen"],
                    "file": f"captures/{cap_dir}/{shot['capture']}",
                    "capture": cap.as_uri() if cap.exists() else None,
                }
                if cap.exists():
                    out = out_root / size["key"] / f"{shot['id']}.png"
                    written += 1
                else:
                    if not args.previews:
                        continue
                    out = out_root / "_preview" / size["key"] / f"{shot['id']}-PREVIEW.png"
                    previews += 1
                page = await browser.new_page(device_scale_factor=1)
                await render(page, HERE / "frame.html", size["w"], size["h"], frame, out)
                await page.close()
        if args.feature:
            page = await browser.new_page(device_scale_factor=1)
            await render(page, HERE / "feature-graphic.html", 1024, 500, None, out_root / "play-feature-graphic-1024x500.png")
            await page.close()
        await browser.close()
    print(f"framed screenshots: {written}  previews: {previews}  -> {out_root}")
    if written == 0 and not args.previews:
        print("No captures found. Add files to captures/phone and captures/tablet (see shots.json).", file=sys.stderr)
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--feature", action="store_true", help="also render the Play feature graphic")
    ap.add_argument("--previews", action="store_true", help="render PREVIEW frames for missing captures")
    ap.add_argument("--only", help="comma-separated shot ids, e.g. 01,03")
    sys.exit(asyncio.run(main(ap.parse_args())))
