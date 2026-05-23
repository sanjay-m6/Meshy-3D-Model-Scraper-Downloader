from playwright.sync_api import sync_playwright
import time
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    print('Navigating...')
    page.goto('https://www.meshy.ai/3d-models/Emerald-Crystal-Citadel-v2-019e52e5-5074-78df-a0ae-2de8adac0862')
    time.sleep(5)
    print('Buttons:', page.evaluate('Array.from(document.querySelectorAll("button")).map(b => b.textContent)'))
    
    print('Links:', page.evaluate('Array.from(document.querySelectorAll("a")).map(a => a.href)'))
    browser.close()
