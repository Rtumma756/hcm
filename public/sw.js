// Care Handover — minimal service worker (PWA installability).
// Network-first passthrough: nothing is cached, so updates are never stale.
self.addEventListener("install", (e) => { self.skipWaiting(); });
self.addEventListener("activate", (e) => { self.clients.claim(); });
self.addEventListener("fetch", (e) => { e.respondWith(fetch(e.request)); });
