import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  type Unsubscribe
} from 'firebase/firestore';
import { db } from './firebase';
import type { AppUserRecord, AppUserStatus } from './governance';

const statuses: AppUserStatus[] = ['pending', 'active', 'rejected', 'suspended', 'revoked'];

export function mapAppUser(uid: string, data: Record<string, unknown>): AppUserRecord {
  const role = data.role === 'admin' || data.role === 'member' ? data.role : null;
  const status = role && statuses.includes(data.status as AppUserStatus)
    ? data.status as AppUserStatus
    : 'revoked';
  return {
    uid: typeof data.uid === 'string' && data.uid.length > 0 ? data.uid : uid,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    role: role ?? 'member',
    status,
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
    grantedByUid: typeof data.grantedByUid === 'string' ? data.grantedByUid : undefined,
    grantedAt: typeof data.grantedAt === 'string' ? data.grantedAt : undefined
  };
}

export async function getAppUser(uid: string): Promise<AppUserRecord | null> {
  const snapshot = await getDoc(doc(db, 'app_users', uid));
  return snapshot.exists() ? mapAppUser(uid, snapshot.data()) : null;
}

export function subscribeToAppUser(
  uid: string,
  onUser: (user: AppUserRecord | null) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'app_users', uid),
    (snapshot) => onUser(snapshot.exists() ? mapAppUser(uid, snapshot.data()) : null),
    (error) => onError(error)
  );
}

export async function createPendingAppUser(
  uid: string,
  email: string,
  displayName: string
): Promise<AppUserRecord> {
  if (!email) throw new Error('Email adresa je obavezna za registraciju.');
  const profile: AppUserRecord = {
    uid,
    email,
    displayName: displayName.trim(),
    role: 'member',
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  await setDoc(doc(db, 'app_users', uid), {
    displayName: profile.displayName,
    email: profile.email,
    role: profile.role,
    status: profile.status,
    createdAt: profile.createdAt
  });
  return profile;
}
