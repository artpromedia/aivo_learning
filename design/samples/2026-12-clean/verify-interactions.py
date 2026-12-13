#!/usr/bin/env python3
"""Exercise offline examples with Playwright and Chromium.

    CHROMIUM=/path/to/chromium python verify-interactions.py --report interactions.json

Omit CHROMIUM to use Playwright's bundled browser. No server or test data required.
"""
import argparse
import json
import os
from pathlib import Path
import sys
from urllib.parse import urlsplit

from playwright.sync_api import Error, expect, sync_playwright

ROOT = Path(__file__).resolve().parent
VIEWS = ((390, 844), (834, 1112), (1112, 834), (1440, 960))
expect.set_options(timeout=2500)


def visit(page, name):
    page.goto((ROOT / f"{name}.html").as_uri())
    expect(page.locator("#sample")).to_be_visible()


def at(page, name):
    if Path(urlsplit(page.url).path).name != name + ".html":
        raise AssertionError(f"Expected {name}.html after navigation, found {page.url}")
    expect(page.locator("#sample")).to_be_visible()


def escape(page, trigger, dialog):
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()
    expect(trigger).to_be_focused()


def support(page, kind):
    trigger = page.locator(f"#sample [data-help={kind}]")
    trigger.press("Enter")
    dialog = page.locator("#aid")
    expect(dialog).to_be_visible()
    expect(dialog.locator("form button")).to_be_focused()
    expect(dialog.locator("#aid-p")).not_to_be_empty()
    if kind == "talk":
        options = dialog.locator("[data-say]")
        expect(options).to_have_count(4)
        for word in options.all():
            page.keyboard.press("Tab")
            expect(word).to_be_focused()
            page.keyboard.press("Space")
            expect(dialog.locator("#aid-out")).to_have_text(word.inner_text())
    else:
        expect(dialog.locator("#aid-picks")).to_be_hidden()
        if kind == "adult":
            expect(dialog.locator("#aid-out")).not_to_be_empty()
    escape(page, trigger, dialog)


def home(page):
    visit(page, "home")
    for key, title in (("plan", "My plan"), ("tutors", "Tutors"), ("work", "My work")):
        trigger = page.locator(f"[data-panel={key}]")
        trigger.press("Enter")
        expect(page.locator("#pop-title")).to_have_text(title)
        expect(page.locator("#pop-body")).not_to_be_empty()
        expect(page.locator("#pop form button")).to_be_focused()
        escape(page, trigger, page.locator("#pop"))
    for kind in ("calm", "adult", "talk"):
        support(page, kind)
    for key, value in (("type", "readable"), ("calm", "1")):
        page.locator("[data-panel=display]").click()
        page.locator(f'#pop-body a[href*="{key}={value}"]').click()
        expect(page.locator("html")).to_have_attribute("data-" + key, value)
    page.locator("[data-panel=plan]").click()
    page.locator("#pop-body a").click()
    at(page, "lesson")
    expect(page.locator("html")).to_have_attribute("data-type", "readable")
    expect(page.locator("html")).to_have_attribute("data-calm", "1")


def mark(page, scope, arabic=False):
    """Use the same keyboard and pointer checks in a document or embedded lesson."""
    points = scope.locator("[data-point]")
    review = scope.locator("#review-point")
    dialog = scope.locator("#pop")
    picked = scope.locator("#picked")
    expect(points).to_have_count(4)
    review.click()
    expect(dialog).to_be_hidden()
    expect(points.first).to_be_focused()
    expect(picked).to_have_text("اختر علامة أولاً." if arabic else "Choose a mark first.")
    page.keyboard.press("Tab")
    expect(points.nth(1)).to_be_focused()
    page.keyboard.press("Space")
    expect(points.nth(1)).to_have_attribute("aria-pressed", "true")
    review.press("Enter")
    expect(dialog).to_be_visible()
    expect(dialog.locator("form button")).to_be_focused()
    expect(dialog).to_contain_text(points.nth(1).get_attribute("aria-label"))
    escape(page, review, dialog)
    review.press("Space")
    page.keyboard.press("Tab")
    expect(scope.locator("#edit-mark")).to_be_focused()
    page.keyboard.press("Enter")
    expect(points.nth(1)).to_be_focused()
    points.nth(2).click()
    expect(points.nth(1)).to_have_attribute("aria-pressed", "false")
    expect(scope.locator('[data-point][aria-pressed="true"]')).to_have_count(1)
    review.click()
    scope.locator("#keep-mark").click()
    expect(dialog).to_be_hidden()
    expect(picked).to_contain_text("محفوظة في هذه الصفحة" if arabic else "Kept on this page")
    expect(picked).to_contain_text(points.nth(2).get_attribute("aria-label"))


def lesson(page, arabic=False):
    suffix = "-ar" if arabic else ""
    visit(page, "home" + suffix)
    if arabic:
        support(page, "talk")
    page.locator("#start").click()
    at(page, "lesson" + suffix)
    expect(page.locator("html")).to_have_css("direction", "rtl" if arabic else "ltr")
    toggle = page.locator("#beat-toggle")
    if page.viewport_size["width"] == 390:
        expect(page.locator("#beats")).to_be_hidden()
        toggle.press("Enter")
        expect(toggle).to_have_attribute("aria-expanded", "true")
    expect(page.locator("#beats li:visible")).to_have_count(6)
    if toggle.is_visible():
        toggle.press("Space")
        expect(page.locator("#beats")).to_be_hidden()
    mark(page, page, arabic)
    support(page, "break")
    expect(page.locator('[data-point="2"]')).to_have_attribute("aria-pressed", "true")
    page.locator(".exit-link").click()
    at(page, "home" + suffix)


def teen(page):
    visit(page, "teen")
    for key, title in (("space", "City forms"), ("sound", "Sound lab")):
        page.locator("button[data-scene]").click()
        expect(page.locator("body")).to_have_attribute("data-scene-mode", key)
        page.locator("#start").click()
        at(page, "teen-lesson")
        expect(page.locator(".activity-topic")).to_contain_text(title)
        page.locator(".exit-link").click()
        at(page, "teen")
        expect(page.locator("button[data-scene]")).to_have_text(title)


def communication(page):
    visit(page, "aac")
    for key in ("talk", "break", "adult"):
        support(page, key)
    page.locator("#start").press("Enter")
    at(page, "lesson")


def disclosures(page):
    groups = page.locator("#sample details")
    if groups.count() == 0:
        raise AssertionError("Expected at least one disclosure")
    for item in groups.all():
        summary = item.locator("summary")
        summary.press("Enter")
        expect(item).to_have_js_property("open", True)
        expect(item.locator(":scope > :not(summary)").first).to_be_visible()
        summary.press("Space")
        expect(item).to_have_js_property("open", False)


def decision(page, slug):
    visit(page, slug)
    if slug != "teacher":
        disclosures(page)
    approve = page.locator("[data-ad=approve]")
    approve.click()
    expect(page.locator(".ad-confirm h3")).to_be_focused()
    page.locator(".ad-confirm [data-ad=back]").click()
    expect(approve).to_be_focused()
    for choice, result in (("approve", "Approval preview"), ("decline", "Decline preview")):
        page.locator(f"[data-ad={choice}]").click()
        prompt = page.locator(".ad-confirmtext")
        expect(prompt).to_be_visible()
        if choice == "approve":
            expect(prompt).to_have_text(prompt.get_attribute("data-approve"))
        else:
            expect(prompt).to_contain_text("Decline")
        page.locator("[data-ad=final]").click()
        heading = page.locator(".ad-decided h3")
        expect(heading).to_have_text(result)
        expect(heading).to_be_focused()
        page.locator(".ad-decided [data-ad=back]").click()
        expect(approve).to_be_focused()
        expect(heading).to_be_hidden()


def roster(page, slug):
    visit(page, slug)
    rows = page.locator("#roster-table tbody tr:not(.ad-tstate):visible")
    state = page.locator("#ad-state")
    restore = page.locator("[data-ad=restore]")
    for key, message in (("empty","No roster"), ("error","load this roster"),
                         ("loading","Loading"), ("offline","Reconnect")):
        state.select_option(key)
        expect(rows).to_have_count(0)
        expect(page.locator(".ad-empty")).to_contain_text(message)
        restore.click()
        expect(rows).to_have_count(3)
        expect(state).to_have_value("ready")
    submit = page.locator("#ad-form [type=submit]")
    reset = page.locator("#ad-form [type=reset]")
    if slug == "school":
        search = page.locator("[data-filter]")
        search.fill("Unknown")
        expect(rows).to_have_count(1)
        expect(rows.first).to_contain_text("Unknown")
        search.fill("none found")
        expect(rows).to_have_count(0)
        restore.click()
        expect(search).to_have_value("")
        page.locator("[name=dir]").select_option("desc")
        submit.click()
        expect(rows.first).to_contain_text("Unknown")
        reset.click()
        expect(rows.first).to_contain_text("Assigned learner")
    else:
        days = page.locator("#days")
        days.fill("91")
        submit.click()
        expect(days).to_have_js_property("value", "91")
        expect(page.locator("#days:invalid")).to_have_count(1)
        days.fill("14")
        submit.click()
        expect(page.locator("#ad-form [role=status]")).to_contain_text("14 days")
        reset.click()
        expect(days).to_have_value("30")


def operator(page):
    visit(page, "operator")
    disclosures(page)
    page.get_by_role("link", name="Review case B").click()
    at(page, "operator-detail")
    disclosures(page)
    page.get_by_role("link", name="Back to cases").click()
    at(page, "operator")
    expect(page.locator("#cases")).to_be_in_viewport()


def therapist(page):
    visit(page, "therapist")
    disclosures(page)
    page.get_by_role("link", name="View progress").click()
    at(page, "therapist-progress")
    disclosures(page)


def marketing(page):
    visit(page, "marketing")
    page.get_by_role("link", name="Try a lesson").click()
    expect(page.locator("iframe")).to_be_in_viewport()
    mark(page, page.frame_locator("iframe"))
    at(page, "marketing")
    disclosures(page)
    page.get_by_role("link", name="Open full page").click()
    at(page, "lesson")
    expect(page.locator('[data-point][aria-pressed="true"]')).to_have_count(0)
    visit(page, "families")
    disclosures(page)
    page.get_by_role("link", name="See pricing").click()
    at(page, "pricing")
    disclosures(page)


def email(page):
    visit(page, "email")
    page.get_by_role("link", name="Open family workspace").click()
    at(page, "parent")


def catalog(page):
    visit(page, "index")
    options = page.locator("[data-option]")
    previews = page.locator(".mobile-view")
    expect(options).to_have_count(5)
    expect(previews).to_have_count(2)
    variants = (("lesson.html", "lesson.html?path=full"),
                ("home.html", "home.html?palette=warm"),
                ("home.html", "home.html?type=round"),
                ("parent.html", "parent.html?action=violet"),
                ("home.html?calm=1", "home.html?type=readable"))
    for i, hrefs in enumerate(variants):
        options.nth(i).press("Enter")
        expect(page.locator('[data-option][aria-pressed="true"]')).to_have_count(1)
        expect(options.nth(i)).to_have_attribute("aria-pressed", "true")
        for link, href in zip(previews.all(), hrefs):
            expect(link).to_have_attribute("href", href)
            picture = link.locator("img")
            picture.evaluate("img => img.decode()")
            expect(picture).to_have_js_property("naturalWidth", 390)
            expect(picture).to_have_js_property("naturalHeight", 844)
    previews.nth(1).click()
    at(page, "home")
    expect(page.locator("html")).to_have_attribute("data-type", "readable")


def cases():
    yield "Review catalog", catalog, ()
    yield "Home and support", home, ()
    yield "Lesson", lesson, ()
    yield "Arabic lesson", lesson, (True,)
    yield "Teen scenes", teen, ()
    yield "Talk board", communication, ()
    for slug in ("parent", "parent-progress", "teacher", "teacher-progress"):
        yield slug, decision, (slug,)
    for slug in ("school", "district"):
        yield slug, roster, (slug,)
    for check in (operator, therapist, marketing, email):
        yield check.__name__, check, ()


def run_case(browser, width, height, name, check, args):
    errors = []
    context = browser.new_context(viewport={"width": width, "height": height},
                                  offline=True, service_workers="block")

    def local(route):
        if urlsplit(route.request.url).scheme in {"file", "about", "blob", "data"}:
            route.continue_()
        else:
            errors.append("Blocked external request")
            route.abort()

    context.route("**/*", local)
    page = context.new_page()
    page.set_default_timeout(3500)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("requestfailed", lambda req: errors.append("Failed request " + Path(urlsplit(req.url).path).name))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    try:
        check(page, *args)
    except (AssertionError, Error) as exc:
        errors.append(str(exc)[:700])
    finally:
        context.close()
    print(width, name, "FAIL" if errors else "PASS", *errors, flush=True)
    return dict(width=width, height=height, case=name, errors=errors)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", type=Path)
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--disable-gpu"])
        try:
            tests = [run_case(browser, w, h, *case) for w, h in VIEWS for case in cases()]
            failed = sum(bool(test["errors"]) for test in tests)
            summary = dict(passed=len(tests) - failed, failed=failed)
            report = dict(browser="Chromium " + browser.version, summary=summary, tests=tests)
        finally:
            browser.close()
    if args.report:
        args.report.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
    print(json.dumps(summary))
    return int(bool(failed))


if __name__ == "__main__":
    sys.exit(main())
