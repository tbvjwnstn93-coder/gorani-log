// 인터넷이 없어도 열리게 앱 파일을 기기에 담아 둔다. 기록 자체는 여기서 다루지 않는다(Firestore와 기기 저장소가 맡는다).
// VERSION과 FILES는 npm run release가 채운다. 손으로 고치지 않는다.
const VERSION = '26.12.23-d6a8c';
const FILES = [
  './',
  'assets/fonts/NanumSquareRoundB.woff2',
  'assets/fonts/NanumSquareRoundEB.woff2',
  'assets/fonts/NanumSquareRoundR.woff2',
  'assets/fonts/sign.woff2',
  'assets/grass-edge.svg',
  'assets/grass-stub.svg',
  'assets/grass-tall.svg',
  'assets/icons/apple-180.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable.png',
  'assets/stickers/bite-1.webp',
  'assets/stickers/bite-2.webp',
  'assets/stickers/bite-3.webp',
  'assets/stickers/cheer.webp',
  'assets/stickers/done.webp',
  'assets/stickers/graze.webp',
  'assets/stickers/hello.webp',
  'assets/stickers/hurdle-cabbage.webp',
  'assets/stickers/hurdle-corn.webp',
  'assets/stickers/hurdle-ditch.webp',
  'assets/stickers/hurdle-fence.webp',
  'assets/stickers/hurdle-greenhouse.webp',
  'assets/stickers/hurdle-house.webp',
  'assets/stickers/hurdle-hut.webp',
  'assets/stickers/hurdle-jars.webp',
  'assets/stickers/hurdle-moon.webp',
  'assets/stickers/hurdle-pole.webp',
  'assets/stickers/hurdle-scarecrow.webp',
  'assets/stickers/hurdle-tractor.webp',
  'assets/stickers/hurdle-tree.webp',
  'assets/stickers/hurdle-windmill.webp',
  'assets/stickers/rest.webp',
  'assets/stickers/shy.webp',
  'assets/stickers/stage-0.webp',
  'assets/stickers/stage-1.webp',
  'assets/stickers/stage-2.webp',
  'assets/stickers/stage-3.webp',
  'assets/stickers/stage-4.webp',
  'assets/stickers/stage-5.webp',
  'assets/stickers/stage-6.webp',
  'assets/stickers/think.webp',
  'firebase-config.js',
  'manifest.webmanifest',
  'src/app.js',
  'src/data/cloud.js',
  'src/data/day-writer.js',
  'src/data/demo.js',
  'src/data/kv.js',
  'src/data/store.js',
  'src/lib/brands.js',
  'src/lib/buddy-import.js',
  'src/lib/bundle.js',
  'src/lib/classify.js',
  'src/lib/dates.js',
  'src/lib/defaults.js',
  'src/lib/field.js',
  'src/lib/history.js',
  'src/lib/login-id.js',
  'src/lib/muscles.js',
  'src/lib/records.js',
  'src/lib/search.js',
  'src/lib/share-text.js',
  'src/lib/units.js',
  'src/lib/weekly.js',
  'src/lib/workout.js',
  'src/scene/field-scene.js',
  'src/scene/field.js',
  'src/scene/gorani.js',
  'src/scene/kit.js',
  'src/ui/actions.js',
  'src/ui/bits.js',
  'src/ui/calendar.js',
  'src/ui/field-tab.js',
  'src/ui/icons.js',
  'src/ui/log.js',
  'src/ui/login.js',
  'src/ui/more.js',
  'src/ui/pad.js',
  'src/ui/part-bars.js',
  'src/ui/picker.js',
  'src/ui/sheets.js',
  'src/ui/state.js',
  'src/ui/timer.js',
  'style.css',
  'vendor/firebase.js',
  'vendor/preact.js',
  'vendor/three.js',
  'src/version.js',
];

const NAME = `gorani-log-${VERSION}`;

self.addEventListener('install', e => {
  // 반쯤 받은 버전이 남지 않게, 하나라도 못 받으면 설치를 통째로 그만둔다.
  e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gorani-log-') && k !== NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// 새 버전은 기다리고 있다가, 화면에서 '바꾸기'를 누르면 들어온다.
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(NAME);
    const hit = await cache.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    if (hit) return hit;
    return fetch(e.request);
  })());
});
