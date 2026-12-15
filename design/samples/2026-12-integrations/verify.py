"""Offline smoke checks for the D20 design samples. Requires Python Playwright and Chromium."""
import hashlib
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
PAGE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "index.html"
CALLBACK = "https://api.aivolearning.com/api/integrations/oauth/callback"
WIDTHS = [1440, 1024, 768, 390, 320]
SCREENS = ["district", "district-ar", "school", "school-ar", "teacher", "teacher-ar",
           "lesson", "family", "signin"]
PROVIDERS = ("clever", "google", "canvas", "classlink")


def check_assets():
    assert PAGE.is_file(), f"Missing review page {PAGE.name}"
    for name, sha in {
        "clever.svg": "20dd53d22f129ae048eb7e6601b64b456cf409e8adec577a529cee2b15db3635",
        "google.png": "e048546f162b43a5f3809796f88df02a8e13f07ca1280a9c1635018956e05c05",
        "google-ios.png": "d7336b22bbffc93f15f9a072e3626f03ffa6e2c5f4dc283ecf8f94927d52e26b",
    }.items():
        assert hashlib.sha256((ROOT / "assets" / name).read_bytes()).hexdigest() == sha, name


def layout(page):
    issues = page.evaluate("""() => {
      const issues = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) issues.push("page overflow");
      for (const el of document.querySelectorAll("button,select,dialog[open],article,#pages a")) {
        if (!el.offsetWidth) continue;
        if (el.scrollWidth > el.clientWidth + 2) issues.push(el.outerHTML.slice(0,90));
        if (el.matches("button,select,a") && (el.offsetHeight < 44 || el.offsetWidth < 44))
          issues.push(el.outerHTML.slice(0, 80) + " target");
      }
      for (const el of document.images) if (el.complete && !el.naturalWidth) issues.push(el.alt);
      return issues;
    }""")
    assert not issues, (page.url, page.viewport_size, issues)


def click(page, key, provider=None):
    page.click(f'[data-do="{key}"]' + (f'[data-for="{provider}"]' if provider else ""))


def district(page):
    choose = page.select_option
    assert page.locator("article").count() == 4
    for state in ["unavailable", "off", "ready", "syncing", "expired", "retry", "setup", "removed"]:
        click(page, "preview")
        for key in PROVIDERS:
            choose("#dist-" + key, state)
        click(page, "apply")
        layout(page)
        for key in PROVIDERS:
            actual = page.locator(f'[data-for="{key}"]').evaluate_all("els=>els.map(e=>e.dataset.do)")
            expected = {
                "unavailable": [], "off": ["connect"], "ready": ["sync", "test", "disconnect"],
                "syncing": ["progress", "disconnect"], "expired": ["connect", "disconnect"],
                "retry": ["sync", "test", "disconnect"], "setup": ["link", "test", "disconnect"],
                "removed": []
            }
            assert actual == expected[state], (key, state, actual)
    click(page, "preview")
    click(page, "reset")
    click(page, "connect", "canvas")
    assert page.is_disabled("[data-do=next]")
    page.check("[name=basis][value=agreement]")
    assert page.is_disabled("[data-do=next]")
    page.check("#dist-checked")
    click(page, "next")
    assert page.inner_text("#dist-uri") == CALLBACK
    assert not page.locator('input[type=text]:not([readonly]),input[type=password]').count()
    layout(page)
    click(page, "copy")
    page.wait_for_function("document.querySelector('#dist-result').textContent.length > 0")
    for result in ["uri", "account", "deny", "stop", "error"]:
        choose("#dist-return", result)
        click(page, "grant")
        if result == "uri":
            assert page.inner_text("#dist-uri") == CALLBACK
        layout(page)
        click(page, "back")
    click(page, "grant")
    click(page, "link", "canvas")
    click(page, "linked")
    click(page, "test", "canvas")
    page.keyboard.press("Escape")
    assert page.evaluate("document.activeElement.dataset.do") == "test"
    for outcome in ["failure", "complete"]:
        click(page, "sync", "canvas")
        click(page, "progress", "canvas")
        choose("#dist-outcome", outcome)
        click(page, "resolve")
    click(page, "disconnect", "canvas")
    assert any(n in page.inner_text("dialog") for n in ("30", "٣٠"))
    click(page, "cancel")
    click(page, "disconnect", "canvas")
    click(page, "remove")
    assert not page.locator("[data-for=canvas]").count()
    for mode in ["problem", "working", "empty", "missing", "failed", "denied", "error"]:
        click(page, "preview")
        choose("#dist-scenario", mode)
        click(page, "apply")
        layout(page)
        if mode == "missing":
            click(page, "disconnect", "google")
            assert not page.locator("[data-do=remove]").count()
            page.keyboard.press("Escape")
        if mode in ("denied", "error"):
            assert not page.locator("article,[data-for]").count()
    click(page, "reload")


def teacher(page, width):
    def pick(n):
        if width > 740:
            page.click(f'[data-review-item="{n}"]')
        else:
            page.select_option("#review-item", str(n))
    for state in ["readonly", "denied", "disconnected", "empty", "delayed", "unavailable", "ready"]:
        page.select_option("#review-state", state)
        if state in ("denied", "readonly"):
            assert not page.locator("[data-review-action]").count()
        page.click("[data-review-tab=class]")
        layout(page)
        page.click("[data-review-tab=review]")
        layout(page)
    pick(0)
    page.click("[data-review-action=confirm]")
    page.click("[data-review-save]")
    assert page.locator("[data-review-receipt]").count()
    page.click("[data-review-action=revise]")
    page.click("[data-review-action=change]")
    page.select_option("#review-objective", "place")
    page.click("[data-review-save]")
    pick(1)
    page.click("[data-review-action=practice]")
    page.click("[data-review-save]")
    pick(2)
    assert not page.locator("[data-review-action=confirm]").count()
    page.click("[data-review-action=ignore]")
    page.click("[data-review-save]")


def others(page, scene):
    if scene == "lesson":
        for support in ["grade", "short", "symbols", "none"]:
            page.select_option("#lesson-reading", support)
            for grade in ["g35", "prek2", "g68", "g912"]:
                page.select_option("#lesson-grade", grade)
                page.select_option("#lesson-style", "cvi" if grade == "prek2" else "standard")
                cue = page.locator("[data-lesson=why]")
                assert cue.bounding_box()["height"] >= (72 if grade == "prek2" else 64)
                cue.click()
                layout(page)
                page.keyboard.press("Escape")
        page.select_option("#lesson-source", "practice")
        assert "class" not in page.inner_text(".lesson-cue").lower()
    if scene == "family":
        for source in ["google", "canvas", "roster"]:
            page.select_option("#access-source", source)
            for state in ["connected", "delayed", "stopped", "unavailable"]:
                page.select_option("#access-notice", state)
                layout(page)
        assert "September" not in page.inner_text(".access-stage")
    if scene == "signin":
        for audience in ["adult", "learner", "youngest"]:
            page.select_option("#access-audience", audience)
            for device in ["web", "ios"]:
                page.select_option("#access-device", device)
                for provider in ["google", "clever"]:
                    b = page.locator(f"[data-access-method={provider}]")
                    assert b.bounding_box()["height"] >= {"adult":44, "learner":64, "youngest":72}[audience]
                    assert b.locator("img").evaluate("async img => {await img.decode();return img.naturalWidth > 0}")
                    b.click()
                    page.click("[data-access-back]")
                layout(page)


def run():
    check_assets()
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        page = browser.new_page(offline=True, reduced_motion="reduce")
        page.set_default_timeout(3500)
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
        page.on("requestfailed", lambda req: errors.append(req.url[:140]))
        for width in WIDTHS:
            page.set_viewport_size({"width": width, "height": 860})
            for scene in SCREENS:
                page.goto("about:blank")
                page.goto(PAGE.as_uri() + "#" + scene)
                page.evaluate("document.fonts.ready")
                assert page.locator("html").get_attribute("dir") == ("rtl" if scene.endswith("-ar") else "ltr")
                layout(page)
                if scene.startswith("district"):
                    district(page)
                elif scene.startswith("school"):
                    assert not page.locator("[data-for]").count()
                elif scene.startswith("teacher"):
                    teacher(page, width)
                else:
                    others(page, scene)
                assert not errors, errors
            print(f"{width}px passed", flush=True)
        browser.close()
    print(f"{len(WIDTHS) * len(SCREENS)} screen and width checks passed, including interactions")


if __name__ == "__main__":
    run()
