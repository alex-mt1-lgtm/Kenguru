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
        if fixture.get('progress_down') and 'action=progress' in route.request.url:
            return route.fulfill(status=503, json={})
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
    p.get_by_text('Восточная часть будет больше', exact=True).click()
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
    p.get_by_text('Восточная часть будет больше', exact=True).click()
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
    block_writes(p)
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
    expect(p.locator('#studyPanel .week-counts span').filter(has_text='Повторы').locator('b')).to_have_text('1')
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
    p.set_viewport_size({'width': 320, 'height': 680})
    expect(p.locator('#listeningAudio')).to_be_hidden()
    expect(p.locator('#listeningControls input')).to_be_enabled()
    p.click('[data-listen=play]')
    p.wait_for_function('listeningAudio.paused')
    p.click('[data-listen=mute]')
    p.wait_for_function('listeningAudio.muted')
    assert p.locator('#listeningControls input').bounding_box()['width'] > 185
    p.set_viewport_size({'width': 1366, 'height': 768})
    expect(p.locator('#listeningAudio')).to_be_visible()
    expect(p.locator('#listeningControls')).to_be_hidden()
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


def block_writes(p):
    p.evaluate("""() => {
        const write = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k,v) {
          if (this === localStorage) throw new DOMException('Full','QuotaExceededError');
          write.call(this,k,v);
        };
        window.restoreWrites = () => { Storage.prototype.setItem = write; };
    }""")


def trial(p):
    action(p, 'exam')
    p.select_option('#studySet', '2024-3-4')
    action(p, 'begin')
    p.wait_for_selector('[data-answer="4"]')


def main_profiles(browser):
    fixture = {'user': A}
    ctx = context(browser, fixture)
    p = ctx.new_page()
    p.goto(BASE)
    trial(p)
    p.click('[data-answer="4"]')
    action(p, 'flag')
    attempt = p.evaluate("Object.keys(localStorage).find(k=>k.includes(':run:'))")
    saved = p.evaluate('k=>localStorage.getItem(k)', attempt)
    fixture['offline'] = True
    p.reload()
    expect(p.locator('#profileGate')).to_be_visible()
    p.keyboard.press('Escape')
    expect(p.locator('#profileGate')).to_be_visible()
    assert not p.evaluate("Object.keys(localStorage).some(k=>k.startsWith('olympiads:study:1:guest'))")
    fixture['offline'] = False
    p.click('#gateRetry')
    expect(p.locator('[data-answer="4"]')).to_have_attribute('aria-pressed', 'true')
    q = ctx.new_page()
    fixture['offline'] = True
    q.goto(BASE)
    q.click('#gateGuest')
    expect(q.locator('.subjects')).to_be_visible()
    assert q.evaluate("localStorage.getItem('olympiads:session')") == str(A['id'])
    expect(p.locator('#profileGate')).not_to_be_visible()
    fixture.update(user=B, offline=False, progress_down=True)
    q.reload()
    expect(q.locator('#profileToggle')).to_contain_text(B['username'])
    p.bring_to_front()
    expect(p.locator('#profileGate')).to_contain_text('Профиль изменился')
    expect(p.locator('#gateGuest')).not_to_be_visible()
    expect(p.locator('#studyBar')).not_to_be_visible()
    assert p.evaluate('k=>localStorage.getItem(k)', attempt) == saved
    p.click('#gateRetry')
    expect(p.locator('#profileToggle')).to_contain_text(B['username'])
    expect(p.locator('.subjects')).to_be_visible()
    ctx.close()


def delayed_session(browser):
    fixture = {'user': A}
    ctx = context(browser, fixture)
    p = ctx.new_page()
    held = []
    p.route('**/api/auth.php?action=session', lambda route: held.append(route))
    p.goto(BASE)
    p.wait_for_function('()=>document.readyState==="complete"')
    assert held
    fixture['user'] = B
    q = ctx.new_page()
    q.goto(BASE)
    expect(q.locator('#profileToggle')).to_contain_text(B['username'])
    held[0].fulfill(json={'user': A, 'csrf': 'outdated'})
    expect(p.locator('#profileGate')).to_be_visible()
    expect(q.locator('#profileGate')).not_to_be_visible()
    assert q.evaluate("localStorage.getItem('olympiads:session')") == str(B['id'])
    p.unroute('**/api/auth.php?action=session')
    p.click('#gateRetry')
    expect(p.locator('#profileToggle')).to_contain_text(B['username'])
    ctx.close()


def separate_edits(browser):
    ctx = context(browser, {})
    p, q = ctx.new_page(), ctx.new_page()
    p.goto(BASE)
    trial(p)
    q.goto(BASE + '#zadacha=2024-3-4/2')
    q.wait_for_selector('[data-answer="2"]')
    block_writes(p)
    p.click('[data-answer="4"]')
    action(p, 'flag')
    p.click('#next')
    q.click('[data-answer="2"]')
    q.click('#next')
    expect(p.locator('#studyWarning')).to_be_visible()
    p.evaluate('restoreWrites()')
    p.click('#retryStudySave')
    expect(p.locator('#studyWarning')).not_to_be_visible()
    expect(p.locator('#studyDialog')).not_to_be_visible()
    p.reload()
    expect(p.locator('#studyBar')).to_contain_text('2 / 24')
    action(p, 'prev')
    expect(p.locator('#studyBar')).to_contain_text('Отмечено')
    expect(p.locator('[data-answer="4"]')).to_have_attribute('aria-pressed', 'true')
    assert q.evaluate("JSON.parse(localStorage['olympiads:study:1:guest']).results['2024-3-4/2']")
    ctx.close()


def delayed_geo(browser):
    fixture = {'user': A}
    ctx = context(browser, fixture)
    p, q = ctx.new_page(), ctx.new_page()
    p.goto(QUEST)
    p.click('[data-act=begin]')
    p.wait_for_selector('.baikal-choice')
    key = 'olympiads:geo:account:22:geoquest.study.quest.baikal'
    saved = p.evaluate('k=>localStorage[k]', key)
    held = []
    p.route('**/api/auth.php?action=session', lambda r: held.append(r))
    with p.expect_request('**/api/auth.php?action=session'):
        p.reload(wait_until='commit')
    expect(p.locator('#content')).to_be_attached()
    fixture['user'] = B
    q.goto(BASE)
    expect(q.locator('#profileToggle')).to_contain_text(B['username'])
    assert held
    held[0].fulfill(json={'user': A, 'csrf': 'stale'})
    expect(p.locator('#session-notice')).to_contain_text('Профиль изменился')
    expect(p.locator('geo-session')).to_have_count(0)
    assert p.evaluate('k=>localStorage[k]', key) == saved
    assert q.evaluate("localStorage['olympiads:session']") == str(B['id'])
    expect(q.locator('#profileGate')).not_to_be_visible()
    p.unroute('**/api/auth.php?action=session')
    p.click('#session-retry')
    expect(p.locator('#geo-account')).to_have_text(B['username'])
    expect(p.locator('[data-act=begin]')).to_be_visible()
    ctx.close()


def missing_account(browser):
    ctx = context(browser, {'user': A})
    p = ctx.new_page()
    p.goto(BASE)
    trial(p)
    p.click('[data-answer="4"]')
    action(p, 'flag')
    p.route('**/account.js*', lambda r: r.abort())
    p.reload()
    p.keyboard.press('Escape')
    expect(p.locator('#profileGate')).to_be_visible()
    expect(p.locator('[data-answer]')).to_have_count(0)
    assert not p.evaluate("Object.keys(localStorage).some(k=>k.startsWith('olympiads:study:1:guest'))")
    p.unroute('**/account.js*')
    p.click('#gateRetry')
    expect(p.locator('#studyBar')).to_contain_text('Отмечено')
    expect(p.locator('[data-answer="4"]')).to_have_attribute('aria-pressed', 'true')
    q = ctx.new_page()
    q.route('**/account.js*', lambda r: r.abort())
    q.goto(p.url)
    q.click('#gateGuest')
    expect(q.locator('.subjects')).to_be_visible()
    assert q.evaluate("localStorage['olympiads:session']") == str(A['id'])
    expect(q.locator('[data-learn=resume]')).to_have_count(0)
    expect(p.locator('#profileGate')).not_to_be_visible()
    ctx.close()


def duplicate_lesson(browser):
    for user in (None, A):
        for first, second in [(0, 4), (4, 0), (4, 4)]:
            ctx = context(browser, {'user': user, 'progress_down': True})
            p, q = ctx.new_page(), ctx.new_page()
            key = '2024-3-4/1'
            for page in (p, q):
                page.goto(BASE + '#zadacha=' + key)
                page.wait_for_selector('[data-answer="4"]')
            for page, value in [(p, first), (q, second)]:
                page.click(f'[data-answer="{value}"]')
                page.click('#next')
                expect(page.locator('#answerVerdict')).to_be_visible()
            if first != second:
                expect(q.locator('#answerVerdict')).to_contain_text('сохранён первый ответ')
            profile = 'account:22' if user else 'guest'
            book = q.evaluate("id=>JSON.parse(localStorage['olympiads:study:1:'+id])", profile)
            assert book['results'][key]['value'] == first
            assert [v[key] for v in book['history'].values()] == [[1, int(first == 4)]]
            assert (key in book['errors']) == (first == 0)
            ctx.close()


def parallel_quests(browser):
    ctx = context(browser, {})
    p, q = ctx.new_page(), ctx.new_page()
    choices = {p: '.baikal-choice', q: '.option'}

    def solve(page):
        answer = page.locator('geo-session').evaluate('session => session.q.correct')
        page.locator(f'{choices[page]}:has(input[value="{answer}"])').click()
        page.click('[data-act=check]')
        expect(page.locator('.feedback')).to_contain_text('Верно!')
        page.click('[data-act=next]')

    def at_second(page):
        if page is p:
            expect(page.locator('.baikal-steps')).to_have_attribute('aria-label', 'Задание 2 из 6')
        else:
            expect(page.locator('.runmeter')).to_contain_text('2 из')

    for page, story in [(p, 'baikal'), (q, 'karelia')]:
        page.goto(QUEST.replace('baikal', story))
        page.click('[data-act=begin]')
        page.wait_for_selector(choices[page])
    for page in (p, q):
        page.bring_to_front()
        solve(page)
        at_second(page)
    for page in (p, q):
        page.reload()
        at_second(page)

    # Two open drafts of the same river chain must still conflict.
    p.bring_to_front()
    for step in range(2, 5):
        expect(p.locator('.baikal-steps')).to_have_attribute('aria-label', f'Задание {step} из 6')
        solve(p)
    q.goto(QUEST)
    p.locator('[data-act=flow]').first.wait_for()
    q.locator('[data-act=flow]').first.wait_for()
    p.locator('[data-act=flow]').first.click()
    p.wait_for_function("()=>document.querySelector('geo-session').s.draft?.length===1")
    q.locator('[data-act=flow]').last.click()
    expect(q.locator('[data-act=reload]')).to_be_in_viewport()
    expect(q.locator('.session-error')).to_contain_text('изменилось')
    q.click('[data-act=reload]')
    q.wait_for_function("()=>document.querySelector('geo-session')?.s?.draft?.length===1")
    assert p.locator('geo-session').evaluate('s=>s.s.draft') == q.locator('geo-session').evaluate('s=>s.s.draft')
    ctx.close()


def geo_journal(browser):
    ctx = context(browser, {})
    p, q = ctx.new_page(), ctx.new_page()
    p.goto(QUEST)
    p.click('[data-act=begin]')
    p.wait_for_selector('.baikal-choice')
    q.goto(QUEST)
    q.wait_for_selector('.baikal-choice')
    p.bring_to_front()
    cur = p.locator('geo-session')
    for i in range(6):
        cur.locator('[data-act=check]').wait_for()
        item = cur.evaluate('s=>s.q')
        if item.get('flowChain'):
            for v in item['flowChain']['correct']:
                cur.locator(f'[data-act=flow][data-value="{v}"]').click()
        else:
            cur.locator(f'.baikal-choice:has(input[value="{item["correct"]}"])').click()
        if i == 0:
            block_writes(p)
        cur.locator('[data-act=check]').click()
        expect(cur.locator('.feedback')).to_contain_text('Верно!')
        if i == 0:
            expect(p.locator('#geo-save-warning')).to_be_visible()
            p.evaluate('restoreWrites()')
        cur.locator('[data-act=next]').click()
        expect(p.locator('#geo-save-warning')).not_to_be_visible()
    expect(cur.locator('.baikal-score')).to_contain_text('6 из 6')
    q.bring_to_front()
    q.get_by_text('Западная часть будет больше', exact=True).click()
    q.click('[data-act=check]')
    expect(q.locator('geo-session')).to_contain_text('изменилось в другой вкладке')
    log = "JSON.parse(localStorage['geoquest.study.quest.baikal'])"
    assert q.evaluate(log + '.position') == 6
    q.click('[data-act=reload]')
    expect(q.locator('.baikal-score')).to_contain_text('6 из 6')
    q.click('[data-act=restart]')
    q.wait_for_selector('.baikal-choice')
    assert q.evaluate(log + '.position') == 0
    assert q.evaluate(log + '.attempts') == {}
    ctx.close()


with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path=shutil.which('chromium'))
    for case in (delayed_geo, missing_account, duplicate_lesson, parallel_quests, main_profiles, delayed_session, separate_edits, geo_journal, profiles, failure, rating, lesson):
        case(browser)
        print(case.__name__, 'OK', flush=True)
    for user in (None, A):
        storage(browser, user)
        print('storage', 'account' if user else 'guest', 'OK', flush=True)
    browser.close()
