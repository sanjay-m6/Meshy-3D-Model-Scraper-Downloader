from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import os
import time
import json
import subprocess
import requests
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

app = Flask(__name__)
CORS(app)

def download_and_decompile(meshy_url, task_id):
    downloads_dir = os.path.join(os.getcwd(), "downloads")
    os.makedirs(downloads_dir, exist_ok=True)
    
    meshy_filename = f"{task_id}.meshy"
    glb_filename = f"{task_id}.glb"
    
    meshy_path = os.path.join(downloads_dir, meshy_filename)
    glb_path = os.path.join(downloads_dir, glb_filename)
    
    # If already compiled, return the local serve url directly!
    if os.path.exists(glb_path):
        return f"http://localhost:5000/downloads/{glb_filename}"
        
    print(f"[*] Downloading .meshy file for task {task_id} from {meshy_url}...")
    try:
        # Download the file
        r = requests.get(meshy_url, stream=True)
        r.raise_for_status()
        with open(meshy_path, 'wb') as f:
            for chunk in r.iter_content(chunk_size=8192):
                f.write(chunk)
                
        print(f"[*] Running decompiler on {meshy_path}...")
        # Call Node decompiler
        decompiler_script = os.path.join(os.getcwd(), "decompiler", "decompile.mjs")
        res = subprocess.run(
            ["node", decompiler_script, meshy_path, glb_path],
            capture_output=True,
            text=True
        )
        
        if res.returncode != 0:
            print(f"[-] Decompiler error: {res.stderr}")
            raise Exception(f"Decompiler failed: {res.stderr}")
            
        print(f"[+] Successfully compiled {glb_path}")
        
        # Natively compile OBJ and STL files offline synchronously so they are ready instantly!
        try:
            print(f"[*] Running multi-format offline compiler for {glb_path}...")
            converter_script = os.path.join(os.getcwd(), "decompiler", "glb_converter.py")
            res_conv = subprocess.run(
                ["python", converter_script, glb_path, task_id, downloads_dir],
                capture_output=True,
                text=True
            )
            if res_conv.returncode == 0:
                print("[+] Offline OBJ and STL compilation completed successfully!")
            else:
                print(f"[-] Offline compilation failed: {res_conv.stderr}")
        except Exception as conv_err:
            print(f"[-] Offline conversion failed: {conv_err}")
        
        # Clean up .meshy file
        if os.path.exists(meshy_path):
            os.remove(meshy_path)
            
        return f"http://localhost:5000/downloads/{glb_filename}"
    except Exception as e:
        print(f"[-] Download/decompile failed: {e}")
        # Clean up on failure
        if os.path.exists(meshy_path):
            os.remove(meshy_path)
        return meshy_url # Fallback to original url on failure

def get_available_formats(task_id):
    downloads_dir = os.path.join(os.getcwd(), "downloads")
    formats = {
        'glb': None,
        'fbx': None,
        'obj': None,
        'usdz': None,
        'stl': None,
        'blend': None,
        '3mf': None,
        'dxf': None
    }
    if not os.path.exists(downloads_dir):
        return formats
        
    for ext in formats.keys():
        filename = f"{task_id}.{ext}"
        filepath = os.path.join(downloads_dir, filename)
        if os.path.exists(filepath):
            formats[ext] = f"http://localhost:5000/downloads/{filename}"
            
    return formats

def download_format_file(url, task_id, ext):
    downloads_dir = os.path.join(os.getcwd(), "downloads")
    os.makedirs(downloads_dir, exist_ok=True)
    
    filename = f"{task_id}.{ext}"
    filepath = os.path.join(downloads_dir, filename)
    
    # If already downloaded, return local serve url
    if os.path.exists(filepath):
        return f"http://localhost:5000/downloads/{filename}"
        
    print(f"[*] Downloading {ext} file for task {task_id} from {url}...")
    try:
        r = requests.get(url, stream=True)
        r.raise_for_status()
        with open(filepath, 'wb') as f:
            for chunk in r.iter_content(chunk_size=8192):
                f.write(chunk)
        print(f"[+] Download complete: {filepath}")
        return f"http://localhost:5000/downloads/{filename}"
    except Exception as e:
        print(f"[-] Download failed: {e}")
        if os.path.exists(filepath):
            os.remove(filepath)
        return url

def request_format_download(url, task_id, fmt):
    print(f"[*] Dynamically requesting format {fmt} for task {task_id} at {url}")
    
    downloads_dir = os.path.join(os.getcwd(), "downloads")
    os.makedirs(downloads_dir, exist_ok=True)
    filename = f"{task_id}.{fmt}"
    filepath = os.path.join(downloads_dir, filename)
    
    # If already downloaded, return local serve url
    if os.path.exists(filepath):
        return f"http://localhost:5000/downloads/{filename}"
        
    # Compile OBJ/STL locally on-the-fly if GLB exists
    if fmt in ['obj', 'stl']:
        glb_path = os.path.join(downloads_dir, f"{task_id}.glb")
        if os.path.exists(glb_path):
            try:
                from decompiler.glb_converter import convert_glb_to_formats
                print(f"[*] GLB file exists on disk. Running fast local compilation of {fmt} on-the-fly...")
                success = convert_glb_to_formats(glb_path, task_id, downloads_dir)
                if success and os.path.exists(filepath):
                    return f"http://localhost:5000/downloads/{filename}"
            except Exception as compile_err:
                print(f"[-] Fast local compile failed: {compile_err}")
        
    intercepted_url = [None]
    
    with sync_playwright() as p:
        user_data_dir = os.path.join(os.getcwd(), "meshy_browser_profile")
        context = p.chromium.launch_persistent_context(user_data_dir, headless=False)
        page = context.new_page()
        
        def handle_response(response):
            try:
                res_url = response.url
                parsed_path = urlparse(res_url).path.lower()
                
                # Check for mesh export task response JSON
                if 'api.meshy.ai/web/public/v2/tasks' in res_url:
                    content_type = response.headers.get("content-type", "")
                    if "application/json" in content_type:
                        data = response.json()
                        if data.get('code') == 'OK' and 'result' in data:
                            res = data['result']
                            task_type = res.get('task_type', '')
                            if task_type == 'mesh_export' or 'export' in task_type:
                                parent_id = res.get('args', {}).get('task_id')
                                res_fmt = res.get('args', {}).get('format', '').lower()
                                model_url = res.get('result', {}).get('modelUrl')
                                if parent_id == task_id and res_fmt == fmt and model_url:
                                    intercepted_url[0] = model_url
                                    print(f"[+] Dynamic Intercepted via JSON: {model_url}")
                                    
                # Intercept if URL matches the extension and contains task_id or similar uuid pattern
                if (f".{fmt}" in parsed_path or f"format={fmt}" in res_url) and (task_id in res_url or 'api.meshy.ai' in res_url):
                    intercepted_url[0] = res_url
                    print(f"[+] Dynamic Intercepted format {fmt} URL: {res_url}")
            except Exception as e:
                print(f"[-] Dynamic handle_response error: {e}")
                
        def handle_download(download):
            try:
                download_url = download.url
                print(f"[+] Playwright Download event captured URL: {download_url}")
                if (f".{fmt}" in download_url.lower() or f"format={fmt}" in download_url.lower()):
                    intercepted_url[0] = download_url
            except Exception as e:
                print(f"[-] Download handler error: {e}")
                
        page.on("response", handle_response)
        page.on("download", handle_download)
        
        print(f"[*] Navigating to {url}")
        try:
            page.goto(url, wait_until="networkidle", timeout=60000)
            time.sleep(4)
            
            # Look for Download button and click it
            download_clicked = False
            buttons = page.query_selector_all("button")
            for btn in buttons:
                text = btn.text_content().strip().lower()
                if 'download' in text:
                    print(f"[*] Clicking Download button...")
                    btn.click()
                    time.sleep(2)
                    download_clicked = True
                    break
                    
            if not download_clicked:
                try:
                    page.locator("text=Download").first.click()
                    time.sleep(2)
                except Exception as e:
                    print(f"[-] Download locator click failed: {e}")
                    
            # Now click the format in the dropdown menu
            format_clicked = False
            try:
                fmt_upper = fmt.upper()
                selectors = [
                    f"text={fmt_upper}",
                    f"button:has-text('{fmt_upper}')",
                    f"li:has-text('{fmt_upper}')",
                    f"div:has-text('{fmt_upper}')",
                    f"span:has-text('{fmt_upper}')"
                ]
                
                for selector in selectors:
                    loc = page.locator(selector)
                    count = loc.count()
                    for i in range(count):
                        el = loc.nth(i)
                        if el.is_visible():
                            print(f"[*] Found candidate element for format {fmt}: '{el.text_content().strip()}' using selector '{selector}'")
                            el.click()
                            time.sleep(5)
                            format_clicked = True
                            break
                    if format_clicked:
                        break
                        
                if not format_clicked:
                    selectors_alt = [
                        f"text={fmt.lower()}",
                        f"text={fmt.capitalize()}"
                    ]
                    for selector in selectors_alt:
                        loc = page.locator(selector)
                        count = loc.count()
                        for i in range(count):
                            el = loc.nth(i)
                            if el.is_visible():
                                print(f"[*] Found candidate element (alt) for format {fmt}: '{el.text_content().strip()}'")
                                el.click()
                                time.sleep(5)
                                format_clicked = True
                                break
                        if format_clicked:
                            break
            except Exception as e:
                print(f"[-] Dropdown click error: {e}")
                
            time.sleep(5) # Wait for network requests
        except Exception as e:
            print(f"[-] Playwright session failed: {e}")
        finally:
            context.close()
        
    if intercepted_url[0]:
        # Download and cache it
        return download_format_file(intercepted_url[0], task_id, fmt)
        
    if os.path.exists(filepath):
        return f"http://localhost:5000/downloads/{filename}"
        
    return None

def scrape_meshy_url(url):
    print(f"[*] Starting advanced scrape for {url}")
    
    # Extract task_id from page URL if present
    page_task_id = None
    parsed_url = urlparse(url)
    path_parts = parsed_url.path.split('/')
    for part in path_parts:
        if '-' in part:
            subparts = part.split('-')
            if len(subparts) >= 5:
                uuid_candidate = '-'.join(subparts[-5:])
                if len(uuid_candidate) == 36:
                    page_task_id = uuid_candidate
                    print(f"[+] Extracted page task_id from URL: {page_task_id}")
                    break
                    
    scraped_data = []
    seen_urls = set()
    export_mappings = {} # original_task_id -> { format -> url }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        user_data_dir = os.path.join(os.getcwd(), "meshy_browser_profile")
        context = p.chromium.launch_persistent_context(user_data_dir, headless=False)
        page = context.new_page()

        # We will collect tasks
        tasks_data = {}
        
        def handle_response(response):
            try:
                res_url = response.url
                # Capture task details or export task details
                if 'api.meshy.ai/web/public/v2/tasks/' in res_url or 'api.meshy.ai/openapi/v1/tasks/' in res_url or 'api.meshy.ai/web/public/v2/tasks' in res_url:
                    content_type = response.headers.get("content-type", "")
                    if "application/json" in content_type:
                        data = response.json()
                        if data.get('code') == 'OK' and 'result' in data:
                            res = data['result']
                            
                            # Check if mesh export task
                            task_type = res.get('task_type', '')
                            if task_type == 'mesh_export' or 'export' in task_type:
                                parent_id = res.get('args', {}).get('task_id')
                                fmt = res.get('args', {}).get('format', '').lower()
                                model_url = res.get('result', {}).get('modelUrl')
                                if parent_id and fmt and model_url:
                                    if parent_id not in export_mappings:
                                        export_mappings[parent_id] = {}
                                    export_mappings[parent_id][fmt] = model_url
                                    print(f"[+] Intercepted mesh export task: {parent_id} -> {fmt} : {model_url}")
                            else:
                                # Regular task
                                task_id = res.get('id')
                                if task_id:
                                    prompt = "Unknown"
                                    if 'args' in res and 'draft' in res['args'] and res['args']['draft']:
                                        prompt = res['args']['draft'].get('prompt', 'Unknown')
                                    elif 'args' in res:
                                        prompt = res['args'].get('prompt', 'Unknown')
                                        
                                    thumbnail = None
                                    model_url = None
                                    
                                    if 'result' in res and res['result']:
                                        thumbnail = res['result'].get('previewUrl')
                                        if 'texture' in res['result'] and res['result']['texture']:
                                            model_url = res['result']['texture'].get('modelUrl')
                                        elif 'modelUrl' in res['result']:
                                            model_url = res['result'].get('modelUrl')
                                            
                                    author = "Unknown"
                                    if 'author' in res and res['author']:
                                        author = res['author'].get('nickname', 'Unknown')
                                    
                                    tasks_data[task_id] = {
                                        'id': task_id,
                                        'prompt': prompt,
                                        'thumbnail': thumbnail,
                                        'model_url': model_url,
                                        'author': author
                                    }
                                    print(f"[+] Intercepted metadata for task: {task_id}")

                # Capture any of the 8 model extensions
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
                    if res_url not in seen_urls:
                        seen_urls.add(res_url)
                        print(f"[+] Intercepted Raw 3D Model Link: {res_url}")
                        
                    if page_task_id:
                        ext = None
                        for k in ['glb', 'fbx', 'obj', 'usdz', 'stl', 'blend', '3mf', 'dxf']:
                            if f".{k}" in parsed_path or (k == 'glb' and '.meshy' in parsed_path):
                                ext = k
                                break
                        if ext:
                            if page_task_id not in export_mappings:
                                export_mappings[page_task_id] = {}
                            export_mappings[page_task_id][ext] = res_url
                            print(f"[+] Direct URL mapped page task {page_task_id}: {ext} -> {res_url}")
            except Exception as e:
                print(f"[-] Scraper response handler error: {e}")

        def handle_download(download):
            try:
                download_url = download.url
                print(f"[+] Scraper Download event captured URL: {download_url}")
                if download_url not in seen_urls:
                    seen_urls.add(download_url)
            except Exception as e:
                print(f"[-] Scraper download handler error: {e}")
                
        page.on("response", handle_response)
        page.on("download", handle_download)
        
        print(f"[*] Navigating to {url}")
        try:
            page.goto(url, wait_until="networkidle", timeout=60000)
            time.sleep(3)
            
            # Try to click download buttons to trigger ALL formats generation and interception automatically!
            try:
                # We want to automatically generate and download all 7 formats from the dropdown
                target_formats = ['fbx', 'obj', 'usdz', 'stl', 'blend', '3mf', 'dxf']
                
                for fmt in target_formats:
                    # Look for the primary download button on each iteration (in case the DOM refreshed)
                    buttons = page.query_selector_all("button")
                    download_btn = None
                    for btn in buttons:
                        text = btn.text_content().strip().lower()
                        if 'download' in text:
                            download_btn = btn
                            break
                            
                    if not download_btn:
                        try:
                            download_btn = page.locator("text=Download").first
                        except:
                            pass
                            
                    if download_btn:
                        print(f"[*] Clicking primary Download button to trigger {fmt.upper()} option...")
                        try:
                            download_btn.click()
                            time.sleep(2)
                        except Exception as click_err:
                            print(f"[-] Failed to click Download button: {click_err}")
                            continue
                            
                        # Now locate and click this format option inside the open dropdown
                        format_clicked = False
                        try:
                            fmt_upper = fmt.upper()
                            selectors = [
                                f"text={fmt_upper}",
                                f"button:has-text('{fmt_upper}')",
                                f"li:has-text('{fmt_upper}')",
                                f"div:has-text('{fmt_upper}')",
                                f"span:has-text('{fmt_upper}')"
                            ]
                            for selector in selectors:
                                loc = page.locator(selector)
                                count = loc.count()
                                for i in range(count):
                                    el = loc.nth(i)
                                    if el.is_visible():
                                        print(f"[*] Found {fmt_upper} option. Triggering dynamic generation...")
                                        el.click()
                                        time.sleep(6) # Give it plenty of time to start generating and intercept the network request
                                        format_clicked = True
                                        break
                                if format_clicked:
                                    break
                        except Exception as opt_err:
                            print(f"[-] Format option {fmt} click failed: {opt_err}")
            except Exception as e:
                print(f"[-] Auto multi-format scraper click-loop failed: {e}")
            
            # Scroll to bottom repeatedly to trigger infinite scroll
            for _ in range(5):
                page.evaluate("window.scrollBy(0, document.body.scrollHeight)")
                time.sleep(2)
        except Exception as e:
            print(f"[-] Note: Page load timed out or had an issue: {e}")

        time.sleep(3) # Wait a bit for pending requests
        
        context.close()
        browser.close()

    # Consolidate results
    for task_id, info in tasks_data.items():
        best_url = info['model_url'] # Default fallback to .meshy
        
        formats_map = get_available_formats(task_id)
        
        # Map any intercepted export mappings
        if task_id in export_mappings:
            for fmt, u in export_mappings[task_id].items():
                if not formats_map[fmt]:
                    if fmt == 'glb' and ('.meshy' in u or 'model.meshy' in u):
                        local_glb_url = download_and_decompile(u, task_id)
                        formats_map['glb'] = local_glb_url
                    else:
                        local_format_url = download_format_file(u, task_id, fmt)
                        formats_map[fmt] = local_format_url
                    print(f"[+] Successfully mapped task {task_id} from export mappings to format {fmt}: {u}")
        
        # Prioritize any actual 3D model formats intercepted for this task (fallback)
        for u in list(seen_urls):
            if task_id in u:
                parsed_path = urlparse(u).path.lower()
                ext = None
                for k in formats_map.keys():
                    if f".{k}" in parsed_path or (k == 'glb' and '.meshy' in parsed_path):
                        ext = k
                        break
                if ext and not formats_map[ext]:
                    if ext == 'glb' and ('.meshy' in u or 'model.meshy' in u):
                        local_glb_url = download_and_decompile(u, task_id)
                        formats_map['glb'] = local_glb_url
                    else:
                        local_format_url = download_format_file(u, task_id, ext)
                        formats_map[ext] = local_format_url
                    print(f"[+] Successfully matched task {task_id} to format {ext}: {u}")
                    seen_urls.remove(u)
                    
        # Fallback compilation if GLB is not cached but model_url exists
        if not formats_map['glb'] and info['model_url']:
            local_glb_url = download_and_decompile(info['model_url'], task_id)
            
        # Refresh the formats map so it grabs OBJ, STL, GLB and any newly downloaded formats!
        formats_map = get_available_formats(task_id)
        
        scraped_data.append({
            'type': 'task',
            'id': task_id,
            'url': formats_map['glb'] or info['model_url'],
            'formats': formats_map,
            'prompt': info['prompt'],
            'thumbnail': info['thumbnail'],
            'author': info['author']
        })
        if info['model_url'] in seen_urls:
            seen_urls.remove(info['model_url'])
            
    # Add any raw models that weren't linked to a task
    for u in seen_urls:
        parsed_path = urlparse(u).path.lower()
        ext = 'glb'
        for k in get_available_formats('dummy').keys():
            if f".{k}" in parsed_path:
                ext = k
                break
        
        scraped_data.append({
            'type': 'raw',
            'id': os.path.basename(urlparse(u).path),
            'url': u,
            'formats': {ext: u},
            'prompt': 'Raw Extracted Model',
            'thumbnail': None,
            'author': 'Unknown'
        })

    return scraped_data

@app.route('/api/scrape', methods=['POST'])
def api_scrape():
    data = request.json
    url = data.get('url')
    
    if not url:
        return jsonify({"error": "URL is required"}), 400
        
    try:
        results = scrape_meshy_url(url)
        if not results:
            return jsonify({"error": "No 3D model was found. Please ensure you are logged in if it's a private workspace, or wait longer."}), 404
            
        return jsonify({"success": True, "models": results})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/request_format', methods=['POST'])
def api_request_format():
    data = request.json
    url = data.get('url')
    task_id = data.get('task_id')
    fmt = data.get('format')
    
    if not url or not task_id or not fmt:
        return jsonify({"error": "URL, task_id, and format are required"}), 400
        
    try:
        local_url = request_format_download(url, task_id, fmt)
        if not local_url:
            return jsonify({"error": f"Failed to capture {fmt} format dynamically."}), 404
            
        return jsonify({"success": True, "url": local_url})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/check_formats', methods=['POST'])
def api_check_formats():
    data = request.json
    task_id = data.get('task_id')
    if not task_id:
        return jsonify({"error": "task_id is required"}), 400
    formats = get_available_formats(task_id)
    return jsonify({"success": True, "formats": formats})

@app.route('/downloads/<path:filename>')
def serve_download(filename):
    return send_from_directory('downloads', filename, as_attachment=True)

if __name__ == '__main__':
    print("[*] Starting advanced backend server on http://localhost:5000")
    app.run(port=5000)
