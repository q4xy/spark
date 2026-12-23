/*
 * Firebase Cloud Messaging Service Worker (background push alerts).
 *
 * Replace the firebaseConfig placeholders below with your Firebase Web App keys
 * (same values as your .env file) to receive push alerts when the app is closed.
 * Service workers cannot directly read Vite import.meta.env values.
 */

importScripts('https://www.gstatic.com/firebasejs/11.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.4.0/firebase-messaging-compat.js');

const FIREBASE_SW_CONFIG = {
  apiKey: 'AIzaSyDntBy00NuUVf5A-nFDRUzwwV5hdd3emF0',
  authDomain: 'spark-2a5eb.firebaseapp.com',
  projectId: 'spark-2a5eb',
  storageBucket: 'spark-2a5eb.firebasestorage.app',
  messagingSenderId: '168963549505',
  appId: '1:168963549505:web:cb5997f9725583133e19c0',
};

if (FIREBASE_SW_CONFIG.apiKey && FIREBASE_SW_CONFIG.projectId) {
  firebase.initializeApp(FIREBASE_SW_CONFIG);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const title = payload?.notification?.title || 'Spark';
    const body = payload?.notification?.body || 'New private message received';
    const tag = payload?.data?.conversationId || 'spark-message';

    self.registration.showNotification(title, {
      body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag,
      renotify: true,
      data: {
        url: payload?.data?.conversationId
          ? `/?chat=${encodeURIComponent(payload.data.conversationId)}`
          : '/',
      },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

/* Lightweight PWA app-shell install / activate lifecycle */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
