// 올리기 전에 한 번: npm run release
// 버전 도장을 찍고, 인터넷 없이 열 때 필요한 파일 목록을 sw.js에 적는다.
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const walk = async dir => (await Promise.all((await readdir(join(root, dir), { withFileTypes: true })).map(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)])))).flat();

const files = ['index.html', 'style.css', 'firebase-config.js', 'manifest.webmanifest', ...(await walk('src')), ...(await walk('vendor')), ...(await walk('assets'))]
  .map(f => relative('.', f).replaceAll('\\', '/')).filter(f => !f.endsWith('.md') && f !== 'src/version.js').sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(await readFile(join(root, f)));
const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
const version = `${day.slice(2).replaceAll('-', '.')}-${hash.digest('hex').slice(0, 5)}`;

await writeFile(join(root, 'src/version.js'), `// npm run release가 채운다.\nexport const VERSION = '${version}';\n`);
const sw = await readFile(join(root, 'sw.js'), 'utf8');
const list = ['./', ...files.filter(f => f !== 'index.html'), 'src/version.js'].map(f => `  '${f}',`).join('\n');
await writeFile(join(root, 'sw.js'), sw.replace(/const VERSION = '.*?';/, `const VERSION = '${version}';`).replace(/const FILES = \[[\s\S]*?\];/, `const FILES = [\n${list}\n];`));
console.log(version, `파일 ${files.length + 1}개`);
