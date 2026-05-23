from playwright.sync_api import sync_playwright
import time
import json

def investigate(url):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()

        def handle_response(response):
            try:
                if "api.meshy.ai" in response.url or "meshy.ai/api" in response.url:
                    content_type = response.headers.get("content-type", "")
                    if "application/json" in content_type:
                        print(f"--- JSON Response from: {response.url} ---")
                        data = response.json()
                        print(json.dumps(data, indent=2)[:500]) # Print first 500 chars
            except Exception as e:
                pass

        page.on("response", handle_response)
        
        print(f"Navigating to {url}")
        page.goto(url, wait_until="networkidle")
        time.sleep(5)
        browser.close()

if __name__ == "__main__":
    investigate("https://www.meshy.ai/3d-models/Emerald-Crystal-Citadel-v2-019e52e5-5074-78df-a0ae-2de8adac0862")
