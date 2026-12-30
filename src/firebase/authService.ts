import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './config';

export const USERNAME_REGEX = /^[a-zA-Z0-9_\- ]+$/;
export const MAX_USERNAME_LEN = 16;

export const AVATAR_PALETTE = [
  '#3fa34d',
  '#3b82f6',
  '#e07a5f',
  '#8b5cf6',
  '#f59e0b',
  '#14b8a6',
  '#ec4899',
  '#6366f1',
];

export interface UserProfile {
  uid: string;
  username: string;
  avatarColor: string;
}

export function sanitizeUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\- ]/g, '').trim().slice(0, MAX_USERNAME_LEN);
  if (cleaned && USERNAME_REGEX.test(cleaned)) {
    return cleaned;
  }
  return 'Player';
}

export function pickAvatarColor(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function loadOrCreateUserProfile(
  user: User,
  preferredUsername?: string,
): Promise<UserProfile> {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  let profile: UserProfile | null = null;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const data = snap.data();
      profile = {
        uid,
        username: sanitizeUsername(String(data.username || 'Player')),
        avatarColor:
          typeof data.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.avatarColor)
            ? data.avatarColor
            : pickAvatarColor(uid),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }

  if (!profile) {
    const fallbackName = preferredUsername || user.displayName || user.email?.split('@')[0] || 'Player';
    const username = sanitizeUsername(fallbackName);
    const avatarColor = pickAvatarColor(uid);
    try {
      await setDoc(doc(db, 'users', uid), {
        uid,
        username,
        avatarColor,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = { uid, username, avatarColor };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, profilePath);
    }
  }

  // Keep private email strictly isolated under /users/{uid}/private/info
  if (user.email) {
    const safeEmail = user.email.slice(0, 254);
    try {
      const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
      if (!privSnap.exists()) {
        await setDoc(doc(db, 'users', uid, 'private', 'info'), {
          uid,
          email: safeEmail,
          updatedAt: serverTimestamp(),
        });
      } else if (privSnap.data().email !== safeEmail) {
        await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
          email: safeEmail,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }

  return profile;
}

export async function saveAccountUsername(uid: string, rawUsername: string): Promise<string> {
  const clean = sanitizeUsername(rawUsername);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      username: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return clean;
}

export async function saveAccountColor(uid: string, color: string): Promise<string> {
  const safe = /^#[0-9a-fA-F]{6}$/.test(color) ? color : pickAvatarColor(uid);
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      avatarColor: safe,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return safe;
}
