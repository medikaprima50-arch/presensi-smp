self.addEventListener('push', (event) => {
  if (!event.data) return;
  try {
    const payload = event.data.json();
    event.waitUntil(
      self.registration.showNotification(payload.title || 'Notifikasi Sekolah', {
        body: payload.body || '',
        icon: '/favicon.ico',
        data: payload.data || {},
      })
    );
  } catch {
    // ignore malformed push
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
