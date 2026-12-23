import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile as firebaseUpdateProfile,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  updatePassword,
  type User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import { getDisplayNameFromEmail, isValidEmail, normalizeEmail } from '../lib/utils';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle(): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured yet. Add your VITE_FIREBASE_* keys to .env.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmailPassword(rawEmail: string, password: string): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured yet.');
  }
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (!password) {
    throw new Error('Enter your password.');
  }
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

export async function signUpWithEmailPassword(
  rawEmail: string,
  password: string,
  displayName?: string
): Promise<User> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured yet.');
  }
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('Enter a valid email address.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const result = await createUserWithEmailAndPassword(auth, email, password);
  const name = displayName?.trim() || getDisplayNameFromEmail(email);
  await firebaseUpdateProfile(result.user, { displayName: name });
  await sendEmailVerification(result.user);
  return result.user;
}

export async function sendPasswordReset(rawEmail: string): Promise<void> {
  if (!isFirebaseConfigured || !auth) {
    throw new Error('Firebase is not configured yet.');
  }
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) {
    throw new Error('Enter a valid email address.');
  }
  await sendPasswordResetEmail(auth, email);
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth?.currentUser) {
    throw new Error('No active account found. Please sign in again.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function refreshEmailVerification(): Promise<User | null> {
  if (!auth?.currentUser) return null;
  await reload(auth.currentUser);
  return auth.currentUser;
}

export async function signOutAccount(): Promise<void> {
  if (!auth) return;
  await firebaseSignOut(auth);
}

export async function sendEmailMagicLink(rawEmail: string): Promise<void> {
  if (!isFirebaseConfigured || !auth) throw new Error('Firebase is not configured yet.');
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) throw new Error('Enter a valid email address.');
  await sendSignInLinkToEmail(auth, email, {
    url: `${window.location.origin}/`,
    handleCodeInApp: true,
  });
  window.localStorage.setItem('spark_pending_email', email);
}

export function completeEmailMagicLink(rawEmail: string): Promise<User> | null {
  if (!auth || !isSignInWithEmailLink(auth, window.location.href)) return null;
  const email = normalizeEmail(rawEmail || window.localStorage.getItem('spark_pending_email') || '');
  if (!isValidEmail(email)) return Promise.reject(new Error('Enter the email used to request the sign-in link.'));
  return signInWithEmailLink(auth, email, window.location.href).then((result) => result.user);
}

export async function setAccountPassword(password: string): Promise<void> {
  if (!auth?.currentUser) throw new Error('No active account found.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  await updatePassword(auth.currentUser, password);
}

export function formatAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed.';
    case 'auth/popup-blocked':
      return 'Popup blocked by browser. Allow popups for Spark and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Try again.';
  }
}
