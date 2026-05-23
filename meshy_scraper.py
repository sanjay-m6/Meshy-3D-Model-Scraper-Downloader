import os
import sys
import time
import requests
import subprocess
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

def download_file(url, folder="downloads"):
    if not os.path.exists(folder):
        os.makedirs(folder)
    
    # Extract filename from url
    parsed = urlparse(url)
    filename = os.path.basename(parsed.path)
    if not filename:
        filename = "model.glb"
        
    is_meshy = filename.endswith('.meshy')
    if is_meshy:
        # We will save .meshy temporarily, and output .glb
        meshy_filename = filename
        glb_filename = filename.replace('.meshy', '.glb')
        filepath = os.path.join(folder, meshy_filename)
        final_filepath = os.path.join(folder, glb_filename)
    else:
        filepath = os.path.join(folder, filename)
        final_filepath = filepath
        
    print(f"\n[+] Downloading model to {filepath}...")
    
    try:
        response = requests.get(url, stream=True)
        response.raise_for_status()
        with open(filepath, 'wb') as f:
            for chunk in response.iter_content(chunk_size=8192):
                f.write(chunk)
        print(f"[+] Download complete: {filepath}")
        
        if is_meshy:
            print(f"[*] Running decompiler on {filepath}...")
            decompiler_script = os.path.join(os.getcwd(), "decompiler", "decompile.mjs")
            res = subprocess.run(
                ["node", decompiler_script, filepath, final_filepath],
                capture_output=True,
                text=True
            )
            if res.returncode != 0:
                print(f"[-] Decompiler error: {res.stderr}")
                raise Exception(f"Decompression failed: {res.stderr}")
            print(f"[+] Successfully compiled GLB to: {final_filepath}")
            # Clean up the original .meshy file
            if os.path.exists(filepath):
                os.remove(filepath)
    except Exception as e:
        print(f"[-] Failed to download/compile file: {e}")

def main():
    if len(sys.argv) < 2:
        url = input("Enter the Meshy.ai URL to scrape: ").strip()
    else:
        url = sys.argv[1]

    if not url:
        print("[-] URL cannot be empty.")
        return

    print("[*] Starting Playwright browser to intercept the model file...")
    print("[*] A browser window will open. If you need to log in, please do so.")
    
    with sync_playwright() as p:
        # Launching in non-headless mode so the user can login if it's their private workspace
        browser = p.chromium.launch(headless=False)
        
        # Use a persistent context so login sessions (cookies) are saved across runs
        user_data_dir = os.path.join(os.getcwd(), "meshy_browser_profile")
        context = p.chromium.launch_persistent_context(user_data_dir, headless=False)
        
        page = context.new_page()
        
        download_urls = []

        def handle_response(response):
            try:
                res_url = response.url
                parsed_path = urlparse(res_url).path.lower()
                is_3d_model = (
                    parsed_path.endswith('.glb') or
                    parsed_path.endswith('.fbx') or
                    parsed_path.endswith('.obj') or
                    parsed_path.endswith('.usdz') or
                    parsed_path.endswith('.stl') or
                    parsed_path.endswith('.blend') or
                    parsed_path.endswith('.3mf') or
                    parsed_path.endswith('.dxf') or
                    parsed_path.endswith('.meshy') or
                    'model.meshy' in res_url
                )
                if is_3d_model and 'webapp-assets' not in res_url:
                    if res_url not in download_urls:
                        download_urls.append(res_url)
                        print(f"\n[+] Intercepted 3D Model URL: {res_url}")
            except Exception:
                pass

        page.on("response", handle_response)
        
        print(f"[*] Navigating to {url}")
        try:
            page.goto(url, wait_until="networkidle", timeout=60000)
        except Exception as e:
            print(f"[-] Note: Page load timed out or had an issue: {e}")

        print("[*] Waiting for model to load on the page (10 seconds)...")
        time.sleep(10)
        
        context.close()
        browser.close()

    if download_urls:
        print(f"\n[*] Found {len(download_urls)} model(s). Downloading...")
        for file_url in download_urls:
            download_file(file_url)
    else:
        print("\n[-] No 3D models were intercepted. The model might not have loaded, or you may need to log in to access your workspace.")

if __name__ == "__main__":
    main()
