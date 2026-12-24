import json,urllib.request, urllib.error, secrets, os, sys
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:8788'
def call(action,data):
    req=urllib.request.Request(BASE+'/api/share/'+action, data=json.dumps(data).encode(),headers={'Content-Type':'application/json'},method='POST')
    try:
        with urllib.request.urlopen(req,timeout=3) as r:return r.status,json.load(r)
    except urllib.error.HTTPError as e:return e.code,json.load(e)

def api_test():
    read,write=secrets.token_hex(32),secrets.token_hex(32)
    base={'readToken':read,'writeToken':write}
    ev={'title':'測試工作','startDate':'2026-12-25','endDate':'2026-12-26','clockIn':'09:00','clockOut':'18:00','overrides':[{'date':'2026-12-26','clockIn':'10:00','clockOut':'17:00','amount':999}],'amount':999,'bank':'秘密銀行','notes':'秘密備註'}
    assert call('create',{**base,'events':[ev]})[0]==201
    st,body=call('read',{'readToken':read});assert st==200 and body['events'][0]['title']=='測試工作'
    assert not any(x in json.dumps(body,ensure_ascii=False) for x in ('amount','bank','notes','秘密'))
    assert call('update',{**base,'writeToken':secrets.token_hex(32),'events':[]})[0]==404
    assert call('revoke',{**base,'writeToken':secrets.token_hex(32)})[0]==404
    assert call('update',{**base,'events':[{**ev,'title':'已更新'}]})[0]==200
    assert call('read',{'readToken':read})[1]['events'][0]['title']=='已更新'
    assert call('revoke',base)[0]==200
    assert call('read',{'readToken':read})[0]==404
    print('API: privacy allowlist, invalid writer, update, revoke PASS')

def verify_gestures(page):
    assert 'maximum-scale=1' in page.locator('meta[name=viewport]').get_attribute('content')
    assert 'user-scalable=no' in page.locator('meta[name=viewport]').get_attribute('content')
    assert page.evaluate("getComputedStyle(document.body).touchAction")=='pan-x pan-y'
    assert page.evaluate("getComputedStyle(document.querySelector('header .brand')).userSelect")=='none'
    page.wait_for_function("document.readyState === 'complete'")
    assert page.evaluate("""() => {
        const el=document.querySelector('header .brand');
        const canceled=e=>!el.dispatchEvent(e);
        return canceled(new Event('selectstart',{bubbles:true,cancelable:true})) &&
          canceled(new Event('dragstart',{bubbles:true,cancelable:true})) &&
          canceled(new MouseEvent('dblclick',{bubbles:true,cancelable:true})) &&
          canceled(new WheelEvent('wheel',{bubbles:true,cancelable:true,ctrlKey:true})) &&
          !canceled(new WheelEvent('wheel',{bubbles:true,cancelable:true})) &&
          canceled(new Event('gesturestart',{bubbles:true,cancelable:true})) &&
          canceled(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,ctrlKey:true,key:'+'}));
    }""")
    # Real Chromium DevTools multi-touch gesture: viewport remains at initial scale.
    cdp=page.context.new_cdp_session(page)
    cdp.send('Input.synthesizePinchGesture',{'x':195,'y':140,'scaleFactor':1.5,'gestureSourceType':'touch'})
    assert abs(page.evaluate('visualViewport.scale')-1)<0.01
    cdp.detach()

def browser_test():
 with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,headless=True,args=['--no-sandbox'])
    owner=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    page=owner.new_page();errs=[];page.on('pageerror',lambda e:errs.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto(BASE);page.wait_for_selector('#grid .day')
    verify_gestures(page)
    page.click('#add')
    assert page.locator('label:has(select[name=pricing]) + #amountLabel').count()==1
    assert page.locator('#amountLabel').bounding_box()['y']<page.locator('[name=clockIn]').bounding_box()['y']
    assert page.evaluate("getComputedStyle(document.querySelector('[name=title]')).userSelect")=='text'
    page.locator('[name=title]').fill('輸入回歸測試')
    page.locator('[name=amount]').fill('5000')
    assert page.locator('[name=title]').input_value()=='輸入回歸測試'
    page.click('#cancel')
    # Calendar range selection must still work (touch pointer drag).
    cdp=owner.new_cdp_session(page)
    a=page.locator('#grid .day').nth(9).bounding_box()
    b=page.locator('#grid .day').nth(11).bounding_box()
    def touch(kind,x=None,y=None):
        cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[] if x is None else [{'x':x,'y':y}]})
    touch('touchStart',a['x']+a['width']/2,a['y']+a['height']/2)
    touch('touchMove',b['x']+b['width']/2,b['y']+b['height']/2)
    touch('touchEnd')
    page.wait_for_selector('#rangeDialog',state='visible')
    assert '共 3 天' in page.locator('#rangeText').inner_text()
    page.click('#rangeCancel')
    cdp.detach()
    print('Gestures: salary order, form editing, zoom/selection guards, 3-day touch drag PASS')
    
    page.evaluate("""localStorage.setItem('fw_calendar_v1',JSON.stringify([{id:'test-1',title:'台北展場',startDate:'2026-12-25',endDate:'2026-12-26',clockIn:'09:00',clockOut:'18:00',amount:5000,bank:'私人銀行',notes:'私人備註',pricing:'daily',status:'planned',paid:false,workHours:18,overrides:{'2026-12-26':{clockIn:'10:00'}}}]))""")
    page.reload();page.wait_for_selector('#grid .day')
    page.click('#shareOpen');page.click('#shareStart');page.wait_for_selector('#shareLinkBox',state='visible')
    link=page.locator('#shareUrl').input_value();assert len(link.split('#')[1])==64
    viewer=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True);other=viewer.new_page();other.on('pageerror',lambda e:errs.append(str(e)));other.goto(link);other.wait_for_selector('#calendar',state='visible')
    verify_gestures(other)
    assert other.locator('#grid').get_by_text('台北展場').count()==2
    assert '私人' not in other.locator('body').inner_text()
    assert '10:00 – 18:00' in other.locator('#list').inner_text()
    assert other.evaluate("localStorage.getItem('fw_calendar_v1')") is None
    # Owner makes a public-field edit. Actual app persistence invokes the sync.
    page.click('#shareClose');page.locator('.event').filter(has_text='台北展場').first.click()
    page.locator('[name=title]').fill('新台北展場');page.locator('#form .primary').click()
    page.wait_for_timeout(1000);other.click('#refresh')
    other.wait_for_selector('.event:has-text("新台北展場")')
    # Confirm the PWA shell can reload offline and keeps the original local data.
    page.evaluate('navigator.serviceWorker.ready');page.wait_for_function('!!navigator.serviceWorker.controller')
    assert page.evaluate("getComputedStyle(document.body).touchAction")=='pan-x pan-y'
    owner.set_offline(True);page.reload();page.wait_for_selector('#grid .day');assert page.locator('.event').filter(has_text='新台北展場').count()==2
    owner.set_offline(False);page.click('#shareOpen');page.click('#shareRevoke');page.wait_for_function("document.querySelector('#shareStatus').textContent.includes('已撤銷')");other.click('#refresh')
    other.wait_for_function("document.querySelector('#status').textContent.includes('撤銷')")
    assert other.locator('#calendar').is_hidden()
    assert not errs, errs
    print('Browser: mobile UI, owner sharing, isolated viewer, edit sync, offline PWA, revoke PASS')
    browser.close()

if __name__=='__main__':
    api_test()
    if '--api-only' not in sys.argv:browser_test()
