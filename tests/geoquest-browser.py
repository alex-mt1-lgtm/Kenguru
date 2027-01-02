"""Integration checks against a static dist server, using a fresh guest profile."""
import json
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

catalog = Path(__file__).resolve().parents[1] / 'dist/assets/geoquest/assets/assets/voyages/catalog.json'
voyages = json.loads(catalog.read_text(encoding="utf-8"))["voyages"]
base = (sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173').rstrip('/') + '/assets/geoquest/#/'
errors = []

def route(path, selector):
    page.goto(base + path)
    page.locator(selector).first.wait_for()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), path

def check_answers(v):
    route('voyage/'+v['id']+'/practice', '[data-task="0"]')
    for i, task in enumerate(v['activities']):
        area = page.locator(f'[data-task="{i}"]')
        submit = area.locator('[data-submit]')
        expect(submit).to_be_disabled()
        picks = task['correctAnswerIds']
        if task['kind'] == 'tapOrder':
            extra = area.locator(f'[data-option="{picks[-1]}"]')
            extra.click()
            extra.click()
            expect(extra).to_have_attribute('aria-pressed','false')
        for choice in picks:
            area.locator(f'[data-option="{choice}"]').click()
        submit.click()
        expect(area.locator('.review-note')).to_have_attribute('data-result','correct')
        expect(area.locator('[data-source]')).to_have_count(len(task['sourceCardIds']))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), task["id"]
        area.locator('[data-source]').first.click()
        title = next(c['title'] for c in v['cards'] if c['id']==task['sourceCardIds'][0])
        expect(page.locator('#dialog-label')).to_have_text(title)
        page.keyboard.press('Escape')
        expect(area.locator('.review-note')).to_be_visible()
        submit.click()
    expect(page.locator('.check-end h2')).to_have_text('Верно — 2 из 2')
    page.locator('[data-review="1"]').click()
    page.locator('[data-submit]').click()
    expect(page.locator('.check-end h2')).to_have_text('Верно — 2 из 2')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    for width in [1400, 390, 320]:
        page = browser.new_page(viewport={'width': width, 'height': 850})
        page.route('**/api/auth.php*', lambda r:r.fulfill(json={'user':None}))
        page.on('pageerror', lambda e: errors.append(e.stack))
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.set_default_timeout(6000)
        route('expeditions', '.catalog-page')
        expect(page.locator('[data-route-kind]:visible')).to_have_count(len(voyages))
        page.locator('[data-route-filter="2"]').click()
        expect(page.locator('[data-route-kind]:visible')).to_have_count(3)
        route('voyage/norge/NR04/map', 'geo-expedition-trail')
        page.locator('[data-view="detail"]').click()
        if width <= 390:
            expect(page.locator('.voyage-step-row .primary')).to_be_hidden()
            page.get_by_role('button', name='Следующая глава', exact=True).click()
        else:
            page.locator('.voyage-step-row .primary').click()
        expect(page.locator('geo-expedition-trail')).to_have_attribute('data-current','NR05')
        expect(page.locator('[data-view="detail"]')).to_have_attribute('aria-pressed','true')
        page.locator('[data-route-tab="extra"]').click()
        page.locator('[data-route-panel="extra"] a').nth(1).click()
        expect(page.locator('#chapter-title')).to_contain_text('Лишняя высота')
        page.locator('.voyage-toggle a').last.click()
        page.wait_for_selector('geo-sheet[data-ready="true"]')
        expect(page.locator('[data-plate]')).to_have_count(6)
        for i in range(6):
            page.locator(f'[data-plate="{i}"]').click()
            page.wait_for_selector('geo-sheet[data-ready="true"]')
        route('voyage/norge/NR04', '.history-image')
        page.locator('.history-image').first.click()
        page.locator('[data-enlarge]').click()
        expect(page.locator('dialog.enlarged')).to_be_visible()
        page.keyboard.press('Escape')
        page.locator('[data-reading-only]').click()
        expect(page.locator('.history-gallery')).to_be_hidden()
        page.locator('[data-reading-size]').click()
        page.locator('.voyage-story .primary').click()
        expect(page.locator('[data-large=true] #chapter-title')).to_contain_text('После миража')
        route('expeditions', '.reading-marker')
        expect(page.locator('.reading-marker')).to_contain_text('После миража')
        for voyage in voyages:
            if width > 400 or voyage['id']=='norge':
                check_answers(voyage)
        route('journal/diary','.journal-tabs')
        page.locator('[data-page="1"]').click()
        expect(page.locator('.route-stamp.earned')).to_have_count(len(voyages) if width>400 else 1)
        route('trials','.trial-doors')
        expect(page.locator('.trial-doors a')).to_have_count(4)
        page.locator('.trial-doors a').first.click()
        expect(page.locator('.trial-index a')).to_have_count(10)
        page.close()
        print('Passed at',width, flush=True)
    browser.close()
    assert not errors, errors
