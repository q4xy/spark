import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AVATAR_URL_STORAGE_KEY,
  BIO_STORAGE_KEY,
  DISPLAY_NAME_STORAGE_KEY,
  SANDBOX_MODE_KEY,
  USERNAME_CONFIRMED_KEY,
  USERNAME_STORAGE_KEY,
} from '../lib/constants';
import { auth, isFirebaseConfigured } from '../lib/firebase';
import type { AuthStatus } from '../lib/types';
import {
  getAvatarColor,
  getDefaultUsernameFromEmail,
  getDisplayNameFromEmail,
  normalizeEmail,
  normalizeUsername,
} from '../lib/utils';
import {
  formatAuthError,
  refreshEmailVerification,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmailPassword,
  signInWithGoogle,
  signOutAccount,
  signUpWithEmailPassword,
  sendEmailMagicLink as sendEmailMagicLinkProvider,
  completeEmailMagicLink,
  setAccountPassword,
} from '../services/authProvider';
import {
  getUserProfileDoc,
  isAdminEmail,
  syncUserProfileDoc,
} from '../services/users';
import { SANDBOX_ME } from '../data/sandboxData';

const SANDBOX_ALLOWED_IN_ENV = import.meta.env.DEV;

export interface ProfileUpdatePayload {
  displayName?: string;
  username?: string;
  bio?: string;
  description?: string;
  nameTag?: string;
  note?: string;
  avatarUrl?: string;
}

export interface AuthState {
  status: AuthStatus;
  uid: string;
  email: string;
  displayName: string;
  username: string;
  bio: string;
  avatarUrl: string;
  avatarColor: string;
  isAdmin: boolean;
  isSandbox: boolean;
  error: string | null;
  info: string | null;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string, displayName?: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  checkEmailVerified: () => Promise<void>;
  resendVerification: () => Promise<void>;
  completeUsernameSetup: (profile: { username: string; avatarUrl?: string; bio?: string; description?: string }) => Promise<void>;
  updateProfile: (updates: ProfileUpdatePayload) => void;
  enterSandboxPreview: () => void;
  signOut: () => Promise<void>;
  clearMessages: () => void;
  sendEmailMagicLink: (email: string) => Promise<void>;
  setPassword: (password: string) => Promise<void>;
}

export function useAuth(): AuthState {
  const [status, setStatus] = useState<AuthStatus>(() => {
    if (!isFirebaseConfigured) {
      if (SANDBOX_ALLOWED_IN_ENV && window.localStorage.getItem(SANDBOX_MODE_KEY) === 'true') {
        return 'authorized';
      }
      return 'unauthenticated';
    }
    return 'loading';
  });
  const [uid, setUid] = useState<string>(() =>
    !isFirebaseConfigured &&
    SANDBOX_ALLOWED_IN_ENV &&
    window.localStorage.getItem(SANDBOX_MODE_KEY) === 'true'
      ? 'sandbox_admin_uid'
      : ''
  );
  const [email, setEmail] = useState<string>(() =>
    !isFirebaseConfigured &&
    SANDBOX_ALLOWED_IN_ENV &&
    window.localStorage.getItem(SANDBOX_MODE_KEY) === 'true'
      ? SANDBOX_ME
      : ''
  );
  const [displayName, setDisplayName] = useState<string>(() => {
    const saved = window.localStorage.getItem(DISPLAY_NAME_STORAGE_KEY);
    if (saved) return saved;
    if (
      !isFirebaseConfigured &&
      SANDBOX_ALLOWED_IN_ENV &&
      window.localStorage.getItem(SANDBOX_MODE_KEY) === 'true'
    ) {
      return 'Saravanan';
    }
    return '';
  });
  const [username, setUsername] = useState<string>(() => {
    const saved = window.localStorage.getItem(USERNAME_STORAGE_KEY);
    if (saved) return saved;
    if (
      !isFirebaseConfigured &&
      SANDBOX_ALLOWED_IN_ENV &&
      window.localStorage.getItem(SANDBOX_MODE_KEY) === 'true'
    ) {
      return 'saravanan';
    }
    return '';
  });
  const [bio, setBio] = useState<string>(
    () => window.localStorage.getItem(BIO_STORAGE_KEY) || ''
  );
  const [avatarUrl, setAvatarUrl] = useState<string>(
    () => window.localStorage.getItem(AVATAR_URL_STORAGE_KEY) || ''
  );
  const [isSandbox, setIsSandbox] = useState<boolean>(
    () =>
      !isFirebaseConfigured &&
      SANDBOX_ALLOWED_IN_ENV &&
      window.localStorage.getItem(SANDBOX_MODE_KEY) === 'true'
  );
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const hydrateUser = useCallback(async (user: User) => {
    const normalized = normalizeEmail(user.email || '');
    const savedName = window.localStorage.getItem(DISPLAY_NAME_STORAGE_KEY);
    const savedAvatar = window.localStorage.getItem(AVATAR_URL_STORAGE_KEY);

    const resolvedName =
      savedName || user.displayName || getDisplayNameFromEmail(normalized);
    const resolvedPhoto = savedAvatar || user.photoURL || '';
    const providerId = user.providerData[0]?.providerId || 'password';

    setUid(user.uid);
    setEmail(normalized);
    setDisplayName(resolvedName);
    if (!savedAvatar && user.photoURL) {
      setAvatarUrl(user.photoURL);
    }

    const isGoogle = user.providerData.some((p) => p.providerId === 'google.com');
    const defaultHandle = getDefaultUsernameFromEmail(normalized);

    // Persist a profile document on first sign-in/sign-up so the user is
    // discoverable by sidebar search even before setup is complete.
    const existingDoc = await getUserProfileDoc(user.uid);
    const localConfirmedForUid =
      window.localStorage.getItem(USERNAME_CONFIRMED_KEY) === user.uid;

    if (!existingDoc) {
      await syncUserProfileDoc({
        uid: user.uid,
        email: normalized,
        displayName: resolvedName,
        username: defaultHandle,
        photoURL: resolvedPhoto,
        profileCompleted: false,
        provider: providerId,
      });
    }

    if (!isGoogle && !user.emailVerified) {
      setStatus('verify-email');
      return;
    }

    // Check if user already picked a unique username in Firestore or local storage
    if (existingDoc?.profileCompleted === true && existingDoc.username) {
      setUsername(existingDoc.username);
      setDisplayName(existingDoc.displayName || resolvedName);
      setBio(existingDoc.bio || '');
      setAvatarUrl(existingDoc.photoURL || resolvedPhoto);
      window.localStorage.setItem(USERNAME_STORAGE_KEY, existingDoc.username);
      window.localStorage.setItem(DISPLAY_NAME_STORAGE_KEY, existingDoc.displayName || resolvedName);
      window.localStorage.setItem(BIO_STORAGE_KEY, existingDoc.bio || '');
      if (existingDoc.description) window.localStorage.setItem('spark_description', existingDoc.description);
      if (existingDoc.nameTag) window.localStorage.setItem('spark_name_tag', existingDoc.nameTag);
      window.localStorage.setItem(USERNAME_CONFIRMED_KEY, user.uid);
      await syncUserProfileDoc({
        uid: user.uid,
        email: normalized,
        displayName: existingDoc.displayName || resolvedName,
        username: existingDoc.username,
        photoURL: existingDoc.photoURL || resolvedPhoto,
        profileCompleted: true,
        bio: existingDoc.bio || '',
        description: existingDoc.description || '',
        nameTag: existingDoc.nameTag || '',
        provider: providerId,
      });
      setStatus('authorized');
      setError(null);
      return;
    }

    if (localConfirmedForUid && window.localStorage.getItem('spark_profile_completed') === 'true') {
      const savedHandle = window.localStorage.getItem(USERNAME_STORAGE_KEY) || getDefaultUsernameFromEmail(normalized);
      setUsername(savedHandle);
      await syncUserProfileDoc({
        uid: user.uid,
        email: normalized,
        displayName: resolvedName,
        username: savedHandle,
        photoURL: resolvedPhoto,
        profileCompleted: true,
        provider: providerId,
      });
      setStatus('authorized');
      return;
    }

    // Incomplete profile: keep any saved username but ensure the search
    // field is present on the document.
    if (existingDoc) {
      await syncUserProfileDoc({
        uid: user.uid,
        email: normalized,
        displayName: existingDoc.displayName || resolvedName,
        username: existingDoc.username || defaultHandle,
        photoURL: existingDoc.photoURL || resolvedPhoto,
        profileCompleted: existingDoc.profileCompleted === true,
        bio: existingDoc.bio || '',
        description: existingDoc.description || '',
        nameTag: existingDoc.nameTag || '',
        provider: providerId,
      });
    }

    // First-time user: prompt for a plain display name and full profile
    setUsername(existingDoc?.username || defaultHandle);
    setStatus('username-setup');
    setError(null);
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    const pendingLinkEmail = window.localStorage.getItem('spark_pending_email') || '';
    if (pendingLinkEmail) {
      void completeEmailMagicLink(pendingLinkEmail)?.then(async (user) => {
        await hydrateUser(user);
        window.localStorage.removeItem('spark_pending_email');
        setStatus('password-setup');
      }).catch((err) => setError(formatAuthError(err)));
    }
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user?.email) {
        void hydrateUser(user);
      } else {
        setUid('');
        setEmail('');
        setStatus('unauthenticated');
      }
    });
    return () => unsub();
  }, [hydrateUser]);

  const signInGoogle = useCallback(async () => {
    setError(null);
    setInfo(null);
    try {
      const user = await signInWithGoogle();
      await hydrateUser(user);
    } catch (err) {
      setError(formatAuthError(err));
    }
  }, [hydrateUser]);

  const signInEmail = useCallback(
    async (rawEmail: string, password: string) => {
      setError(null);
      setInfo(null);
      try {
        const user = await signInWithEmailPassword(rawEmail, password);
        await hydrateUser(user);
      } catch (err) {
        setError(formatAuthError(err));
      }
    },
    [hydrateUser]
  );

  const signUpEmail = useCallback(
    async (rawEmail: string, password: string, name?: string) => {
      setError(null);
      setInfo(null);
      try {
        const user = await signUpWithEmailPassword(rawEmail, password, name);
        setInfo(`Verification email sent to ${normalizeEmail(user.email || rawEmail)}.`);
        await hydrateUser(user);
      } catch (err) {
        setError(formatAuthError(err));
      }
    },
    [hydrateUser]
  );

  const resetPassword = useCallback(async (rawEmail: string) => {
    setError(null);
    setInfo(null);
    try {
      await sendPasswordReset(rawEmail);
      setInfo(`Password reset link sent to ${normalizeEmail(rawEmail)}. Check your inbox.`);
    } catch (err) {
      setError(formatAuthError(err));
    }
  }, []);

  const checkEmailVerified = useCallback(async () => {
    setError(null);
    setInfo(null);
    try {
      const refreshed = await refreshEmailVerification();
      if (!refreshed) {
        setStatus('unauthenticated');
        return;
      }
      if (refreshed.emailVerified) {
        await hydrateUser(refreshed);
      } else {
        setError('Not verified yet. Open the link in your inbox and try again.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    }
  }, [hydrateUser]);

  const resendVerification = useCallback(async () => {
    setError(null);
    setInfo(null);
    try {
      await resendVerificationEmail();
      setInfo(`Verification link resent to ${email}.`);
    } catch (err) {
      setError(formatAuthError(err));
    }
  }, [email]);

  const completeUsernameSetup = useCallback(
    async (profile: { username: string; avatarUrl?: string; bio?: string; description?: string }) => {
      const handle = profile.username.trim();
      if (!handle) throw new Error('Username is required.');

      if (!isSandbox && uid) {
        await syncUserProfileDoc({
          uid,
          email,
          displayName: displayName || getDisplayNameFromEmail(email),
          username: handle,
          photoURL: profile.avatarUrl || avatarUrl,
          profileCompleted: true,
          bio: profile.bio || '',
          description: profile.description || '',
        });
      }

      setUsername(handle);
      setDisplayName(handle);
      if (profile.avatarUrl !== undefined) setAvatarUrl(profile.avatarUrl);
      if (profile.bio !== undefined) setBio(profile.bio);
      window.localStorage.setItem(USERNAME_STORAGE_KEY, handle);
      window.localStorage.setItem(DISPLAY_NAME_STORAGE_KEY, handle);
      if (profile.bio !== undefined) window.localStorage.setItem(BIO_STORAGE_KEY, profile.bio);
      if (profile.avatarUrl !== undefined) {
        if (profile.avatarUrl) window.localStorage.setItem(AVATAR_URL_STORAGE_KEY, profile.avatarUrl);
        else window.localStorage.removeItem(AVATAR_URL_STORAGE_KEY);
      }
      if (profile.description !== undefined) window.localStorage.setItem('spark_description', profile.description);
      window.localStorage.setItem('spark_profile_completed', 'true');
      if (uid) window.localStorage.setItem(USERNAME_CONFIRMED_KEY, uid);
      setStatus('authorized');
      setError(null);
    },
    [avatarUrl, displayName, email, isSandbox, uid]
  );

  const updateProfile = useCallback(
    (updates: ProfileUpdatePayload) => {
      const nextName =
        updates.displayName !== undefined
          ? updates.displayName.trim().slice(0, 32) || displayName
          : displayName;
      const nextHandle =
        updates.username !== undefined
          ? normalizeUsername(updates.username).length >= 3
            ? normalizeUsername(updates.username)
            : username
          : username;
      const nextAvatar =
        updates.avatarUrl !== undefined ? updates.avatarUrl : avatarUrl;

      if (updates.displayName !== undefined && nextName) {
        setDisplayName(nextName);
        window.localStorage.setItem(DISPLAY_NAME_STORAGE_KEY, nextName);
      }
      if (updates.username !== undefined && nextHandle) {
        setUsername(nextHandle);
        window.localStorage.setItem(USERNAME_STORAGE_KEY, nextHandle);
      }
      if (updates.bio !== undefined) {
        const cleanBio = updates.bio.trim().slice(0, 120);
        setBio(cleanBio);
        window.localStorage.setItem(BIO_STORAGE_KEY, cleanBio);
      }
      if (updates.description !== undefined) window.localStorage.setItem('spark_description', updates.description);
      if (updates.nameTag !== undefined) window.localStorage.setItem('spark_name_tag', updates.nameTag.trim().slice(0, 24));
      if (updates.note !== undefined) {
        window.localStorage.setItem('spark_note', updates.note.trim().slice(0, 80));
        window.localStorage.setItem('spark_note_at', String(Date.now()));
      }
      if (updates.avatarUrl !== undefined) {
        setAvatarUrl(nextAvatar);
        if (nextAvatar) {
          window.localStorage.setItem(AVATAR_URL_STORAGE_KEY, nextAvatar);
        } else {
          window.localStorage.removeItem(AVATAR_URL_STORAGE_KEY);
        }
      }

      if (!isSandbox && uid && email) {
        void syncUserProfileDoc({
          uid,
          email,
          displayName: nextName,
          username: nextHandle,
          photoURL: nextAvatar,
          profileCompleted: true,
          bio: updates.bio !== undefined ? updates.bio.trim().slice(0, 120) : bio,
          description: updates.description !== undefined ? updates.description : window.localStorage.getItem('spark_description') || '',
          nameTag: updates.nameTag !== undefined ? updates.nameTag.trim().slice(0, 24) : window.localStorage.getItem('spark_name_tag') || '',
        });
      }
    },
    [avatarUrl, displayName, email, isSandbox, uid, username]
  );

  const sendEmailMagicLink = useCallback(async (rawEmail: string) => {
    setError(null);
    setInfo(null);
    try {
      await sendEmailMagicLinkProvider(rawEmail);
      setEmail(normalizeEmail(rawEmail));
      setStatus('verify-email');
      setInfo(`Verification link sent to ${normalizeEmail(rawEmail)}.`);
    } catch (err) {
      setError(formatAuthError(err));
    }
  }, []);

  const setPassword = useCallback(async (password: string) => {
    setError(null);
    try {
      await setAccountPassword(password);
      setStatus('username-setup');
    } catch (err) {
      setError(formatAuthError(err));
    }
  }, []);

  const enterSandboxPreview = useCallback(() => {
    if (!SANDBOX_ALLOWED_IN_ENV || isFirebaseConfigured) return;
    window.localStorage.setItem(SANDBOX_MODE_KEY, 'true');
    setIsSandbox(true);
    setUid('sandbox_admin_uid');
    setEmail(SANDBOX_ME);
    setDisplayName(window.localStorage.getItem(DISPLAY_NAME_STORAGE_KEY) || 'Saravanan');
    setUsername(window.localStorage.getItem(USERNAME_STORAGE_KEY) || 'saravanan');
    setStatus('authorized');
    setError(null);
    setInfo(null);
  }, []);

  const signOut = useCallback(async () => {
    setError(null);
    setInfo(null);
    if (isSandbox) {
      window.localStorage.removeItem(SANDBOX_MODE_KEY);
      setIsSandbox(false);
      setUid('');
      setEmail('');
      setStatus('unauthenticated');
      return;
    }
    await signOutAccount();
    setUid('');
    setEmail('');
    setStatus('unauthenticated');
  }, [isSandbox]);

  const clearMessages = useCallback(() => {
    setError(null);
    setInfo(null);
  }, []);

  return {
    status,
    uid,
    email,
    displayName: displayName || getDisplayNameFromEmail(email || 'user@spark.local'),
    username: username || getDefaultUsernameFromEmail(email || 'user@spark.local'),
    bio,
    avatarUrl,
    avatarColor: getAvatarColor(email || 'spark'),
    isAdmin: isAdminEmail(email),
    isSandbox,
    error,
    info,
    signInGoogle,
    signInEmail,
    signUpEmail,
    resetPassword,
    checkEmailVerified,
    resendVerification,
    completeUsernameSetup,
    updateProfile,
    enterSandboxPreview,
    signOut,
    clearMessages,
    sendEmailMagicLink,
    setPassword,
  };
}
