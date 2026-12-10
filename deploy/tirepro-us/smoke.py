import os
from playwright.sync_api import sync_playwright, expect

base=os.getenv('PILOT_URL','http://127.0.0.1:8876')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM','/tmp/chromium'),args=['--no-sandbox'])
 for width in (320,390,1440):
  page=browser.new_page(viewport={'width':width,'height':900},accept_downloads=True)
  page.set_default_timeout(6500)
  errors=[]; off_path=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('console',lambda m:errors.append(m.text) if m.type=='error' else None)
  page.on('request',lambda req:off_path.append(req.url) if not req.url.startswith(base+'/us/') else None)
  page.goto(base+'/us/',wait_until='networkidle')
  expect(page.get_by_role('heading',name='Tire management for U.S. fleets.')).to_be_visible()
  expect(page.locator('meta[name=robots]')).to_have_attribute('content','noindex,nofollow')
  page.get_by_role('button',name='Reports').click()
  with page.expect_download() as info:
   page.get_by_role('link',name='Download sample CSV').click()
  assert info.value.suggested_filename.endswith('.csv')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.get_by_role('link',name='Try Anna on sample data').click()
  expect(page.get_by_role('heading',name='Anna’s weekly yard briefing')).to_be_visible()
  expect(page.locator('#period')).to_contain_text('2026-12-04 through 2026-12-10')
  expect(page.locator('#facts')).to_contain_text('4 inspections')
  expect(page.locator('input')).to_have_count(0)
  page.get_by_role('link',name='TRK-022 · Right steer · #105').click()
  expect(page.locator('#inspection-105')).to_be_focused()
  page.get_by_role('button',name='Earlier sample week').click()
  expect(page.locator('#period')).to_contain_text('2026-11-27 through 2026-12-03')
  expect(page.locator('#facts')).to_contain_text('3 inspections')
  expect(page.locator('#inspection-105')).to_have_count(0)
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  page.get_by_role('link',name='Open cost-per-mile calculator').click()
  page.get_by_label('New tire cost (USD)').fill('400')
  page.get_by_label('Total retread costs (USD)').fill('200')
  page.get_by_label('Miles driven on that casing').fill('30000')
  page.get_by_role('button',name='Calculate').click()
  expect(page.locator('#cpm-result')).to_have_text('$0.0200')
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  assert not errors,errors
  assert not off_path,off_path
  assert page.evaluate('localStorage.length + sessionStorage.length')==0
  print(f'{width}px: /us/, Anna period/source, report, calculator; no off-prefix requests, storage, or overflow')
  page.close()
