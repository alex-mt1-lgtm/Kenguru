"""Cross-tab work, class filters and Geoquest on a local Olympiads server."""
import shutil
import sys
from playwright.sync_api import sync_playwright, expect

base = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:3260").rstrip("/")+"/"

def action(page, name):
    page.locator(f'[data-learn="{name}"]:visible').first.click()

def start(page, minutes=None):
    action(page,'exam')
    page.select_option('#studyGrade','4')
    page.select_option('#studySet','2024-3-4')
    if minutes:
        page.fill('#minutes',str(minutes))
    action(page,'begin')
    page.wait_for_selector('[data-answer="4"]')

def test_tabs(user):
    context = browser.new_context()
    def session(route):
        if 'action=session' in route.request.url:
            return route.fulfill(json={'user':user,'csrf':'test'})
        return route.fulfill(json={'revision':1,'progress':{}})
    context.route("**/api/auth.php*",session)
    a,b = context.new_page(),context.new_page()
    for q in (a,b):
        q.on('pageerror',lambda err: errors.append(err.stack))
        q.set_default_timeout(6500)
        q.goto(base)
        q.wait_for_selector('.subject-card')
        if user:
            q.wait_for_selector('#profileToggle')
    a.bring_to_front()
    start(a)
    a.click('[data-answer="4"]')
    action(a,'flag')
    a.click('#next')
    expect(a.locator('#studyBar')).to_contain_text('2 / 24')
    b.select_option('#homeGrade','6')
    a.reload()
    expect(a.locator('#studyBar')).to_contain_text('2 / 24')
    action(a,'prev')
    expect(a.locator('#studyBar')).to_contain_text('Отмечено')
    expect(a.locator('[data-answer="4"]')).to_have_attribute('aria-pressed','true')
    b.bring_to_front()
    action(b,'resume')
    b.click('[data-answer="1"]')
    a.bring_to_front()
    expect(a.locator('#panelTitle')).to_contain_text('другой вкладке')
    action(a,'refresh')
    expect(a.locator('[data-answer="1"]')).to_have_attribute('aria-pressed','true')
    a.click('[data-answer="4"]')
    action(a,'summary')
    action(a,'submit')
    expect(a.locator('.study-score')).to_contain_text('1 из 24')
    a.click('[data-learn=explain][data-value="2024-3-4/1"]')
    expect(a.locator('#chapterNavigation > summary')).to_be_visible()
    a.click('#chapterNavigation > summary')
    a.click('[data-step="0"]')
    expect(a.locator('[data-answer="0"]')).to_be_disabled()
    expect(a.locator('[data-answer="4"]')).to_have_attribute('aria-pressed','true')
    a.click('#studyHome')
    expect(a.locator('#homeGrade')).to_have_value('6')
    for grade in range(1,12):
        a.select_option('#homeGrade',str(grade))
        action(a,'topics')
        assert a.locator('[data-learn=topic]').count()>=(5 if grade==1 else 6)
        assert a.evaluate("""grade=>[...document.querySelectorAll('[data-learn=topic]')].every(b=>
            StudyCore.topics[b.dataset.value].keys.every(k=>{
                const set=CATALOG.find(s=>s.id===k.split('/')[0]);
                return set.grades[0]<=grade && set.grades.at(-1)>=grade;
            }))""",grade)
        a.keyboard.press('Escape')
    action(a,'topics')
    action(a,'topic')
    a.click('#studyHome')
    action(a,'history')
    a.get_by_role('button',name='Итоги',exact=True).click()
    expect(a.locator('.study-score')).to_contain_text('1 из 24')
    action(a,'home')
    start(a,1)
    a.click('#studyHome')
    a.evaluate("Date.now=()=>new Date().getTime()+61000")
    a.select_option('#homeGrade','3')
    expect(a.locator('.desk-intro')).to_contain_text('Время вышло')
    action(a,'resume')
    expect(a.locator('#studyPanel')).to_contain_text('Время вышло')
    context.close()

def test_geography():
    q=browser.new_page()
    q.set_default_timeout(6000)
    q.on('pageerror',lambda err: errors.append(err.stack))
    user=None
    q.route('**/api/auth.php*',lambda r:r.fulfill(json={'user':user,'csrf':'abc','revision':1,'progress':{}}))
    q.route('**/geo-model.js',lambda r:r.abort(),times=1)
    q.goto(base+'#geoquest/play/quest/baikal')
    q.get_by_role('button',name='Повторить',exact=True).click()
    q.get_by_role('button',name='Начать исследование').click()
    q.get_by_text('Восточная часть будет больше',exact=True).click()
    q.get_by_role('button',name='Проверить ответ').click()
    expect(q.locator('.feedback')).to_contain_text('Верно!')
    assert q.evaluate("""!performance.getEntriesByType('resource').some(e=>/wasm|canvaskit|traveler_mail|countries.geo/.test(e.name))""")
    q.reload()
    expect(q.locator('.feedback')).to_contain_text('Верно!')
    q.get_by_role('button',name='Дальше',exact=True).click()
    expect(q.locator('.baikal-steps')).to_have_attribute('aria-label','Задание 2 из 6')
    q.click('.ol-home')
    expect(q.locator('.geo-continue')).to_contain_text('2 из 6')
    q.click('.geo-continue')
    expect(q.locator('.baikal-steps')).to_have_attribute('aria-label','Задание 2 из 6')
    user={'id':22,'username':'Ученик'}
    q.reload()
    expect(q.locator('#geo-account')).to_have_text('Ученик')
    expect(q.get_by_role('button',name='Начать исследование')).to_be_visible()
    q.click('#geo-account')
    q.on('dialog',lambda dialog:dialog.accept())
    action(q,'copy-geo')
    q.keyboard.press('Escape')
    q.click('.geo-continue')
    expect(q.locator('.baikal-steps')).to_have_attribute('aria-label','Задание 2 из 6')
    user={'id':23,'username':'Другой'}
    q.reload()
    expect(q.get_by_role('button',name='Начать исследование')).to_be_visible()
    q.close()

with sync_playwright() as player:
    browser=player.chromium.launch(executable_path=shutil.which('chromium'))
    errors=[]
    print('guest',flush=True)
    test_tabs(None)
    print('account',flush=True)
    test_tabs({'id':22,'username':'Тест'})
    print('geo',flush=True)
    test_geography()
    assert not errors,errors
    browser.close()
    print('Cross-tab, grades, submitted answers, history, retry, resume and account isolation OK')
