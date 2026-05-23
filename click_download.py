from playwright.sync_api import sync_playwright
import time

def run():
    with sync_playwright() as p:
        # Open in headless=False so we can see what's happening or troubleshoot
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()

        # Log all network requests
        def handle_response(response):
            # Print any responses containing .glb, .fbx, .obj or task download APIs
            url = response.url
            if '.glb' in url or '.fbx' in url or '.obj' in url or 'download' in url or 'tasks' in url:
                print(f"Network: {response.status} | {url}")
                try:
                    if 'application/json' in response.headers.get('content-type', ''):
                        print(response.json())
                except:
                    pass

        page.on("response", handle_response)

        print("Navigating to model page...")
        page.goto("https://www.meshy.ai/3d-models/Emerald-Crystal-Citadel-v2-019e52e5-5074-78df-a0ae-2de8adac0862", wait_until="networkidle")
        time.sleep(3)

        # Print all buttons to locate the download button
        buttons = page.query_selector_all("button")
        print(f"Found {len(buttons)} buttons.")
        for i, btn in enumerate(buttons):
            text = btn.text_content().strip()
            print(f"Button {i}: '{text}'")
            if 'download' in text.lower():
                print(f"--> Found Download Button! Clicking button {i}...")
                btn.click()
                time.sleep(5)
                break
        
        # Also try to click download via a specific icon/text selector if not found
        try:
            download_btn = page.locator("text=Download")
            if download_btn.count() > 0:
                print("Clicking 'Download' text locator...")
                download_btn.click()
                time.sleep(5)
        except Exception as e:
            print("Locator click failed:", e)

        browser.close()

if __name__ == "__main__":
    run()
