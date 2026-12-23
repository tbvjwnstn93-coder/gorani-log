"""제목용 글꼴(Kirang Haerang)에서 앱이 실제로 쓰는 글자만 골라 assets/fonts/sign.woff2 한 장으로 만든다.

쓰는 법: npm i @fontsource/kirang-haerang 을 한 폴더에서 하고, python3 tools/fonts.py <그 폴더>/node_modules
화면 글을 고쳐서 새 글자가 생기면 다시 돌린다. 빠진 글자는 본문 글꼴로 보이므로 급한 일은 아니다.
"""
import glob, io, os, re, sys
from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
pkg = os.path.join(sys.argv[1], '@fontsource/kirang-haerang')

chars = set(map(chr, range(0x20, 0x7f))) | set('×')
for path in glob.glob(f'{root}/src/**/*.js', recursive=True) + [f'{root}/index.html']:
    chars |= {c for c in open(path, encoding='utf8').read() if '가' <= c <= '힣'}
chars |= set('월화수목금토일년분초시간회세트')
# 종목, 루틴, 체육관 이름은 직접 짓는 것이라 어떤 글자가 올지 모른다. 흔히 쓰는 2,350자를 모두 넣는다.
chars |= {bytes([a, b]).decode('euc-kr') for a in range(0xB0, 0xC9) for b in range(0xA1, 0xFF)}

css = open(f'{pkg}/index.css', encoding='utf8').read()
parts, covered = [], set()
for face in re.findall(r'@font-face\s*{(.*?)}', css, re.S):
    ranges = re.search(r'unicode-range:\s*([^;]+)', face).group(1)
    file = re.search(r'url\(\./files/([^)]+\.woff2)\)', face).group(1)
    codes = set()
    for r in ranges.split(','):
        a, _, b = r.strip()[2:].partition('-')
        codes |= set(range(int(a, 16), int(b or a, 16) + 1))
    want = {ord(c) for c in chars} & codes - covered
    if not want:
        continue
    font = TTFont(f'{pkg}/files/{file}')
    want &= set(font.getBestCmap())
    if not want:
        continue
    opt = subset.Options(); opt.layout_features = []; opt.hinting = False; opt.name_IDs = [1, 2, 4, 6]; opt.notdef_outline = True
    s = subset.Subsetter(opt); s.populate(unicodes=want); s.subset(font)
    buf = io.BytesIO(); font.flavor = None; font.save(buf); buf.seek(0)
    parts.append(buf); covered |= want

tmp = []
for i, buf in enumerate(parts):
    path = f'/tmp/sign-{i}.ttf'; open(path, 'wb').write(buf.read()); tmp.append(path)
out = Merger().merge(tmp)
out.flavor = 'woff2'
out.save(f'{root}/assets/fonts/sign.woff2')
missing = sorted(c for c in chars if ord(c) not in covered)
print(len(covered), '글자', os.path.getsize(f'{root}/assets/fonts/sign.woff2'), 'bytes', '없는 글자:', ''.join(missing))
for p in tmp: os.remove(p)
