"""Exercise first answers, replay, catalogue navigation and the read-only sample."""
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:4412").rstrip("/")
site = base + "/assets/geoquest/#/"

def visit(page, route, selector):
    page.goto(site+route)
    page.locator(selector).first.wait_for()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), route

def journal(page):
    profile = "()=>JSON.stringify(Object.entries(localStorage).sort())"
    visit(page, "journal/map", ".log-destinations")
    expect(page.locator(".log-pin:visible")).to_have_count(4)
    initial = page.evaluate(profile)
    page.get_by_text("Посмотреть пример", exact=False).click()
    expect(page.locator(".log-pin:visible")).to_have_count(5)
    page.locator('[data-flag="isl"]').click()
    expect(page.locator(".log-nation")).to_have_text("Исландия")
    page.locator("[data-flip]").click()
    expect(page.locator(".log-letter")).to_be_visible()
    page.locator('.log-tabs a').nth(1).click()
    expect(page.locator(".log-seals strong")).to_have_count(6)
    expect(page.locator(".log-panel .gq-meter")).to_have_text("5 из 6")
    page.locator('.log-tabs a').nth(2).click()
    page.locator('[data-preview="cook"]').click()
    page.locator('.log-dialog [data-step="1"]').click()
    expect(page.locator(".log-dialog")).to_be_visible()
    assert page.url.endswith("journal/voyages/example")
    page.keyboard.press("Escape")
    page.locator('[data-filter="active"]').click()
    page.locator('[data-preview="nansen"]').click()
    expect(page.locator(".log-dialog strong")).to_contain_text("Глава 4 из 6")
    page.locator('.log-dialog [data-chapter="4"]').click()
    expect(page.locator(".log-dialog strong")).to_contain_text("Глава 5 из 6")
    page.keyboard.press("Escape")
    page.locator('.log-tabs a').nth(3).click()
    page.locator('[data-filter="pending"]').click()
    expect(page.locator(".log-album button")).to_have_count(1)
    page.get_by_text("Выйти из примера", exact=False).click()
    expect(page.locator(".log-selector h2")).to_have_text("В альбоме 0 из 4 открыток")
    assert initial == page.evaluate(profile), "Example changed the profile"

def trials(page):
    visit(page, "trials", ".trial-doors")
    page.locator(".trial-doors a").first.click()
    page.locator(".trial-teaser .gq-action").click()
    for i in range(10):
        expect(page.locator(".gq-meter")).to_contain_text(f"Вопрос {i+1} из 10")
        page.wait_for_function("!document.querySelector('geo-session').busy")
        q = page.locator("geo-session").evaluate("el=>el.q")
        choice = next(o["id"] for o in q["options"] if (o["id"] == q["answerId"]) == (i != 2))
        expect(page.locator('[data-act="check"]')).to_be_disabled()
        if i % 2 and page.locator('[data-act="map-mode"]').count():
            page.locator('[data-act="map-mode"][data-value="memory"]').click()
        target = page.locator(f'[data-act="pin"][data-value="{choice}"]:visible').first
        target.focus()
        page.keyboard.press("Enter")
        expect(page.locator('[data-act="check"]')).to_be_enabled()
        page.locator('[data-act="check"]').click()
        expect(page.locator(".trial-feedback")).to_be_visible()
        page.locator('[data-act="next"]').click()
    expect(page.locator(".trial-first h2")).to_have_text("9 из 10")
    expect(page.locator("[data-recap]")).to_have_count(1)
    page.locator('[data-filter="all"]').click()
    expect(page.locator("[data-recap]")).to_have_count(10)
    page.locator('[data-act="practice"]').click()
    expect(page.locator(".gq-meter")).to_contain_text("Вопрос 1 из 1")
    page.locator(".trial-list button").first.click()
    page.locator('[data-act="check"]').click()
    page.locator('[data-act="next"]').click()
    expect(page.locator(".trial-first p")).to_contain_text("При повторе")
    page.reload()
    expect(page.locator(".trial-first h2")).to_have_text("9 из 10")
    expect(page.locator("[data-recap]")).to_have_count(1)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1366,390,320):
        errors=[]
        page=browser.new_page(viewport={"width":width,"height":768})
        page.route("**/api/auth.php*",lambda route:route.fulfill(json={"user":None}))
        page.on("pageerror", lambda error:errors.append(error.message))
        page.set_default_timeout(9000)
        journal(page)
        trials(page)
        assert not errors,errors
        print(width,"journal, review and replay passed",flush=True)
        page.close()
    browser.close()
