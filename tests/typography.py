"""Check the pages exactly as opened from an unpacked, offline VNT kit."""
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
        page.close()
    browser.close()
