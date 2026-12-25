import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  updateDoc
} from 'firebase/firestore';
import { db } from './firebase';
import { mapAppUser } from './appUsers';
import type { AppUserRecord, AppUserRole, AppUserStatus, SubmissionRecord } from './governance';

export type AdminRecord = Record<string, unknown>;

export interface AdminOverview {
  users: AppUserRecord[];
  persons: AdminRecord[];
  relationships: AdminRecord[];
  evidence: AdminRecord[];
  submissions: SubmissionRecord[];
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const [users, persons, relationships, evidence, submissions] = await Promise.all([
    getDocs(collection(db, 'app_users')),
    getDocs(collection(db, 'persons')),
    getDocs(collection(db, 'relationships')),
    getDocs(collection(db, 'evidence')),
    getDocs(collection(db, 'submission_queue'))
  ]);
  return {
    users: users.docs.map((snapshot) => mapAppUser(snapshot.id, snapshot.data())),
    persons: persons.docs.map((snapshot) => snapshot.data()),
    relationships: relationships.docs.map((snapshot) => snapshot.data()),
    evidence: evidence.docs.map((snapshot) => snapshot.data()),
    submissions: submissions.docs.map((snapshot) => snapshot.data() as SubmissionRecord)
  };
}

export async function updateAppUser(
  uid: string,
  changes: {
    role?: AppUserRole;
    status?: AppUserStatus;
    grantedByUid?: string;
    grantedAt?: string;
  }
): Promise<void> {
  await updateDoc(doc(db, 'app_users', uid), changes);
}

export async function removeAppUser(uid: string): Promise<void> {
  await deleteDoc(doc(db, 'app_users', uid));
}
