/* 준의 장부정리 — 서비스워커 (휴대폰 설치용, v0.94.2). 같은 주소 화면 파일만, 인터넷 먼저 → 안 되면 저장본. Supabase 등 다른 주소는 건드리지 않음. */
const VERSION = "0.94.2";
const CACHE = "ledger-v" + VERSION;
const SHELL = ["./", "index.html", "app.js", "helper.js", "ship.js", "slipmake.js", "slipcheck.js", "xlread.js", "bookread.js", "stockleft.js", "daybook.js", "stockbook.js", "xlsread.js", "makercmp.js", "rawpdf.js", "makerpdf.js", "updates.json", "board.html", "board.js", "board.webmanifest", "config.js", "supabase.js", "manifest.webmanifest", "icons/ledger-192.png", "icons/ledger-512.png", "icons/ledger-192-maskable.png", "icons/ledger-512-maskable.png", "icons/biseo.png", "icons/board-192.png", "icons/board-512.png"];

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
// ---- 장부 알림(설계 135): 서버가 보낸 글을 그대로 보임. 같은 이름표면 겹치지 않음 ----
const appWins = async () => (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter(c => c.url.startsWith(self.registration.scope) && !/board\.html|[?&]slip=/.test(c.url));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json() || {}; } catch (x) {}
  e.waitUntil((async () => {
    await self.registration.showNotification(String(d.t || "장부에서 확인할 것이 있어요"), { body: String(d.b || "장부앱을 열어 확인해 주세요"), tag: String(d.g || "ledger"), icon: "icons/ledger-192.png", lang: "ko" });
    for (const c of await appWins()) c.postMessage({ al: "new" });
  })());
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil((async () => {
    const l = await appWins(), c = l.find(x => x.focused) || l[0];
    if (c) { c.postMessage({ al: "open" }); try { await c.focus(); return; } catch (x) {} }
    await self.clients.openWindow(self.registration.scope + "#home");
  })());
});
