import requests
import re
import os
from bs4 import BeautifulSoup
from concurrent.futures import ThreadPoolExecutor, as_completed

def check_script(s_url):
    if s_url.startswith('/'):
        s_url = 'https://www.meshy.ai' + s_url
    try:
        r = requests.get(s_url, timeout=10)
        js = r.text
        if '.meshy' in js or 'model.meshy' in js:
            return s_url, js
    except Exception as e:
        pass
    return None

def run():
    url = 'https://www.meshy.ai/3d-models/Emerald-Crystal-Citadel-v2-019e52e5-5074-78df-a0ae-2de8adac0862'
    r = requests.get(url)
    soup = BeautifulSoup(r.text, 'html.parser')

    scripts = [s.get('src') for s in soup.find_all('script') if s.get('src')]
    print(f"[*] Found {len(scripts)} scripts. Searching concurrently...")

    matches = []
    with ThreadPoolExecutor(max_workers=30) as executor:
        futures = {executor.submit(check_script, s_url): s_url for s_url in scripts}
        for fut in as_completed(futures):
            res = fut.result()
            if res:
                s_url, js = res
                print(f"[+] Found '.meshy' match in: {s_url}")
                matches.append((s_url, js))

    output_path = r"C:\Users\sanja\.gemini\antigravity-ide\brain\bf9e8caf-69b7-4f72-9a05-9e480643405c\scratch\meshy_js_occurrences.txt"
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    with open(output_path, "w", encoding="utf-8") as out:
        for s_url, js in matches:
            out.write(f"\n=== MATCH: {s_url} ===\n")
            for m in re.finditer(r'\.meshy|model\.meshy', js):
                start = max(0, m.start() - 400)
                end = min(len(js), m.end() + 400)
                out.write("--- OCCURRENCE ---\n")
                out.write(js[start:end] + "\n")

    print("[*] Done! Written all occurrences to:", output_path)

if __name__ == "__main__":
    run()
