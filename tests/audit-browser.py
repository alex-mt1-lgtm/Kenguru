"""Regression checks on a local dist server. All account responses are fixtures."""
import shutil
import sys
from playwright.sync_api import expect, sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3261").rstrip('/') + '/'
QUEST = BASE + '#geoquest/play/quest/baikal'
A = {'id': 22, 'username': 'Ученик А'}
B = {'id': 23, 'username': 'Ученик Б'}


def action(page, name):
    page.locator(f'[data-learn="{name}"]:visible').first.click()


def context(browser, fixture):
    ctx = browser.new_context(viewport={'width': 1366, 'height': 768})
    ctx.set_default_timeout(9000)

    def respond(route):
        if fixture.get('offline') and 'action=session' in route.request.url:
            return route.fulfill(status=503, json={})
        return route.fulfill(json={'user': fixture.get('user'), 'csrf': 'test',
                                   'revision': 1, 'progress': fixture.get('progress', {})})

    ctx.route('**/api/auth.php*', respond)
    return ctx


def profiles(browser):
    fixture = {'user': A}
    ctx = context(browser, fixture)
    p = ctx.new_page()
    p.goto(QUEST)
    p.click('[data-act=begin]')
    p.get_by_text('Восточнее', exact=True).first.click()
    key = 'olympiads:geo:account:22:geoquest.study.quest.baikal'
    before = p.evaluate('k=>localStorage.getItem(k)', key)
    fixture['user'] = B
    other = ctx.new_page()
    other.goto(BASE)
    expect(other.locator('#profileToggle')).to_contain_text(B['username'])
    p.bring_to_front()
    expect(p.locator('#session-notice')).to_contain_text('Профиль изменился')
    assert p.evaluate('k=>localStorage.getItem(k)', key) == before
    p.click('#session-retry')
    expect(p.locator('#geo-account')).to_have_text(B['username'])
    expect(p.locator('[data-act=begin]')).to_be_visible()
    fixture['user'] = None
    p.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(p.locator('#session-notice')).to_be_visible()
    ctx.close()


def failure(browser):
    fixture = {'user': A, 'offline': True}
    ctx = context(browser, fixture)
    p = ctx.new_page()
    p.goto(QUEST)
    expect(p.locator('#session-guest')).to_be_visible()
    assert not p.locator('geo-session').count()
    assert not p.evaluate("Object.keys(localStorage).some(k=>k.includes('geoquest'))")
    fixture['offline'] = False
    p.click('#session-retry')
    expect(p.locator('#geo-account')).to_have_text(A['username'])
    p.click('[data-act=begin]')
    fixture['offline'] = True
    p.evaluate("window.dispatchEvent(new Event('focus'))")
    expect(p.locator('#session-notice')).to_be_visible()
    expect(p.locator('#session-guest')).not_to_be_visible()
    fixture['offline'] = False
    p.click('#session-retry')
    expect(p.locator('#session-notice')).not_to_be_visible()
    p.get_by_text('Восточнее', exact=True).first.click()
    p.click('[data-act=check]')
    expect(p.locator('.feedback')).to_contain_text('Верно!')
    assert not p.evaluate("localStorage.getItem('geoquest.study.quest.baikal')")
    fixture['offline'] = True
    p.reload()
    p.click('#session-guest')
    expect(p.locator('#geo-account')).to_have_text('Гость')
    expect(p.locator('[data-act=begin]')).to_be_visible()
    ctx.close()


def storage(browser, user):
    ctx = context(browser, {'user': user})
    p = ctx.new_page()
    p.goto(BASE)
    if user:
        p.wait_for_selector('#profileToggle')
    action(p, 'exam')
    p.select_option('#studySet', '2024-3-4')
    action(p, 'begin')
    p.wait_for_selector('[data-answer="4"]')
    p.evaluate("""() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k,v) {
          if (this === localStorage) throw new DOMException('Full','QuotaExceededError');
          write.call(this,k,v);
        };
        window.restoreWrites = () => { Storage.prototype.setItem = write; };
    }""")
    p.click('[data-answer="4"]')
    action(p, 'flag')
    p.click('#next')
    expect(p.locator('#studyWarning')).to_be_visible()
    p.click('#studyHome')
    action(p, 'resume')
    expect(p.locator('#studyBar')).to_contain_text('2 / 24')
    action(p, 'prev')
    expect(p.locator('#studyBar')).to_contain_text('Отмечено')
    expect(p.locator('[data-answer="4"]')).to_have_attribute('aria-pressed', 'true')
    p.evaluate("restoreWrites()")
    p.click('#retryStudySave')
    expect(p.locator('#studyWarning')).not_to_be_visible()
    p.reload()
    expect(p.locator('#studyBar')).to_contain_text('Отмечено')
    expect(p.locator('[data-answer="4"]')).to_have_attribute('aria-pressed', 'true')
    ctx.close()


def lesson(browser):
    ctx = context(browser, {})
    p = ctx.new_page()
    p.goto(BASE + '#zadacha=2024-3-4/1')
    p.click('[data-answer="0"]')
    p.click('#next')
    action(p, 'again')
    p.click('[data-answer="4"]')
    p.click('#next')
    p.click('#studyHome')
    action(p, 'stats')
    expect(p.locator('#studyPanel')).to_contain_text('повторов — 1')
    p.keyboard.press('Escape')
    p.route('**/*.mp3*', lambda route: route.abort())
    p.goto(BASE + '#zadacha=2024-british-bulldog-3-4/1')
    p.click('[data-answer="1"]')
    p.evaluate("listeningAudio.play().catch(()=>{})")
    expect(p.locator('#audioFailure')).to_be_visible()
    p.unroute('**/*.mp3*')
    p.click('#retryListening')
    p.wait_for_function("()=>listeningAudio.currentTime > 0")
    expect(p.locator('[data-answer="1"]')).to_have_attribute('aria-pressed', 'true')
    expect(p.locator('#audioFailure')).not_to_be_visible()
    for width in (320, 390, 1366):
        p.set_viewport_size({'width': width, 'height': 800})
        for key in ('2000-7-8/25','2010-medvezhonok-8-9/20','2002-medvezhonok-10-11/6','2025-medvezhonok-2-3/11'):
            p.goto(BASE + '#zadacha=' + key)
            p.wait_for_function("k=>lessonKey(LESSONS[task])===k && !lessonPage.hidden", arg=key)
            assert p.evaluate("question.scrollWidth <= question.clientWidth + 1"), key
            assert len(p.inner_text('#taskTitle')) <= 30
    ctx.close()


def rating(browser):
    key = '2012-kit-10-11/26'
    ctx = context(browser, {'user': A, 'progress': {'rating:' + key: 'solved'}})
    p = ctx.new_page()
    for path in ('', '#zadacha=' + key):
        p.goto(BASE + path)
        if path:
            p.wait_for_selector('#lessonPage')
        p.wait_for_function('()=>getProfileRating().points===5')
        assert p.evaluate('getProfileRating().solved') == 1
    ctx.close()


with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path=shutil.which('chromium'))
    for case in (profiles, failure, rating, lesson):
        case(browser)
        print(case.__name__, 'OK', flush=True)
    for user in (None, A):
        storage(browser, user)
        print('storage', 'account' if user else 'guest', 'OK', flush=True)
    browser.close()
