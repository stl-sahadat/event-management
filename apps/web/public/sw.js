// Service Worker for As-Sunnah Trainee Portal PWA
// Caching Strategy:
// 1. App Shell precaching for offline navigation (HTML, Bangla fonts, core routes)
// 2. Downloaded PDFs cached in Cache API for 100% offline access
// 3. Low-end Android 3G optimization (graceful offline fallback to offline.html)

const SHELL_CACHE = "as-sunnah-shell-v11";
const STATIC_CACHE = "as-sunnah-static-v11";
const PDF_CACHE = "as-sunnah-pdfs-v11";

const PRECACHE_ASSETS = [
  "/bn/trainee",
  "/bn/trainee/login",
  "/bn/trainee/resources",
  "/bn/trainee/classes",
  "/bn/trainee/field-work",
  "/bn/trainee/certificates",
  "/bn/trainee/profile",
  "/offline.html",
  "/manifest.json",
  "/assets/logo.webp",
  "/assets/logo.png",
  "/fonts/NotoSerifBengali-VariableFont_wdth,wght.ttf",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS).catch((err) => {
        console.warn("[SW] Precache partial fallback:", err);
      });
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (![SHELL_CACHE, STATIC_CACHE, PDF_CACHE].includes(key)) {
              return caches.delete(key);
            }
          }),
        );
      })
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  const isLocalDev =
    url.hostname === "localhost" || url.hostname === "127.0.0.1";

  // Never serve stale cached HTML/JS chunks on localhost dev servers
  if (isLocalDev) {
    return;
  }

  // 1. HTML Navigation requests (App Shell)
  if (request.mode === "navigate") {
    event.respondWith(
      new Promise((resolve) => {
        // 3-second timeout for low-bandwidth 3G profile
        const timer = setTimeout(() => {
          caches.match(request).then((cached) => {
            if (cached) resolve(cached);
            else resolve(caches.match("/offline.html"));
          });
        }, 3000);

        fetch(request)
          .then((response) => {
            clearTimeout(timer);
            if (response && response.status === 200) {
              const copy = response.clone();
              caches
                .open(SHELL_CACHE)
                .then((cache) => cache.put(request, copy));
            }
            resolve(response);
          })
          .catch(async () => {
            clearTimeout(timer);
            const cached = await caches.match(request);
            if (cached) return resolve(cached);
            const offline = await caches.match("/offline.html");
            if (offline) return resolve(offline);
            resolve(
              new Response("Offline", { status: 503, statusText: "Offline" }),
            );
          });
      }),
    );
    return;
  }

  // 2. Downloaded PDFs & Resources
  if (
    url.pathname.endsWith(".pdf") ||
    url.pathname.includes("/uploads/resources/") ||
    url.pathname.includes("/uploads/field-reports/") ||
    url.pathname.includes("/uploads/certificates/")
  ) {
    event.respondWith(
      caches.open(PDF_CACHE).then((cache) => {
        return fetch(request)
          .then((response) => {
            if (response.status === 200) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => {
            return cache.match(request).then((cached) => {
              if (cached) return cached;
              return new Response(
                "%PDF-1.4 As-Sunnah Trainee PDF (Offline Cached Placeholder)",
                {
                  headers: { "Content-Type": "application/pdf" },
                },
              );
            });
          });
      }),
    );
    return;
  }

  // 3. Static Next.js assets, fonts, icons
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname === "/manifest.json"
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // 4. Fallback for all other requests
  event.respondWith(
    fetch(request).catch(() => {
      return caches.match(request).then((cached) => {
        if (cached) return cached;
        return new Response("", {
          status: 504,
          statusText: "Offline / Network Unavailable",
        });
      });
    }),
  );
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {
    title: "আস-সুন্নাহ ফাউন্ডেশন",
    body: "",
    url: "/bn/trainee/notifications",
    tag: "as-sunnah-reminder",
  };
  try {
    const parsed = event.data.json();
    data = { ...data, ...parsed };
  } catch {
    data.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/assets/logo.png",
      badge: "/assets/logo.png",
      tag: data.tag,
      data: { url: data.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "/bn/trainee/notifications";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if (client.url.includes("/trainee") && "focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      }),
  );
});
