self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

// Interceptador básico exigido pelos navegadores para habilitar instalação PWA
self.addEventListener('fetch', (event) => {
    if (event.request.method !== 'GET' || event.request.url.includes('/api/')) return;
    event.respondWith(fetch(event.request));
});

// Recebe a Push Notification disparada pelo servidor Node.js
self.addEventListener('push', (event) => {
    let dados = {};
    try {
        dados = event.data ? event.data.json() : {};
    } catch {
        dados = { title: 'Mural UFSC', body: event.data ? event.data.text() : '' };
    }

    const titulo = dados.title || 'Novo anúncio no Mural UFSC!';
    const opcoes = {
        body: dados.body || 'Abra o aplicativo para visualizar a publicação completa.',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        data: { url: '/' }
    };

    event.waitUntil(self.registration.showNotification(titulo, opcoes));
});

// Abre ou traz o aplicativo para primeiro plano quando o estudante toca na notificação
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientes) => {
            for (const cliente of clientes) {
                if ('focus' in cliente) {
                    return cliente.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(event.notification.data?.url || '/');
            }
        })
    );
});