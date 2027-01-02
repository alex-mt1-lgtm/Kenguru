"""Run the adventure screens against a local dist server with Chromium and Playwright."""

import json
import shutil
import sys

from playwright.sync_api import expect, sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4412").rstrip("/")
GEO = BASE + "/assets/geoquest/#/"
TITLE = "Куда уходит вода?"
ROUTE_KEY = "geoquest.study.baikal-v12.route"


def page_for(browser, width, user=None):
    page = browser.new_page(viewport={"width": width, "height": 768}, has_touch=width < 680)
    page.set_default_timeout(6000)
    page.route("**/api/auth.php?action=session", lambda route: route.fulfill(json={"user": user}))
    return page


def fit_page(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def choose(page, index):
    page.locator(".baikal-choice").nth(index).click()
    page.get_by_role("button", name="Проверить ответ", exact=True).click()


def move_on(page):
    page.get_by_role("button", name="Дальше", exact=True).click()


def adventure(browser, width):
    page = page_for(browser, width)
    errors = []
    page.on("pageerror", lambda error: errors.append(error.message))

    page.goto(GEO + "quests")
    shelf = page.locator(".adventure-page .adventure-card")
    expect(shelf).to_have_count(12)
    expect(shelf.first).to_be_visible()
    fit_page(page)
    assert shelf.evaluate_all("""cards => cards.every(card => {
        const ink = card.querySelector('img');
        const frame = ink.getBoundingClientRect();
        return Math.abs(frame.width / frame.height - 1.5) < .01 &&
            getComputedStyle(ink).objectFit === 'contain' &&
            getComputedStyle(ink).transform === 'none';
    })""")
    def topic(key):
        if page.locator("select.adventure-topic").is_visible():
            page.locator("select.adventure-topic").select_option(key)
        else:
            page.locator(f'.adventure-filters label:has([value="{key}"])').click()
    topic("water")
    assert 0 < page.locator(".adventure-card:visible").count() < 12
    topic("all")
    expect(page.locator(".adventure-card:visible")).to_have_count(12)
    page.get_by_text("Найти место", exact=True).click()
    expect(page.locator(".adventure-places a")).to_have_count(12)
    page.locator(".adventure-places").get_by_role("link", name="Байкал", exact=True).click()
    expect(page.get_by_role("heading", name=TITLE, exact=True)).to_be_visible()
    fit_page(page)

    page.get_by_role("button", name="Начать исследование", exact=True).click()
    expect(page.locator("geo-sheet")).to_have_attribute("data-ready", "true")
    expect(page.get_by_role("button", name="Проверить ответ", exact=True)).to_be_disabled()
    fit_page(page)
    page.get_by_role("button", name="Дневник Зайки", exact=True).click()
    expect(page.get_by_text("0 записей из 6", exact=True)).to_be_visible()
    page.get_by_role("button", name="К заданию", exact=True).click()
    page.get_by_role("button", name="Увеличить карту", exact=True).click()
    expect(page.locator(".sheet-tools output")).to_have_text("150%")
    page.get_by_role("button", name="Уменьшить карту", exact=True).click()
    expect(page.locator(".sheet-tools output")).to_have_text("100%")
    page.get_by_role("button", name="Подсказка", exact=True).click()
    expect(page.locator("#baikal-hint")).to_be_visible()

    choose(page, 1)
    expect(page.get_by_text("Пунктиром", exact=False)).to_be_visible()
    fit_page(page)
    page.reload()
    expect(page.get_by_text("Пунктиром", exact=False)).to_be_visible()
    move_on(page)
    for heading, answer in (
        ("Какой контур у Байкала?", 1),
        ("Какая пара подходит для сравнения льда в январе и апреле?", 1),
        ("Как изменился запас воды в озере за неделю?", 2),
    ):
        expect(page.get_by_role("heading", name=heading, exact=True)).to_be_visible()
        fit_page(page)
        choose(page, answer)
        move_on(page)

    expect(page.get_by_role("heading", name="Проследи путь воды", exact=True)).to_be_visible()
    fit_page(page)
    expect(page.locator(".baikal-rivers .flow-arrow")).to_have_count(7)
    expect(page.locator(".baikal-flows button")).to_have_count(3)
    if width == 320:
        page.evaluate("window.scrollTo(0, 0)")
        expect(page.locator(".baikal-rivers .lake-label")).to_be_visible()
        expect(page.locator(".short-instruction")).to_be_visible()
        assert page.locator(".baikal-actions").evaluate("el => el.getBoundingClientRect().bottom <= 695")
    assert page.locator(".baikal-flows button").evaluate_all(
        "buttons => buttons.every(b => b.offsetTop === buttons[0].offsetTop && b.offsetHeight >= 44)"
    )
    assert page.locator(".baikal-rivers").evaluate("""rivers => {
        const bounds = rivers.closest('svg').getBoundingClientRect()
        return ['.yenisei', '.angara', '.selenga text', '.flow-arrow'].every(selector =>
            [...rivers.querySelectorAll(selector)].every(node => {
                const rect = node.getBoundingClientRect()
                return rect.width >= 8 && rect.height >= 8 && rect.left >= bounds.left &&
                    rect.right <= bounds.right && rect.top >= bounds.top && rect.bottom <= bounds.bottom
            }))
    }""")
    page.get_by_role("button", name="Ангара", exact=True).click()
    expect(page.get_by_text("Выбрано 1 из 2 рек")).to_be_visible()
    page.reload()
    expect(page.get_by_text("Выбрано 1 из 2 рек")).to_be_visible()
    page.get_by_role("button", name="Убрать последнюю", exact=True).click()
    expect(page.get_by_text("Выбрано 0 из 2 рек")).to_be_visible()
    page.get_by_role("button", name="Ангара", exact=True).click()
    page.get_by_role("button", name="Енисей", exact=True).click()
    page.get_by_role("button", name="Проверить ответ", exact=True).click()
    move_on(page)

    expect(page.locator(".sheet-tools output")).to_have_text("136%")
    marker = page.get_by_role("button", name="Залив В", exact=True)
    if width >= 1366:
        marker.focus()
        marker.press("Enter")
    else:
        marker.tap()
    expect(marker).to_have_attribute("aria-pressed", "true")
    assert page.locator(".baikal-map-marker").count() == 3
    assert not page.locator("geo-sheet .baikal-overlay image").count()
    fit_page(page)
    page.get_by_role("button", name="Проверить ответ", exact=True).click()
    page.get_by_role("button", name="Открыть итог", exact=True).click()

    expect(page.get_by_role("heading", name="От Байкала до океана", exact=True)).to_be_visible()
    expect(page.locator(".baikal-score")).to_contain_text("6 из 6")
    fit_page(page)
    page.get_by_role("button", name="Открыть дневник").click()
    expect(page.locator(".baikal-entries section")).to_have_count(6)
    expect(page.get_by_text("Плотина в Иркутске", exact=True)).to_be_visible()
    fit_page(page)
    expand = page.get_by_role("button", name="Открыть карту на весь экран", exact=True)
    expand.click()
    page.wait_for_function("document.fullscreenElement || document.querySelector('.sheet-expanded')")
    expand.click()
    page.get_by_role("button", name="К итогам", exact=True).click()
    page.get_by_role("link", name="К приключениям", exact=True).click()
    expect(page.get_by_text("С первой попытки — 6 из 6", exact=True)).to_be_visible()
    page.locator('.adventure-card[href$="/ural"]').click()
    page.get_by_role("button", name="Начать исследование", exact=True).click()
    expect(page.locator(".option").first).to_be_visible()
    fit_page(page)
    assert not errors, errors
    page.close()


def legacy(browser):
    user = {"id": 22, "username": "Ученик"}
    prefix = "olympiads:geo:account:22:"
    page = page_for(browser, 1366, user)
    page.goto(GEO + "quests")
    expect(page.locator("#geo-account")).to_have_text(user["username"])
    checkpoint = {
        "schema": 1,
        "quests": {
            "baikal": {
                "step": 1, "at": "b2_v2", "completed": False,
                "flowDraft": {"at": "b2_v2", "order": ["baikal", "angara"]},
            },
        },
    }
    study = {"position": 1, "total": 6, "time": 1, "attempts": {"b1_v3": True}}
    page.evaluate(
        "entries => entries.forEach(([key, value]) => localStorage.setItem(key, value))",
        [
            [prefix + "flutter.geoquest.quests.v1", json.dumps(json.dumps(checkpoint))],
            [prefix + "geoquest.study.quest.baikal", json.dumps(study)],
        ],
    )
    page.goto(GEO + "quests")
    expect(page.get_by_text("Пройдено 1 из 6", exact=True)).to_be_visible()
    page.get_by_role("link", name="Байкал · К заданию 2").click()
    expect(page.locator(".baikal-steps")).to_have_attribute("aria-label", "Задание 2 из 6")
    expect(page.get_by_text("Выбрано 1 из 2 рек", exact=True)).to_be_visible()
    page.get_by_role("button", name="Селенга", exact=True).click()
    page.get_by_role("button", name="Проверить ответ", exact=True).click()
    expect(page.locator(".baikal-feedback")).to_contain_text("Пока неверно")
    page.get_by_role("button", name="Попробовать ещё раз", exact=True).click()
    for river in ("Ангара", "Енисей"):
        page.get_by_role("button", name=river, exact=True).click()
    page.get_by_role("button", name="Проверить ответ", exact=True).click()
    move_on(page)
    expect(page.get_by_role("heading", name="Как изменился запас воды в озере за неделю?")).to_be_visible()
    page.reload()
    expect(page.locator(".baikal-steps")).to_have_attribute("aria-label", "Задание 3 из 6")
    assert page.evaluate("key => localStorage.getItem(key) === null", ROUTE_KEY)
    assert page.evaluate("key => JSON.parse(localStorage.getItem(key)).version === 11", prefix + ROUTE_KEY)
    attempts = page.evaluate("key => JSON.parse(localStorage.getItem(key)).attempts", prefix + "geoquest.study.quest.baikal")
    assert attempts == {"b1_v3": True, "b2_v2": False}
    page.close()


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    for width in (1366, 390, 320):
        adventure(browser, width)
        print(f"Adventure screens at {width}px passed", flush=True)
    legacy(browser)
    print("Legacy checkpoint and profile-scoped results passed", flush=True)
