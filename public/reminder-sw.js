/*
 * Study reminders in the app's service worker (loaded by sw.js through workbox importScripts, vite.config.ts).
 * The server sends { title, body, url } (server/reminders/schedule.ts → reminderPayload). Every push shows a
 * notification: Safari takes the permission away from an app that receives pushes without showing one.
 */
self.addEventListener('push', (event) => {
  let message = {};
  try { message = event.data ? event.data.json() : {}; } catch { /* shown with the defaults */ }
  event.waitUntil(self.registration.showNotification(message.title || "Ron's Mandarin", {
    body: message.body || 'Your review is ready.',
    icon: '/icons/icon-192x192.png',
    tag: 'study-reminder',
    data: { url: message.url || '/' },
  }));
});

// Opens the app on its daily review. An open window of the app itself is brought forward and told to start it; a
// window on another page (Privacy, a book page) is taken to the review; otherwise a new window opens.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (open && new URL(open.url).pathname === '/') {
      await open.focus();
      open.postMessage({ type: 'study-reminder', url });
      return;
    }
    if (open && 'navigate' in open) {
      const moved = await open.navigate(url).catch(() => null);
      if (moved) { await moved.focus(); return; }
    }
    await self.clients.openWindow(url);
  })());
});
