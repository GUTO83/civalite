// Service worker för webbnotiser (Gustafs önskemål 2026-12-08). Den tar bara emot notiser och öppnar spelet när man
// trycker på en; den sparar inga filer (ingen fetch-hanterare), så spelet laddas alltid i sin senaste version.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  let data = {};
  try { data = e.data?.json() ?? {}; } catch { data = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(data.title || "Civalite", {
    body: data.body || "Det är din tur",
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
