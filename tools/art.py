"""고라니 스티커와 앱 아이콘을 만든다. 크롬(플레이라이트)과 Pillow가 필요하다.
   쓰는 법: node tools/serve.mjs 8099 를 켜 두고  python3 tools/art.py [포트] [이름 ...]"""
import base64, io, pathlib, sys
from PIL import Image
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
port = 8099
want = sys.argv[1:]
if want and want[0].isdigit(): port = int(want.pop(0))
(root / 'assets/stickers').mkdir(parents=True, exist_ok=True); (root / 'assets/icons').mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--force-color-profile=srgb'])
    page = b.new_page(); page.on('pageerror', lambda e: print('오류', e))
    page.goto(f'http://127.0.0.1:{port}/tools/art.html'); page.wait_for_function('window.ready === true', timeout=60000)
    run = []
    for name in page.evaluate('names'):
        if want and name not in want and not (name.startswith('run-') and 'run' in want): continue
        im = Image.open(io.BytesIO(base64.b64decode(page.evaluate('n => take(n)', name).split(',')[1])))
        im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
        if name.startswith('icon'):
            im = im.convert('RGB')
            if name == 'icon-maskable': im.save(root / 'assets/icons/icon-maskable.png')
            else:
                im.save(root / 'assets/icons/icon-512.png')
                im.resize((192, 192), Image.LANCZOS).save(root / 'assets/icons/icon-192.png'); im.resize((180, 180), Image.LANCZOS).save(root / 'assets/icons/apple-180.png')
        elif name.startswith('run-'): run.append(im)   # 달리는 그림은 한 줄로 이어 붙인다
        else: im.save(root / f'assets/stickers/{name}.webp', quality=84, method=6)
    if run:
        strip = Image.new('RGBA', (sum(i.width for i in run), run[0].height))
        for i, im in enumerate(run): strip.paste(im, (i * im.width, 0))
        strip.save(root / 'assets/stickers/run.webp', quality=84, method=6)
    b.close()
print('끝')
