import {
  collection,
  doc,
  endAt,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAt,
  where,
} from 'firebase/firestore';
import type { QuerySnapshot } from 'firebase/firestore';
import { ADMIN_EMAIL } from '../lib/constants';
import { db, isFirebaseConfigured } from '../lib/firebase';
import type { RegisteredUserLog } from '../lib/types';
import {
  getDefaultUsernameFromEmail,
  getDisplayNameFromEmail,
  normalizeEmail,
  normalizeUsername,
} from '../lib/utils';

const USERS_COLLECTION = 'users';

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return normalizeEmail(email) === ADMIN_EMAIL;
}

export function timestampToMs(value?: number | { toMillis?: () => number } | null): number {
  if (!value) return 0;
  if (typeof value === 'number') return value;
  if (typeof value.toMillis === 'function') return value.toMillis();
  return 0;
}

function docToUserLog(id: string, data: Record<string, unknown>): RegisteredUserLog {
  const email = normalizeEmail(String(data.email || ''));
  return {
    uid: String(data.uid || id),
    email,
    displayName: String(data.displayName || getDisplayNameFromEmail(email || 'user@spark.app')),
    username: normalizeUsername(
      String(data.username || getDefaultUsernameFromEmail(email || 'user@spark.app'))
    ),
    displayNameLower: typeof data.displayNameLower === 'string'
      ? data.displayNameLower
      : String(data.displayName || getDisplayNameFromEmail(email || 'user@spark.app')).toLowerCase(),
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
    profileCompleted: data.profileCompleted === true,
    bio: typeof data.bio === 'string' ? data.bio : '',
    description: typeof data.description === 'string' ? data.description : '',
    nameTag: typeof data.nameTag === 'string' ? data.nameTag : '',
    createdAt: (data.createdAt as RegisteredUserLog['createdAt']) || null,
    lastSeen: (data.lastSeen as RegisteredUserLog['lastSeen']) || null,
    provider: typeof data.provider === 'string' ? data.provider : 'email',
  };
}

/**
 * Fetches existing `users/{uid}` doc if it exists.
 */
export async function getUserProfileDoc(uid: string): Promise<RegisteredUserLog | null> {
  if (!isFirebaseConfigured || !db || !uid) return null;
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
    if (!snap.exists()) return null;
    return docToUserLog(snap.id, snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

/**
 * Logs user profile into Firestore `users/{uid}` on signup/login and updates `lastSeen`.
 */
export async function syncUserProfileDoc(params: {
  uid: string;
  email: string;
  displayName?: string;
  username?: string;
  photoURL?: string;
  profileCompleted?: boolean;
  bio?: string;
  description?: string;
  nameTag?: string;
  provider?: string;
}): Promise<void> {
  if (!isFirebaseConfigured || !db || !params.uid) return;
  const normalizedEmail = normalizeEmail(params.email);
  const userRef = doc(db, USERS_COLLECTION, params.uid);

  try {
    const snap = await getDoc(userRef);
    const displayName =
      params.displayName?.trim() || getDisplayNameFromEmail(normalizedEmail);
    const username = normalizeUsername(
      params.username?.trim() || getDefaultUsernameFromEmail(normalizedEmail)
    );

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: params.uid,
        email: normalizedEmail,
        displayName,
        displayNameLower: displayName.toLowerCase(),
        username,
        photoURL: params.photoURL || '',
        ...(params.profileCompleted !== undefined ? { profileCompleted: params.profileCompleted } : {}),
        ...(params.bio !== undefined ? { bio: params.bio } : {}),
        ...(params.description !== undefined ? { description: params.description } : {}),
        ...(params.nameTag !== undefined ? { nameTag: params.nameTag } : {}),
        provider: params.provider || 'password',
        createdAt: serverTimestamp(),
        lastSeen: serverTimestamp(),
      });
    } else {
      await setDoc(
        userRef,
        {
          email: normalizedEmail,
          displayName,
          displayNameLower: displayName.toLowerCase(),
          username,
          ...(params.photoURL !== undefined ? { photoURL: params.photoURL } : {}),
          ...(params.profileCompleted !== undefined ? { profileCompleted: params.profileCompleted } : {}),
          ...(params.bio !== undefined ? { bio: params.bio } : {}),
          ...(params.description !== undefined ? { description: params.description } : {}),
          ...(params.nameTag !== undefined ? { nameTag: params.nameTag } : {}),
          lastSeen: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    console.warn('[Spark] Could not sync users/{uid} profile doc:', err);
  }
}

/**
 * Resolves a user's document ID (UID) from their normalized email.
 * The users rules allow bounded list queries (<=20) for verified users.
 */
export async function getUserIdByEmail(email: string): Promise<string | undefined> {
  const normalized = normalizeEmail(email);
  if (!isFirebaseConfigured || !db || !normalized) return undefined;

  try {
    const snapshot = await getDocs(
      query(collection(db, USERS_COLLECTION), where('email', '==', normalized), limit(1))
    );
    const docSnap = snapshot.docs[0];
    if (!docSnap) return undefined;
    const data = docSnap.data() as { uid?: string; email?: string };
    return data.uid || docSnap.id;
  } catch (err) {
    console.error('[Spark] Failed to resolve user UID by email', {
      email: normalized,
      code: (err as { code?: string })?.code,
      message: err instanceof Error ? err.message : String(err),
    });
    return undefined;
  }
}

/**
 * Checks whether a username is already claimed by another user.
 */
export async function isUsernameAvailable(rawUsername: string, myUid: string): Promise<boolean> {
  const handle = normalizeUsername(rawUsername);
  if (handle.length < 3) return false;
  if (!isFirebaseConfigured || !db) return true;

  const q = query(
    collection(db, USERS_COLLECTION),
    where('username', '==', handle),
    limit(5)
  );
  const snap = await getDocs(q);
  for (const docSnap of snap.docs) {
    if (docSnap.id !== myUid) {
      return false;
    }
  }
  return true;
}

/**
 * Searches profiles by display name (displayNameLower) or email prefix.
 * Uses two bounded queries and returns at most 10 unique users, excluding the
 * signed-in user.
 */
export async function searchUsersByDisplayNameOrEmail(
  rawQuery: string,
  myEmail: string
): Promise<RegisteredUserLog[]> {
  const queryText = rawQuery.trim().toLowerCase();
  if (!queryText) return [];
  if (!isFirebaseConfigured || !db) return [];

  const me = normalizeEmail(myEmail);
  const nameQuery = query(
    collection(db, USERS_COLLECTION),
    orderBy('displayNameLower'),
    startAt(queryText),
    endAt(`${queryText}\uf8ff`),
    limit(10)
  );
  const emailQuery = query(
    collection(db, USERS_COLLECTION),
    orderBy('email'),
    startAt(queryText),
    endAt(`${queryText}\uf8ff`),
    limit(10)
  );

  const [nameSnap, emailSnap] = await Promise.all([
    getDocs(nameQuery),
    getDocs(emailQuery),
  ]);

  const users = new Map<string, RegisteredUserLog>();
  const collect = (snap: QuerySnapshot) => {
    snap.forEach((docSnap) => {
      const user = docToUserLog(docSnap.id, docSnap.data() as Record<string, unknown>);
      if (!user.email || user.email === me) return;
      users.set(user.uid || user.email, user);
    });
  };
  collect(nameSnap);
  collect(emailSnap);

  return [...users.values()]
    .sort((a, b) => {
      const aExact = a.email === queryText ? 0 : 1;
      const bExact = b.email === queryText ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;

      const aName = (a.displayNameLower || a.displayName.toLowerCase()).startsWith(queryText)
        ? 0
        : 1;
      const bName = (b.displayNameLower || b.displayName.toLowerCase()).startsWith(queryText)
        ? 0
        : 1;
      if (aName !== bName) return aName - bName;

      return a.email.localeCompare(b.email);
    })
    .slice(0, 10);
}

/**
 * Admin-only listing of all registered users (enforced by Firestore rules).
 */
export async function listRegisteredUsers(): Promise<RegisteredUserLog[]> {
  if (!isFirebaseConfigured || !db) return [];

  const q = query(collection(db, USERS_COLLECTION), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  const list: RegisteredUserLog[] = [];
  snap.forEach((docSnap) => {
    list.push(docToUserLog(docSnap.id, docSnap.data() as Record<string, unknown>));
  });
  return list;
}
