// Service worker: webbnotiser (Gustafs önskemål 2026-12-08) och att spelets egna filer alltid hämtas i senaste version
// (Gustafs önskemål 2026-12-09). GitHub Pages låter webbläsaren spara filerna i 10 minuter, så en ny version kunde
// synas på sidan medan skripten var gamla. Här frågas servern alltid om filen ändrats (snabbt svar om den inte har det).
// Inget sparas här.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;   // servern och andra sajter: som vanligt
  e.respondWith(fetch(req, { cache: "no-cache" }).catch(() => fetch(req)));
});

self.addEventListener("push", e => {
  let data = {};
  try { data = e.data?.json() ?? {}; } catch { data = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(data.title || "Din tur!", {
    body: data.body ?? "",
    tag: data.tag || "civalite",   // en notis per spel; en ny ersätter den gamla
    renotify: true,
    icon: "icon-192.png",
    badge: "icon-192.png",
    data: { url: data.url || "" },
  }));
});

// Tryck på notisen: visa spelet i en öppen flik om det finns en, annars öppna en ny
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "", self.registration.scope).href;
  e.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const tab = tabs.find(c => c.url.startsWith(self.registration.scope));
    if (tab) { await tab.focus(); if (tab.url !== url && "navigate" in tab) await tab.navigate(url); return; }
    await self.clients.openWindow(url);
  })());
});
