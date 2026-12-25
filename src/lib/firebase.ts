import { getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';

const demoProjectId = 'demo-roots-poc';
const app =
  getApps().find((candidate) => candidate.options.projectId === demoProjectId) ??
  initializeApp({
    projectId: demoProjectId,
    apiKey: 'demo-roots-poc'
  });

export const auth = getAuth(app);
export const db = getFirestore(app);

if (typeof window !== 'undefined') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
}
