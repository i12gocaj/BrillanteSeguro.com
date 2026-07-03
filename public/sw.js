// Service Worker para brillanteseguro.es
const STATIC_CACHE = 'brillanteseguro-es-static';
const DYNAMIC_CACHE = 'brillanteseguro-es-dynamic';

// Recursos estáticos a cachear en instalación
const STATIC_ASSETS = [
    '/',
    '/manifest.json',
    '/icons/icon-192x192.png',
    '/icons/icon-512x512.png',
];

// Instalación del Service Worker
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then((cache) => cache.addAll(STATIC_ASSETS))
            .then(() => self.skipWaiting())
    );
});

// Activación y limpieza de caches antiguos
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => {
                return Promise.all(
                    keys
                        .filter((key) => key !== STATIC_CACHE && key !== DYNAMIC_CACHE)
                        .map((key) => caches.delete(key))
                );
            })
            .then(() => self.clients.claim())
    );
});

// Estrategia de cache: Network First con fallback a cache
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // No interceptar peticiones a terceros ni a Supabase.
    if (url.origin !== self.location.origin || url.hostname.includes('supabase')) {
        return;
    }

    // No cachear peticiones no idempotentes
    if (request.method !== 'GET') {
        return;
    }

    const isHomeNavigation = request.mode === 'navigate' && url.pathname === '/';
    const isStaticAsset = ['style', 'script', 'font', 'image'].includes(request.destination) && !url.search;

    if (isHomeNavigation) {
        event.respondWith(
            fetch(request).catch(() => caches.match('/'))
        );
        return;
    }

    if (!isStaticAsset) {
        return;
    }

    event.respondWith(
        caches.match(request).then((cachedResponse) => {
            const networkFetch = fetch(request)
                .then((networkResponse) => {
                    if (networkResponse.ok) {
                        const responseToCache = networkResponse.clone();
                        caches.open(DYNAMIC_CACHE).then((cache) => {
                            cache.put(request, responseToCache);
                        });
                    }

                    return networkResponse;
                })
                .catch(() => cachedResponse || new Response('Offline', { status: 503 }));

            return cachedResponse || networkFetch;
        })
    );
});

// Manejar notificaciones push (para futuras funcionalidades)
self.addEventListener('push', (event) => {
    const options = {
        body: event.data ? event.data.text() : 'Nueva notificación',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-72x72.png',
        vibrate: [100, 50, 100],
        data: {
            dateOfArrival: Date.now(),
            primaryKey: 1
        },
        actions: [
            { action: 'explore', title: 'Ver más' },
            { action: 'close', title: 'Cerrar' }
        ]
    };

    event.waitUntil(
        self.registration.showNotification('brillanteseguro.es', options)
    );
});

// Manejar click en notificaciones
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    if (event.action === 'explore') {
        event.waitUntil(
            clients.openWindow('/mapa')
        );
    }
});
