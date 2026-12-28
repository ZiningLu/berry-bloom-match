"""Headless regression tests for the local build. Requires Playwright for Python and Chrome."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys

ROOT = Path(__file__).resolve().parent.parent
CHECKS = ROOT / '.checks'
CHECKS.mkdir(exist_ok=True)
game = (ROOT / (sys.argv[1] if len(sys.argv)>1 else 'index.html')).as_uri()
sizes = [(1440,900),(390,844),(1280,720),(2560,1080),(1080,2340),(1024,768),(360,640),(844,390)]
with sync_playwright() as session:
    browser = session.chromium.launch(channel="chrome",headless=True)
    page = browser.new_page(viewport=dict(width=1440,height=900),has_touch=True)
    errors = []
    page.on("pageerror",lambda exc:errors.append(exc.message))
    page.on("requestfailed",lambda req:errors.append(req.url[:90]))
    page.add_init_script("""let seed=3254; Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)""")
    page.goto(game)
    page.wait_for_selector('.gem img',timeout=4500)
    page.wait_for_function("Array.from(document.images).every(i=>i.complete && i.naturalWidth>0)")
    for width,height in sizes:
        page.set_viewport_size(dict(width=width,height=height))
        page.screenshot(path=CHECKS/f'{width}.png',animations='disabled')
        for sel in ['.frame','.hud','#hint','.guide','.brand','nav','#mix']:
            r=page.locator(sel).bounding_box()
            assert min(r['x'],r['y'],width-r['x']-r['width'],height-r['y']-r['height'])>=-1,(sel,width,r)
        print('layout',width,height,'OK')
    def state():
        return page.evaluate("""() => {
            const r=JSON.parse(localStorage.getItem('berry-bloom.v1'))
            return r.rounds[r.level]
        }""")

    def idle():
        page.wait_for_selector('#board:not(.waiting)')

    def cell(i):
        box=page.locator('#gem'+str(i)).bounding_box()
        return (box['x']+box['width']/2,box['y']+box['height']/2)

    page.set_viewport_size(dict(width=1440,height=900))
    page.locator('#settings').click()
    page.locator('[data-cmd="help"]').click()
    assert page.locator('#heading').inner_text()=='玩法说明'
    page.keyboard.press('Escape')
    assert page.locator('#heading').inner_text()=='游戏设置'
    page.keyboard.press('Escape')
    assert not page.locator('#popup').is_visible()
    before=state()
    page.locator('#hint').click()
    pair=page.locator('.suggest').evaluate_all("a=>a.map(el=>+el.id.slice(3))")
    assert len(pair)==2
    page.mouse.move(*cell(pair[0]))
    page.mouse.down()
    page.mouse.move(*cell(pair[1]),steps=5)
    page.mouse.up()
    idle()
    assert state()['moves']==before['moves']-1
    assert state()['score']>0
    page.wait_for_function('document.getElementById("music").currentTime > 0',timeout=6000)
    page.locator('#sound').click()
    assert page.locator('#music').evaluate('el => el.paused')
    after=state()
    page.reload()
    assert state()==after
    page.locator('#wand').click()
    page.mouse.click(*cell(3))
    idle()
    assert state()['wand']==after['wand']-1 and state()['moves']==after['moves']
    page.locator('#mix').click()
    idle()
    assert state()['mix']==after['mix']-1 and state()['moves']==after['moves']
    page.set_viewport_size(dict(width=390,height=844))
    page.locator('#map').tap()
    page.screenshot(path=CHECKS/'levels.png',animations='disabled')
    assert page.locator('.level-card:disabled').count()==9
    page.locator('[data-cmd="directory"]').tap()
    page.locator('[data-cmd="section-4"]').tap()
    page.screenshot(path=CHECKS/'directory.png',animations='disabled')
    page.locator('[data-cmd="tab-49"]').tap()
    assert page.locator('[data-cmd="level-499"]').is_disabled()
    assert page.locator('[aria-label="下一章"]').is_disabled()
    page.locator('[data-cmd="latest"]').tap()
    assert page.locator('[data-cmd="level-0"]').is_enabled()
    page.locator('.close').tap()
    page.locator('#settings').tap()
    page.locator('[data-cmd="toggle-reduced"]').tap()
    page.locator('[data-cmd="restart"]').tap()
    page.locator('[data-cmd="retry"]').tap()
    assert state()['moves']==24 and state()['wand']==3
    for turn in range(24):
        page.locator('#hint').tap()
        pair=page.locator('.suggest').evaluate_all("a=>a.map(el=>+el.id.slice(3))")
        assert len(pair)==2
        for i in pair:
            page.touchscreen.tap(*cell(i))
        idle()
        if page.locator('#popup').is_visible():
            break
    page.screenshot(path=CHECKS/'win.png',animations='disabled')
    assert page.locator('#heading').inner_text()=='闯关成功！'
    page.locator('[data-cmd="next"]').tap()
    assert state()['id']==1 and state()['score']==0
    page.locator('#board').focus()
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Enter')
    assert page.locator('#gem1.selected').count()==1
    page.keyboard.press('Escape')
    assert page.locator('.selected').count()==0
    print('Input, audio, save and restore, menus, boosters, victory, level progression OK')
    print('errors:',errors)
    assert not errors
    browser.close()
