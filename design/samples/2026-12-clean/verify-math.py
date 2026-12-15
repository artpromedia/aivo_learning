#!/usr/bin/env python3
"""Local interactions only. Run with Python 3.10+, Playwright and Chromium.

CHROMIUM=/path/to/chromium python verify-math.py

If CHROMIUM is unset, the test uses Playwright's locally installed Chromium.
No network, authenticated session or web server is required.
"""
import os
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
SIZES = [(390, 844), (834, 1112), (1112, 834), (1440, 960), (320, 800)]
VARIANTS = ["?type=readable", "?type=round", "?calm=1", "?palette=warm"]


def require(value, explanation):
    if not value:
        raise AssertionError(explanation)


def layout(page, width):
    result = page.evaluate("""() => {
      const box = node => node.getBoundingClientRect()
      const targets = Array.from(document.querySelectorAll(
        '#sample a, #sample input, #sample button, #pad'
      )).map(box).filter(r=>r.width>0 && r.height>0)
      return {
        width:document.documentElement.scrollWidth,
        minimum:Math.min(...targets.map(r=>Math.min(r.width,r.height))),
        fold:box(document.querySelector('#review-answer')).bottom
      }
    }""")
    require(result["width"] <= width, "Page overflows horizontally")
    require(result["minimum"] >= 64, "A target is too small")
    return result["fold"]


def run_case(page, filename, width, height):
    ar = filename == "math-ar.html"
    url = (HERE / filename).as_uri()
    page.set_viewport_size(dict(width=width, height=height))
    page.goto(url)
    page.evaluate("document.fonts.ready")
    area = page.locator("#answer")
    button = lambda key: page.locator('#keypad [data-key="' + key + '"]')
    digit = lambda s: s.translate(str.maketrans("0123456789.", "٠١٢٣٤٥٦٧٨٩٫")) if ar else s
    text = lambda: area.input_value()
    active = lambda: page.evaluate("document.activeElement.id")

    fold = layout(page, width)
    if width in (390, 834, 1112, 1440):
        review = page.locator("#review-answer").bounding_box()
        require(review and review["x"] >= 0 and review["y"] >= 0
                and review["x"] + review["width"] <= width and fold <= height,
                f"{filename} Review must fit {width}x{height}, bottom is {fold:.1f}px")
    require((button("1").bounding_box()["x"] > button("2").bounding_box()["x"]) == ar,
            "Keypad does not follow the page direction")

    if width < 760:
        page.click("#line-toggle")
    point = lambda i: page.locator(f'[data-point="{i}"]')
    require(point(0).bounding_box()["x"] < point(3).bounding_box()["x"], "Math axis reversed")
    point(0).focus()
    page.keyboard.press("ArrowRight")
    page.keyboard.press("Space")
    require(point(1).get_attribute("aria-pressed") == "true", "Keyboard mark missing")
    point(2).click()
    require(point(2).get_attribute("aria-pressed") == "true", "Pointer mark missing")
    require(point(1).get_attribute("aria-pressed") == "false", "Marked two positions")
    page.click("#review-answer")
    require(page.locator("#review-value").inner_text() == point(2).get_attribute("aria-label"),
            "Review must show the chosen position, without supplying a fraction")
    page.click("#edit-answer")
    require(point(2).evaluate("b => b === document.activeElement"), "Point edit lost focus")
    button("fraction").click()
    require(text() == "□/□", "Missing fraction template")
    require(point(2).get_attribute("aria-pressed") == "false", "Stale line selection")
    for key in "1/3":
        button(key).click()
    require(text() == digit("1/3"), "Wrong keypad fraction")
    page.click("#review-answer")
    require(page.locator("#review-value").inner_text() == text(), "Review changed the value")
    page.keyboard.press("Escape")
    require(page.locator("#confirm[open]").count() == 0, "Review did not close")
    button("backspace").click()
    require(text() == digit("1/"), "Erase removed more than one digit")
    button("2").click()
    page.click("#review-answer")
    page.click("#confirm-answer")
    require(page.locator("#confirm-copy").inner_text().find("لم تُرسل" if ar else "Nothing was sent") >= 0,
            "Preview implied server submission")
    page.click("#edit-answer")
    require(active() == "answer" and text() == digit("1/2"), "Edit lost input or focus")
    area.fill("")
    for key in "−(0.5)":
        button(key).click()
    page.click("#review-answer")
    require(page.locator("#review-value").inner_text() == digit("−(0.5)"), "Expression changed")
    page.keyboard.press("Escape")
    for malformed in ["", "1/0", "1//2", "abc"]:
        area.fill(malformed)
        page.click("#review-answer")
        require(area.get_attribute("aria-invalid") == "true" and active() == "answer",
                "Malformed answer did not offer a correction")
    area.fill("")
    page.keyboard.type("2/3")
    page.keyboard.press("Enter")
    require(page.locator("#review-value").inner_text() == digit("2/3"), "Physical typing failed")
    page.keyboard.press("Escape")

    if width < 760:
        page.click("#pad-toggle")
    pad = page.locator("#pad")
    pad.scroll_into_view_if_needed()
    rect = pad.bounding_box()
    for _ in range(2):
        page.mouse.move(rect["x"] + rect["width"]/2, rect["y"] + rect["height"]/2)
        page.mouse.down()
        page.mouse.move(rect["x"] + 40, rect["y"] + 22, steps=5)
        page.mouse.up()
    ink = page.locator("#ink path")
    require(ink.count() == 2, "A stroke was lost")
    start = re.match(r"M([\d.]+) ([\d.]+)", ink.first.get_attribute("d"))
    require(start and abs(float(start[1])-320) < 3 and abs(float(start[2])-133) < 3,
            "The stylus midpoint does not match the SVG center")
    page.click("#undo-ink")
    require(ink.count() == 1, "Undo removed the wrong number of strokes")
    page.click("#try-ink")
    require(page.locator("#ink-error").inner_text() == ("تعذّرت قراءة الإجابة" if ar else "Couldn't read it"),
            "Missing explicit handwriting failure")
    page.click("#type-answer")
    require(active() == "answer" and text() == digit("2/3"), "Typed recovery lost input or focus")
    if width < 760:
        page.click("#pad-toggle")
    require(ink.count() == 1, "Switching tools removed the draft")
    layout(page, width)
    page.click("#clear-ink")
    require(ink.count() == 0, "Pad did not clear")
    for variant in VARIANTS:
        page.goto(url + variant)
        page.evaluate("document.fonts.ready")
        layout(page, width)
    print(f"PASS {filename} {width}x{height} | review bottom {fold:.1f}px | {len(VARIANTS)} display variants")


def main():
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--disable-gpu"])
        page = browser.new_page()
        page.set_default_timeout(4000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        def block(route):
            errors.append(f"External request: {route.request.url}")
            route.abort()
        page.route(re.compile("^https?://"), block)
        for filename in ["math.html", "math-ar.html"]:
            for width, height in SIZES:
                run_case(page, filename, width, height)
        page.goto((HERE / "math.html").as_uri() + "?register=teen&scene=space")
        target = urlsplit(page.locator(".exit-link").get_attribute("href"))
        require(target.path.endswith("/teen-lesson.html") and parse_qs(target.query).get("scene") == ["space"],
                "Teen return link lost context")
        require(not page.locator(".math-tutor img").is_visible(), "Teen screen still shows the robot")
        require(not errors, "\n".join(errors))
        print("PASS teen return and scene | no browser errors or external requests")
        browser.close()


if __name__ == "__main__":
    main()
