"""Run against a local dist server with Chromium and Playwright."""
import sys, shutil
from playwright.sync_api import sync_playwright, expect

base = (sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:3260").rstrip("/")+"/"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1320, "height": 850})
    page.set_default_timeout(4500)
    errors = []
    page.on('pageerror', lambda err:errors.append(err.stack))
    page.on('dialog', lambda dialog:dialog.accept())
    page.route("**/api/auth.php*",lambda route:route.fulfill(json={"user":None,"csrf":"test"}))
    click = page.click
    element = page.locator
    def action(name):
        click(f'[data-learn="{name}"]:visible')
    def read(expr):
        return page.evaluate(expr)
    def here(key):
        page.wait_for_function("k=>lessonKey(LESSONS[task])===k && !!LESSONS[task].steps && !$('lessonPage').hidden",arg=key)
    def goto(key):
        page.goto(base+"#zadacha="+key)
        here(key)
    def no_overflow():
        assert read("document.documentElement.scrollWidth <= innerWidth"), page.url
    page.goto(base)
    expect(element('.subject-card')).to_have_count(6)
    page.select_option('#homeGrade','6')
    expect(element('[data-value="2026-golden-fleece-5-7"]')).to_be_visible()
    page.select_option('#homeGrade','4')
    click('[data-value="2025-medvezhonok-4-5"]')
    here('2025-medvezhonok-4-5/1')
    goto('2024-3-4/1')
    click('[data-answer="0"]')
    click('#next')
    page.wait_for_function('() => current().step === 1')
    click('#studyHome')
    page.reload()
    action('go')
    here('2024-3-4/1')
    assert read('current().step===1 && current().selected===0')
    action('summary')
    expect(element('.result-line.wrong')).to_have_count(1)
    action('mistakes')
    here('2011-3-4/11')
    assert read("current().selected===null&&current().step===0")
    action('list')
    click('[data-learn=jump][data-value="1"]')
    here('2024-3-4/1')
    assert read("current().selected===null && current().step===0")
    click('[data-answer="4"]')
    click('#next')
    click('#studyHome')
    action('go')
    here('2024-3-4/1')
    assert read('current().step===1 && current().selected===0')
    click('#studyHome')
    action('stats')
    expect(element('#studyPanel')).to_contain_text('1 из 2')
    page.keyboard.press('Escape')
    action('topics')
    click('[data-learn=topic][data-value="0"]')
    here('2024-3-4/1')
    assert read('current().step===0 && current().selected===null')
    click('#studyHome')
    action('exam')
    page.select_option('#studySet','2024-3-4')
    action('begin')
    here('2024-3-4/1')
    click('[data-answer="2"]')
    click('[data-answer="4"]')
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Space')
    assert read("!playing && current().step===0")
    expect(element('#sources')).not_to_be_visible()
    action('flag')
    click('#next')
    here('2024-3-4/2')
    page.reload()
    here('2024-3-4/2')
    action('prev')
    assert read("current().selected===4")
    expect(element('#studyBar')).to_contain_text('Отмечено')
    action('summary')
    expect(element('#studyPanel')).to_contain_text('23')
    action('submit')
    expect(element('.study-score')).to_contain_text('1 из 24')
    click('[data-learn=explain][data-value="2024-3-4/1"]')
    assert read('current().step===lastStep()')
    click('#studyHome')
    action('exam')
    page.fill('#minutes','1')
    action('begin')
    here('2026-3-4/1')
    read("Date.now=()=>new Date().getTime()+61000")
    expect(element('#studyPanel')).to_contain_text('Время вышло')
    page.reload()
    expect(element('#panelTitle')).to_have_text('Итоги')
    action('home')
    action('exam')
    page.select_option('#studySubject','british-bulldog')
    expect(element('#audioCheck')).to_contain_text('доступна')
    page.keyboard.press('Escape')
    goto('2020-chip-3-4/2')
    expect(element('[data-learn=geo]')).to_have_count(0)
    click('[data-answer="1"]')
    while read('current().step < lastStep()'):
        click('#next')
    expect(element('[data-learn=geo]')).to_have_count(0)
    assert "Геоквест" not in element('#lessonPage').inner_text()
    goto('2004-golden-fleece-3-7/1')
    for i,select in enumerate(element('[data-match]').all()):
        select.select_option(str(i))
    click('#next')
    action('summary')
    assert element('.result-line:not(.skip)').count()==5
    page.keyboard.press('Escape')
    for w in (320,390,851,1280):
        page.set_viewport_size({"width":w,"height":800})
        page.goto(base)
        no_overflow()
        for k in ['2026-3-4/1','2020-chip-3-4/2','2004-golden-fleece-3-7/1','2025-medvezhonok-4-5/12','2012-kit-10-11/26','2025-british-bulldog-3-4/6','2024-kit-4-5/19']:
            goto(k)
            no_overflow()
            read('navigate(lastStep())')
            no_overflow()
    # Public sections share one origin. The game controller must work under the deployed CSP.
    page.goto(base)
    assert element('header').get_by_text('Геоквест').count()==0
    click('.subjects + .geo-card .geo-start')
    expect(element('.mast .brand')).to_have_text('Геоквест')
    assert page.url.startswith(base+'assets/geoquest/')
    assert read("""async()=>Object.keys(await (await import('./editorial/data-service.js')).call('summary')).includes('quests')""")
    for path, label in [('play/quest/baikal','Байкал'),('atlas','Книжные миры'),('journal','Мой журнал')]:
        page.goto(base+'assets/geoquest/#/'+path)
        expect(element('main')).to_contain_text(label,timeout=10000)
        no_overflow()
    click('.ol-home')
    expect(element('.subject-card')).to_have_count(6)
    page.goto(base+'#geoquest/atlas')
    page.wait_for_url(base+'assets/geoquest/#/atlas')
    expect(element('main')).to_contain_text('Книжные миры')
    page.goto(base+'archive.html')
    expect(element('.archive-grades [aria-current]')).to_have_count(1)
    page.goto(base+'archive.html#chip')
    expect(element('#chip')).to_be_visible()
    page.goto(base+'archive.html#grades-3-4')
    expect(element('#grades-3-4')).to_be_visible()
    assert element('header').get_by_text('Геоквест').count()==0
    # Simulated signed-in reload, transient outage, and retry.
    from urllib.parse import parse_qs, urlsplit
    saved = {'current':'"2024-3-4/2"'}
    offline = True
    def serve(route):
        req = route.request
        key = parse_qs(urlsplit(req.url).query)['action'][0]
        if key=='session':
            return route.fulfill(json={'user':{'id':22,'username':'Тест'},'csrf':'abc'})
        if offline and (key=='leaderboard' or req.method=='POST'):
            return route.fulfill(status=503,json={})
        if key=='leaderboard':
            return route.fulfill(json={'page':1,'totalPages':1,'entries':[]})
        if req.method=='POST':
            saved.update(req.post_data_json['progress'])
        route.fulfill(json={'progress':saved,'revision':1})
    page.unroute('**/api/auth.php*')
    page.route('**/api/auth.php*',serve)
    page.goto(base)
    expect(element('.desk-intro')).to_contain_text('К задаче 2')
    action('go')
    here('2024-3-4/2')
    click('[data-answer="1"]')
    expect(element('#progressStatus')).to_contain_text('Повторим автоматически')
    click('#profileToggle')
    click('#openLeaderboard')
    expect(element('.leaderboard-retry')).to_be_visible()
    offline=False
    click('.leaderboard-retry')
    expect(element('.leaderboard-state')).to_contain_text('пока нет участников')
    page.keyboard.press('Escape')
    expect(element('#progressStatus')).to_contain_text('Прогресс сохранён',timeout=9000)
    assert '2024-3-4/2' in saved
    offline=True
    read("()=>{ Storage.prototype.setItem=()=>{throw Error('full')} }")
    click('[data-answer="2"]')
    expect(element('#progressStatus')).to_contain_text('Не закрывай вкладку')
    print('Browser checks complete',errors)
    assert not errors
    browser.close()
