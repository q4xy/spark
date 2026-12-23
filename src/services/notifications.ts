import { doc, setDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage, type MessagePayload } from 'firebase/messaging';
import { NOTIFICATIONS_ENABLED_KEY } from '../lib/constants';
import { db, firebaseApp, isFirebaseConfigured, vapidKey } from '../lib/firebase';
import { normalizeEmail } from '../lib/utils';

export function getSavedNotificationPreference(): boolean {
  return window.localStorage.getItem(NOTIFICATIONS_ENABLED_KEY) === 'true';
}

export async function registerMessagingServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/firebase-messaging-sw.js');
  } catch (err) {
    console.warn('[PWA] Service worker registration skipped:', err);
    return null;
  }
}

/**
 * Requests browser notification permission and registers an FCM web push token
 * when Firebase + VAPID key are configured. Falls back to standard Web Notification API.
 */
export async function enablePushNotifications(userEmail: string): Promise<{
  ok: boolean;
  message: string;
  token?: string;
}> {
  if (!('Notification' in window)) {
    return { ok: false, message: 'Notifications are not supported in this browser.' };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    window.localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, 'false');
    return { ok: false, message: 'Notification permission was denied.' };
  }

  window.localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, 'true');

  if (!isFirebaseConfigured || !firebaseApp || !db) {
    return { ok: true, message: 'Local browser alerts enabled.' };
  }

  try {
    const supported = await isSupported();
    if (!supported || !vapidKey) {
      return {
        ok: true,
        message: 'Browser alerts enabled. Add VITE_FIREBASE_VAPID_KEY for background push.',
      };
    }

    const registration = await registerMessagingServiceWorker();
    const messaging = getMessaging(firebaseApp);
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration || undefined,
    });

    if (token) {
      await setDoc(
        doc(db, 'fcm_tokens', normalizeEmail(userEmail)),
        {
          email: normalizeEmail(userEmail),
          token,
          updatedAt: Date.now(),
        },
        { merge: true }
      );
      return { ok: true, message: 'Push notifications active on this device.', token };
    }
  } catch (err) {
    console.warn('[FCM] Token registration warning:', err);
  }

  return { ok: true, message: 'Foreground notifications enabled.' };
}

export async function disablePushNotifications(): Promise<void> {
  window.localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, 'false');
}

export async function subscribeForegroundPush(
  onPayload: (payload: MessagePayload) => void
): Promise<() => void> {
  if (!isFirebaseConfigured || !firebaseApp) return () => {};
  try {
    const supported = await isSupported();
    if (!supported) return () => {};
    const messaging = getMessaging(firebaseApp);
    return onMessage(messaging, onPayload);
  } catch {
    return () => {};
  }
}

export function showLocalNotification(title: string, body: string, tag?: string): void {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  if (!getSavedNotificationPreference()) return;
  if (document.visibilityState === 'visible') return;

  try {
    new Notification(title, {
      body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag,
    });
  } catch {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification
  }
}
