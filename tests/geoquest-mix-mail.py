"""Check the live Mix and post delivery against the real game controller."""
import shutil
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


base = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:4412").rstrip("/")
site = base + "/assets/geoquest/#/"
screens = Path(sys.argv[2]) if len(sys.argv) > 2 else None
expect.set_options(timeout=25000)
if screens:
    screens.mkdir(parents=True, exist_ok=True)


def shot(page, name, width):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
    if screens and width == 1366:
        page.mouse.move(0, 0)
        page.evaluate("scrollTo(0,0)")
        page.screenshot(path=str(screens / f"{name}.jpg"), type="jpeg", quality=91)


def route(page, name, selector):
    page.goto(site + name)
    expect(page.locator(selector).first).to_be_visible()


def action(page, operation):
    return page.locator(f'geo-session [data-act="{operation}"]')


def answer(page, selector):
    expect(action(page, "check")).to_be_disabled()
    button = page.locator(selector).element_handle()
    button.click()
    expect(action(page, "check")).to_be_enabled()
    assert button.evaluate("el => el.isConnected && el.getAttribute('aria-pressed') === 'true'")
    action(page, "check").click()
    expect(page.locator(".v12-verdict:not(.bad)")).to_be_attached()


def map_answer(page, choice):
    expect(action(page, "check")).to_be_disabled()
    target = page.locator(f'.choice-tag[data-value="{choice}"]')
    marker = target.element_handle()
    if choice == "lca":
        # Click another island, then switch by keyboard. Neither focus mode
        # should put a box around the line connecting the label to the island.
        other = page.locator('.choice-tag[data-value="grd"]')
        other.locator(":scope > rect").last.click()
        expect(other).to_be_focused()
        expect(other).to_have_css("outline-style", "none")
    target.focus()
    if choice == "lca":
        page.keyboard.press("Shift+Tab")
        page.keyboard.press("Tab")
        expect(target).to_be_focused()
        expect(target).to_have_css("outline-style", "none")
        expect(target.locator(":scope > rect").last).not_to_have_css("stroke-dasharray", "none")
    page.keyboard.press("Enter")
    expect(action(page, "check")).to_be_enabled()
    assert marker.evaluate("el => el.isConnected && el.getAttribute('aria-pressed') === 'true'")
    if choice == "lca" and page.viewport_size["width"] == 1366:
        # A new projection must preserve the pending answer, including its action.
        for width in (320, 390, 768, 1024, 1366):
            page.set_viewport_size({"width": width, "height": page.viewport_size["height"]})
            expected_width = 510 if width <= 960 else 856
            page.wait_for_function("""size => document.querySelector('.regional-ground')
                ?.viewBox.baseVal.width === size && !document.querySelector('geo-session').busy""",
                arg=expected_width)
            expect(target).to_have_attribute("aria-pressed", "true")
            expect(action(page, "check")).to_be_enabled()
            check_landmarks(page)
    action(page, "check").click()
    expect(page.locator(".v12-verdict:not(.bad)")).to_be_visible()


def check_landmarks(page):
    names = page.locator(".v12-island-name")
    expect(names).to_have_count(2)
    for label in names.all():
        assert label.evaluate("""el => {
            const a = el.getBoundingClientRect();
            return [...document.querySelectorAll(".choice-tag rect")].every(node => {
              const b = node.getBoundingClientRect();
              return b.right <= a.left || a.right <= b.left || b.bottom <= a.top || a.bottom <= b.top;
            });
        }"""), label.text_content()


def mix(page, width):
    route(page, "play/mix", '[data-act="mix-start"]')
    def resources():
        return page.evaluate("performance.getEntriesByType('resource').map(r => new URL(r.name).pathname)")

    assert not any(path.endswith(("_countries.json", "/geographic.json", "/equal-earth.webp"))
                   for path in resources())
    action(page, "mix-start").click()
    expect(page.locator(".v12-main-flag")).to_be_visible()
    assert not any(path.endswith("_countries.json") for path in resources())
    shot(page, "08", width)
    action(page, "mail-option").filter(has_text="Уругвай").click()
    expect(action(page, "check")).to_be_enabled()
    shot(page, "09", width)
    action(page, "check").click()
    expect(page.locator(".v12-suns")).to_be_visible()
    shot(page, "10", width)
    page.locator('[data-review-id="vct"]').click()
    expect(page.locator('[data-review-panel="vct"]')).to_be_visible()
    page.reload()
    expect(page.locator('[data-review-panel="ury"]')).to_be_visible()
    action(page, "next").click()
    expect(page.locator(".v12-flag-grid")).to_be_visible()
    shot(page, "11", width)
    answer(page, '.v12-flag-choice[data-value="alb"]')
    expect(page.locator('[data-review-panel="alb"]')).to_be_visible()
    shot(page, "12a", width)
    page.locator('[data-review-id="blz"]').click()
    expect(page.locator('[data-review-panel="blz"] .v12-coat')).to_be_visible()
    expect(page.locator('[data-review-id="alb"]')).to_have_class(
        "v12-choice v12-flag-choice solution"
    )
    shot(page, "12b", width)
    action(page, "next").click()
    expect(page.locator(".v12-podgorica")).to_be_visible()
    assert not any("/capital-regions/" in path or path.endswith("/equal-earth.webp") for path in resources())
    shot(page, "13", width)
    pending = []
    page.route("**/capital-regions/mne.json", lambda route: pending.append(route), times=1)
    answer(page, '[data-act="mail-option"][data-value="mne"]')
    # The verdict and next button must be usable even while the map is loading.
    expect(page.locator(".v12-city-loading")).to_be_visible()
    expect(action(page, "next")).to_be_enabled()
    for _ in range(100):
        if pending:
            break
        page.wait_for_timeout(20)
    assert pending
    pending[0].continue_()
    expect(page.locator(".v12-city-caption").filter(has_text="Подгорица")).to_be_visible()
    expect(page.locator(".v12-city-region")).to_have_text("Европа")
    expect(page.locator(".v12-city-locator")).to_be_visible()
    assert [path.split("/")[-1] for path in resources() if "/capital-regions/" in path] == ["mne.json"]
    assert not any(path.endswith(("/geographic.json", "/equal-earth.webp", "/equal-earth-overview.webp"))
                   for path in resources())
    shot(page, "14", width)
    scale = page.locator(".city-region .v12-city-shapes")
    original = scale.evaluate("node => node.getScreenCTM().a")
    minus = page.locator('[data-city-zoom="out"]:visible')
    plus = page.locator('[data-city-zoom="in"]:visible')
    reset = page.locator('[data-city-zoom="reset"]:visible')
    for divisor in (2, 4):
        minus.click()
        expect(page.locator(".v12-city-status")).to_be_hidden()
        assert abs(scale.evaluate("node => node.getScreenCTM().a") * divisor - original) < 0.01
    minus.click()
    expect(page.locator(".city-overview")).to_be_visible()
    expect(minus).to_be_disabled()
    plus.click()
    reset.click()
    assert abs(scale.evaluate("node => node.getScreenCTM().a") - original) < 0.01
    expect(reset).to_be_disabled()
    page.locator('[data-city-world]:visible').click()
    expect(page.locator(".city-overview")).to_be_visible()
    page.locator('[data-city-world]:visible').click()
    plus.click()
    assert scale.evaluate("node => node.getScreenCTM().a") > original
    page.locator('[data-review-id="gha"]').click()
    expect(page.locator(".v12-city-caption:visible")).to_contain_text("Аккра")
    expect(page.locator(".v12-city-region:visible")).to_have_text("Африка")
    page.locator('[data-review-id="mne"]').click()
    expect(page.locator(".v12-city-caption:visible")).to_contain_text("Подгорица")
    assert page.locator(".v12-city-loading").is_hidden()
    action(page, "next").click()
    expect(page.locator(".v12-map-target")).to_have_text("Ирландия")
    shot(page, "15", width)
    map_answer(page, "irl")
    expect(page.locator(".choice-tag").locator("image")).to_have_count(4)
    shot(page, "16", width)
    action(page, "next").click()
    expect(page.locator(".v12-map-target")).to_have_text("Сент-Люсия")
    expect(page.locator(".choice-tag .v12-map-mini")).to_have_count(4)
    assert all(
        tag["height"] >= 44 and tag["width"] >= 44
        for tag in page.locator(".choice-tag > rect").evaluate_all(
            "marks => marks.map(mark => mark.getBoundingClientRect().toJSON())"
        )
    )
    check_landmarks(page)
    shot(page, "17", width)
    map_answer(page, "lca")
    expect(page.locator(".v12-context-map")).to_be_visible()
    check_landmarks(page)
    shot(page, "18", width)
    action(page, "next").click()
    expect(page.locator(".v12-world")).to_be_visible()
    shot(page, "19a", width)
    page.locator(".world-click").evaluate("""el => {
        const p = new DOMPoint(787, 481).matrixTransform(el.getScreenCTM());
        el.dispatchEvent(new MouseEvent('click', {clientX:p.x, clientY:p.y, bubbles:true}));
    }""")
    expect(action(page, "check")).to_be_enabled()
    action(page, "check").click()
    expect(page.locator(".v12-ridge")).to_be_visible()
    expect(page.locator(".v12-verdict:not(.bad)")).to_be_visible()
    shot(page, "19b", width)


def mail(page, width):
    route(page, "play/mail", ".v12-destination-grid")
    expect(page.locator(".postal-copy h2")).to_have_text("Япония")
    shot(page, "20", width)
    action(page, "mail-destination").filter(has_text="Исландия").click()
    expect(page.locator(".postal-copy h2")).to_have_text("Исландия")
    route(page, "play/album", ".postal-album-grid")
    expect(page.locator(".postal-album-card")).to_have_count(4)
    shot(page, "21", width)
    page.locator('.postal-album-card[data-card="jpn"] a').click()
    action(page, "mail-deliver").click()
    for i in range(4):
        answer(page, '[data-act="mail-option"][data-value="jpn"]')
        action(page, "next").click()
    expect(page.locator(".v12-runbar h1")).to_have_text("Геоштемпель")
    expect(page.locator(".v12-map-target")).to_have_text("Япония")
    expect(page.locator(".choice-tag[data-value]")).to_have_count(4)
    assert set(page.locator(".choice-tag[data-value]").evaluate_all(
        "options => options.map(option => option.dataset.value)"
    )) == {"chn", "mng", "kor", "jpn"}
    page.reload()
    expect(page.locator(".v12-stamp-reward")).to_be_visible()
    shot(page, "22a", width)
    map_answer(page, "jpn")
    expect(page.locator(".v12-stamp-reward")).to_contain_text("Штемпель получен")
    shot(page, "22b", width)
    action(page, "next").click()
    expect(page.locator(".postal-card-front")).to_be_visible()
    expect(page.locator(".postal-card-front .mail-v12-seal.earned")).to_be_visible()
    shot(page, "23a", width)
    page.locator("[data-post-flip]").click()
    expect(page.locator(".postal-card-back")).to_be_visible()
    shot(page, "23b", width)
    page.locator("[data-post-flip]").click()
    expect(page.locator(".postal-card-front")).to_be_visible()
    page.reload()
    expect(page.locator(".postal-card-front .mail-v12-seal.earned")).to_be_visible()


def delivery_retry(browser):
    page = browser.new_page(viewport={"width": 1366, "height": 840})
    page.route("**/api/auth.php*", lambda r: r.fulfill(json={"user": None}))
    denied = []

    def missing(request):
        denied.append(request.request.url.split("/")[-1])
        request.abort()

    # Isolate the stamp from an unrelated pack. Then lose both the Japanese
    # outline and its original source after the postcard has been earned.
    context = page.context
    context.route("**/queue_20_countries.json", missing)
    route(page, "play/mail", ".v12-destination-grid")
    assert not page.evaluate("""performance.getEntriesByType("resource").some(e =>
        /_countries[.]json|countries[.]geo[.]json|outlines[/]|world[.]json/.test(e.name))""")
    action(page, "mail-deliver").click()
    for turn in range(4):
        if turn == 3:
            context.route("**/outlines/jpn.json.gz", missing)
            context.route("**/queue_03_countries.json", missing)
        answer(page, '[data-act="mail-option"][data-value="jpn"]')
        action(page, "next").click()
    expect(page.locator('[role="alert"]')).to_contain_text("Не удалось загрузить карту")
    assert set(denied) == {"jpn.json.gz", "queue_03_countries.json"}, denied
    assert page.evaluate('document.querySelector("geo-session").s.earned.filter(k => k==="jpn").length') == 1
    context.unroute("**/outlines/jpn.json.gz")
    context.unroute("**/queue_03_countries.json")
    action(page, "reload").click()
    expect(page.locator(".v12-stamp-reward")).to_be_visible()
    map_answer(page, "jpn")
    assert page.evaluate('document.querySelector("geo-session").s.stamps.filter(k => k==="jpn").length') == 1
    action(page, "next").click()
    expect(page.locator(".postal-card-front .mail-v12-seal.earned")).to_be_visible()
    assert "queue_20_countries.json" not in denied
    page.close()
    print("Delivery retry OK", flush=True)


def mix_replay(browser):
    page = browser.new_page(viewport={"width": 1366, "height": 840})
    page.route("**/api/auth.php*", lambda r: r.fulfill(json={"user": None}))
    errors = []
    page.on("pageerror", lambda err: errors.append(err.message))
    route(page, "play/mix", '[data-act="mix-start"]')
    action(page, "mix-start").click()
    page.locator('[data-act="mail-option"][data-value="vct"]').first.click()
    action(page, "check").click()
    expect(page.locator(".v12-verdict.bad")).to_be_visible()
    replay = action(page, "mix-start").first
    expect(replay).to_have_text("Начать новую серию")
    def checkpoint():
        return page.evaluate("""() => {
          const key = Object.keys(localStorage).find(k => localStorage[k].includes('unifiedMix'));
          let state = JSON.parse(localStorage[key]);
          if (typeof state === 'string') state = JSON.parse(state);
          const run = state.unifiedMix.run;
          return [run.id, run.reason, run.index, run.streak];
        }""")
    previous = checkpoint()
    assert previous[1:] == ["wrong", 0, 0]
    replay.focus()
    replay.hover()
    assert checkpoint() == previous
    replay.press("Enter")
    expect(replay).to_have_count(0)
    current = checkpoint()
    assert current[0] != previous[0] and current[1:] == [None, 0, 0]
    page.reload()
    expect(page.locator("geo-session h2").first).to_be_visible()
    assert checkpoint() == current
    assert not errors, errors
    page.close()
    print("Mix replay OK", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in [1366, 390, 320]:
        errors = []
        page = browser.new_page(viewport={"width": width, "height": 768})
        if width == 320:
            # Exercise the asynchronous fallback on browsers without scheduler.yield.
            page.add_init_script("Object.defineProperty(window, 'scheduler', {value: undefined})")
        page.set_default_timeout(12000)
        page.route("**/api/auth.php*", lambda r: r.fulfill(json={"user": None}))
        page.on("pageerror", lambda err: errors.append(err.message))
        page.on("response", lambda resp: errors.append(resp.url) if resp.status >= 400 else None)
        mix(page, width)
        mail(page, width)
        assert not errors, errors
        page.close()
        print("Passed at", width, flush=True)
    mix_replay(browser)
    delivery_retry(browser)
    browser.close()
