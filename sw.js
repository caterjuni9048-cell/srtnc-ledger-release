/* 준의 장부정리 — 서비스워커 (휴대폰 설치용, v0.92.0). 같은 주소 화면 파일만, 인터넷 먼저 → 안 되면 저장본. Supabase 등 다른 주소는 건드리지 않음. */
const VERSION = "0.92.0";
const CACHE = "ledger-v" + VERSION;
const SHELL = ["./", "index.html", "app.js", "ship.js", "slipmake.js", "slipcheck.js", "xlread.js", "bookread.js", "stockleft.js", "daybook.js", "stockbook.js", "xlsread.js", "makercmp.js", "rawpdf.js", "makerpdf.js", "updates.json", "board.html", "board.js", "board.webmanifest", "config.js", "supabase.js", "manifest.webmanifest", "icons/ledger-192.png", "icons/ledger-512.png", "icons/ledger-192-maskable.png", "icons/ledger-512-maskable.png", "icons/biseo.png", "icons/board-192.png", "icons/board-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("ledger-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/version.json")) { e.respondWith(fetch(e.request, { cache: "no-store" })); return; }
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then(res => { if (res.ok && !/[?&]slip=/.test(url.search)) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === "navigate" ? caches.match(url.pathname.endsWith("/board.html") ? "board.html" : "index.html") : undefined)).then(r => r || Response.error()))
  );
});
