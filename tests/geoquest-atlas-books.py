"""Exercise the live atlas and book-map readers against the local static site."""

import os
from math import isclose
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

BASE = os.getenv("GEOQUEST_URL", "http://127.0.0.1:4412/assets/geoquest/")
CAPTURE = os.getenv("GEOQUEST_ATLAS_CAPTURE")
expect.set_options(timeout=15000)
ROUTES = {
    28: ("atlas", "world-atlas[data-guide-view='nile']"),
    29: ("atlas/globe/danube", "world-atlas[data-guide-view='danube']"),
    30: ("atlas/globe/africa", "world-atlas[data-guide-view='africa']"),
    31: ("atlas/globe/andes", "world-atlas[data-guide-view='andes']"),
    32: ("atlas/globe/tokyo", "world-atlas[data-guide-view='tokyo']"),
    33: ("atlas/books", ".folio-library-v12"),
    34: ("atlas/books/narnia", "folio-reader[data-id='narnia'][data-state='']"),
    35: ("atlas/books/narnia/cair-paravel", "folio-reader[data-state='cair-paravel']"),
    36: ("atlas/books/narnia/compare", "folio-reader[data-state='compare']"),
    37: ("atlas/books/ankh_morpork", "folio-reader[data-tab='bridges']"),
    38: ("atlas/books/ankh_morpork/water-bridge", "folio-reader[data-state='water-bridge']"),
    39: ("atlas/books/echo_city", "folio-reader[data-id='echo_city'][data-tab='art']"),
}


def load(page, number):
    route, selector = ROUTES[number]
    page.goto(BASE + "#/" + route, wait_until="domcontentloaded")
    expect(page.locator(selector)).to_be_visible()
    if number <= 32:
        page.wait_for_function("document.querySelector('world-atlas')?.view && document.querySelector('world-atlas')?.geo")
        if number == 32:
            expect(page.locator(".wa-place-card")).to_contain_text("Токио")
    return page.locator(selector)


def verify_navigation(page):
    view = load(page, 28)
    water = view.get_by_role("switch", name="Реки и озёра")
    expect(water).to_have_attribute("aria-checked", "true")
    water.click()
    expect(water).to_have_attribute("aria-checked", "false")
    view.get_by_role("button", name="Сбросить слои").click()
    expect(water).to_have_attribute("aria-checked", "true")
    expect(view.get_by_role("list", name="Высоты на карте")).to_contain_text("1 134 м")
    view.locator(".wa-guide-task summary").click()
    expect(view.locator(".wa-guide-task details p")).to_contain_text("1 134 м")

    search = view.get_by_role("searchbox", name="Страна или столица")
    search.fill("Токио")
    search.press("Enter")
    expect(view.locator(".wa-place-card")).to_contain_text("Столица Японии")
    expect(view.locator(".wa-guide-task")).to_contain_text("Какой океан")
    expect(view.locator(".wa-tokyo-inset")).to_be_visible()
    view.get_by_role("button", name="Справка о Японии").click()
    expect(page.locator("geo-guide > aside")).to_contain_text("Отметить как изученную")
    page.locator("select[data-country]").select_option("fra")
    expect(search).to_have_value("Франция")
    expect(view.locator(".wa-place-head h2")).to_have_text("Франция")
    expect(page.locator(".nation-head h2")).to_have_text("Франция")
    expect(view).to_have_attribute("country", "fra")
    page.wait_for_function("""() => [...document.querySelectorAll('.wa-place-head img,.nation-head img')]
        .filter(img => img.complete && img.naturalWidth > 0).length === 2""")
    assert page.url.endswith('/atlas/globe/fra')

    view = load(page, 31)
    expect(view.locator(".wa-map-pair canvas")).to_have_count(2)
    scales = view.locator(".wa-map-pair .wa-scale > span:first-child")
    assert scales.all_text_contents() == ["200 км", "200 км"]
    before = view.evaluate("(el) => ({...el.state})")
    view.get_by_role("button", name="Приблизить обе карты").click()
    page.wait_for_function("document.querySelector('world-atlas').state.zoom > 40")
    after = view.evaluate("(el) => ({...el.state})")
    assert after["zoom"] > before["zoom"] and isclose(before["lon"], after["lon"])
    sizes = view.locator(".wa-map-pair .wa-scale i").evaluate_all("(items) => items.map(i => i.style.width)")
    assert sizes[0] == sizes[1]
    view.locator(".wa-compare-canvas").press("ArrowRight")
    assert view.evaluate("(el) => el.state.lon") > after["lon"]
    view.get_by_role("button", name="Завершить сравнение").click()
    expect(view.locator(".wa-second")).to_be_hidden()
    view.get_by_role("button", name="Биомы").click()
    expect(view.locator(".wa-guide-climate")).to_contain_text("Наземные биомы")

    load(page, 33)
    expect(page.locator(".folio-library-card")).to_have_count(7)
    previews = page.locator(".folio-library-cover :is(img, image)")
    expect(previews).to_have_count(7)
    for preview in previews.all():
        src = preview.get_attribute("href") or preview.get_attribute("src")
        assert src.startswith("editorial/book-") and src.endswith(".webp"), src
    page.evaluate("""async () => Promise.all([...document.querySelectorAll('.folio-library-cover :is(img, image)')].map(el => {
        const img = new Image();
        img.src = el.getAttribute('href') || el.getAttribute('src');
        return img.decode();
    }))""")
    expect(page.locator(".folio-library-card").nth(2).locator("svg")).to_contain_text("Эфлара")
    page.get_by_role("link", name="Нарния и соседние страны", exact=False).first.click()
    view = page.locator("folio-reader")
    expect(view.get_by_role("heading", name="Указатель")).to_be_visible()
    view.get_by_role("searchbox", name="Найти место").fill("Кэр")
    view.get_by_role("button", name="Кэр-Паравел").click()
    expect(view.locator(".folio-reader-percent")).to_have_text("152%")
    expect(view.locator(".folio-reader-mini")).to_be_visible()
    view.get_by_role("button", name="Сравнить с книжной картой").click()
    expect(view.locator(".folio-compare-pair svg")).to_have_count(2)
    view.get_by_role("button", name="Все 18 мест").click()
    dictionary = view.locator("dialog")
    expect(dictionary).to_be_visible()
    dictionary.get_by_role("searchbox").fill("great river")
    dictionary.get_by_role("button", name="Великая река Great River").click()
    expect(dictionary).to_be_hidden()
    expect(view.get_by_role("heading", name="Great River")).to_be_visible()
    view.get_by_role("button", name="Подписи").click()
    expect(view.get_by_role("button", name="Подписи")).to_have_attribute("aria-pressed", "false")
    view.get_by_role("button", name="Книжная карта").click()
    expect(view.locator(".folio-reader-map image")).to_have_attribute("href", "assets/assets/book_worlds/narnia.webp")

    load(page, 37)
    view = page.locator("folio-reader[data-id='ankh_morpork']")
    view.get_by_role("button", name="Следующий мост").click()
    expect(view.locator(".folio-bridge-info h2")).to_contain_text("Мост Возможностей")
    view.get_by_role("button", name="Предыдущий мост").click()
    view.get_by_role("button", name="Рассмотреть мост").click()
    expect(view.locator(".folio-reader-percent")).to_have_text("330%")
    expect(view.get_by_role("searchbox")).to_have_value("Водный")
    expect(view.locator(".folio-reader-context")).to_contain_text("Соседние мосты")
    view.get_by_role("button", name="Весь лист").click()
    expect(view.locator(".folio-reader-percent")).to_have_text("100%")

    load(page, 39)
    view = page.locator("folio-reader[data-id='echo_city']")
    expect(view.locator(".folio-echo-note")).to_contain_text("Гурига VII")
    # V12 aligns this caption with the deck. It must identify the bridge
    # while leaving the two ends visible. The layer can be hidden below.
    caption = view.locator(".folio-echo-labels > g").filter(has_text="Гребень Ехо")
    expect(caption).to_be_visible()
    label = caption.locator("rect").bounding_box()
    bridge = view.locator(".folio-echo-labels > ellipse").first.bounding_box()
    for coord, extent in (("x", "width"), ("y", "height")):
        assert abs(label[coord] + label[extent]/2 - bridge[coord] - bridge[extent]/2) < 2
    assert label["width"] < bridge["width"] / 2
    assert label["height"] < bridge["height"]
    view.get_by_role("button", name="Скрыть избранное").click()
    expect(view.get_by_role("searchbox")).to_be_hidden()
    view.get_by_role("button", name="Показать избранное").click()
    expect(view.get_by_role("searchbox")).to_be_visible()
    view.get_by_role("combobox", name="Подписи на карте").select_option("none")
    expect(view.locator(".folio-echo-labels")).to_have_count(0)
    view.get_by_role("button", name="Исходная схема").click()
    expect(view.locator(".folio-reader-map image")).to_have_attribute("href", "assets/assets/book_worlds/echo_city_web.webp")

    for route, selector in [
        ("atlas/world", ".mapgrid"),
        ("atlas/books/lotr", ".book-plate"),
        ("atlas/books/chasodei", ".book-plate"),
        ("atlas/books/echo_world", ".book-plate"),
        ("atlas/books/echo_kingdom", ".book-plate"),
    ]:
        page.goto(BASE + "#/" + route, wait_until="domcontentloaded")
        expect(page.locator(selector)).to_be_visible()


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
            args=["--no-sandbox"],
        )
        for width in (1366, 390, 320):
            page = browser.new_page(viewport={"width": width, "height": 768}, has_touch=width < 600)
            page.route("**/api/auth.php?action=session", lambda route: route.fulfill(json={"user": None}))
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            for number in ROUTES:
                load(page, number)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (number, width)
                if CAPTURE and width == 1366:
                    folder = Path(CAPTURE)
                    folder.mkdir(parents=True, exist_ok=True)
                    page.evaluate("document.fonts.ready")
                    page.wait_for_timeout(800)
                    page.screenshot(path=folder / f"{number}.jpg", quality=94, animations="disabled")
            if width == 1366:
                verify_navigation(page)
            else:
                view = load(page, 34)
                view.get_by_role("searchbox", name="Найти место").fill("Галма")
                view.get_by_role("button", name="Галма").tap()
                expect(view.locator(".folio-reader-mini")).to_be_visible()
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not errors, errors
            print(f"{width} px · 12 views and in-page navigation passed", flush=True)
            page.close()
        browser.close()


if __name__ == "__main__":
    main()
