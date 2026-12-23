"""Check the pages exactly as opened from an unpacked, offline VNT kit."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
with sync_playwright() as app:
    browser = app.chromium.launch(channel="chrome", headless=True)
    for file in ("index.html", "docs/index.html"):
        page = browser.new_page(offline=True, locale="vi-VN")
        page.goto((ROOT / file).as_uri())
        page.evaluate("document.fonts.ready")
        faces = page.evaluate("Array.from(document.fonts, f => [f.family, f.weight, f.status])")
        print(file, faces)
        assert len(faces) == 5 and all(status == "loaded" for _, _, status in faces)
        assert {family for family, _, _ in faces} == {"Be Vietnam Pro", "Newsreader", "JetBrains Mono"}
        assert "B-LOC" in page.locator("#result").inner_text()
        for width in (1366, 768, 390):
            page.set_viewport_size({"width": width, "height": 900})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (file, width)
            assert page.evaluate("""() => {
                const a = getComputedStyle(document.querySelector('#code'));
                const b = getComputedStyle(document.querySelector('#color'));
                return a.fontFamily.includes('JetBrains Mono') &&
                    ['fontFamily', 'fontSize', 'lineHeight', 'fontVariantLigatures', 'letterSpacing']
                    .every(key => a[key] === b[key]);
            }"""), (file, width)
        assert page.locator('#preview mark').count() == 4
        page.locator('#corpus').fill("Long Ngo đến Bến Tre.\nBến")
        page.locator('#rules').fill("PER Long Ngo\nLOC Bến\nCITY Bến Tre")
        assert page.locator('#preview mark b').all_text_contents() == ['PER','CITY','LOC']
        for name in ['jsonl','conll','vnts']:
            with page.expect_download() as download:
                page.locator('#'+name).click()
            item = download.value
            assert item.suggested_filename == "nhan."+name
            data = item.path().read_text(encoding='utf8')
            if name == 'jsonl':
                rows = [json.loads(row) for row in data.splitlines()]
                assert rows[0]['labels'] == ['B-PER','I-PER','O','B-CITY','I-CITY','O']
                assert rows[1]['labels'] == ['B-LOC']
            elif name == 'conll':
                assert 'Bến\tB-CITY\nTre\tI-CITY' in data
            else:
                page.locator('#code').fill(data)
                page.locator('#input').fill('Long Ngo')
                page.locator('#run').click()
                assert 'B-PER | I-PER' in page.locator('#result').inner_text()
        page.locator('#rules').fill("LOC Bến Tre\nOTHER Bến Tre")
        assert page.locator('#jsonl').is_disabled()
        assert 'hai nhãn' in page.locator('#count').inner_text()
        page.close()
    browser.close()
