# 처음 여는 기기에서 3D가 뜨기 전에 보여 주는 빈 밭 사진. 밭 모양을 바꿨으면 다시 찍는다: python3 tools/field-photo.py 8099
import base64, io, pathlib, sys
from PIL import Image
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).parent.parent; port = sys.argv[1] if len(sys.argv) > 1 else '8099'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--force-color-profile=srgb'])
    pg = b.new_page(viewport={'width': 390, 'height': 335}, device_scale_factor=2)
    for season, month in dict(winter=1, spring=4, summer=7, autumn=10).items():
        pg.goto(f'http://127.0.0.1:{port}/tools/scene.html?still&n=0&month={month}'); pg.wait_for_function('window.ready === true', timeout=90000)
        url = pg.evaluate("scene.update({ ...info, sets: {}, friends: [] }), scene.photo().replace(/^/, '')")
        im = Image.open(io.BytesIO(base64.b64decode(url.split(',')[1]))); im.save(root / f'assets/field-{season}.webp', quality=72, method=6); print(season, im.size)
    b.close()
