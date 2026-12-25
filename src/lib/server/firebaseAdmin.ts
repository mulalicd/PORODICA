import 'server-only';

import {
  applicationDefault,
  getApps,
  initializeApp,
  type App
} from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const demoProjectId = 'demo-roots-poc';

function assertLoopbackHost(value: string | undefined, name: string): void {
  if (!value || !/^(127\.0\.0\.1|localhost|::1)(:\d+)?$/.test(value)) {
    throw new Error(`${name} must point to a loopback emulator`);
  }
}

function adminApp(): App {
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const useEmulators = Boolean(firestoreHost || authHost);
  const projectId = useEmulators
    ? demoProjectId
    : process.env.FIREBASE_ADMIN_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!projectId) {
    throw new Error('Firebase Admin project is not configured');
  }
  if (useEmulators) {
    assertLoopbackHost(firestoreHost, 'FIRESTORE_EMULATOR_HOST');
    assertLoopbackHost(authHost, 'FIREBASE_AUTH_EMULATOR_HOST');
  }
  const existing = getApps().find((app) => app.options.projectId === projectId);
  if (existing) return existing;
  if (getApps().length > 0) {
    throw new Error('A non-matching Firebase app is already initialized');
  }
  return initializeApp(
    useEmulators
      ? { projectId }
      : { credential: applicationDefault(), projectId }
  );
}

export function getEmulatorAdmin() {
  const app = adminApp();
  return {
    db: getFirestore(app),
    auth: getAuth(app)
  };
}

export async function requireEmulatorUser(
  request: Request
): Promise<{ uid: string }> {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) {
    throw new Error('Unauthorized');
  }
  const { auth } = getEmulatorAdmin();
  try {
    const decoded = await auth.verifyIdToken(header.slice('Bearer '.length));
    return { uid: decoded.uid };
  } catch {
    throw new Error('Unauthorized');
  }
}

export interface ActiveAppUser {
  uid: string;
  role: 'admin' | 'member';
  status: 'active';
  email?: string;
  displayName?: string;
}

export async function requireActiveUser(
  request: Request
): Promise<ActiveAppUser> {
  const { uid } = await requireEmulatorUser(request);
  const { db } = getEmulatorAdmin();
  const snapshot = await db.collection('app_users').doc(uid).get();
  const data = snapshot.data();
  if (
    !snapshot.exists ||
    !data ||
    data.status !== 'active' ||
    (data.role !== 'admin' && data.role !== 'member')
  ) {
    throw new Error('Forbidden');
  }
  return {
    uid,
    role: data.role,
    status: 'active',
    email: typeof data.email === 'string' ? data.email : undefined,
    displayName: typeof data.displayName === 'string' ? data.displayName : undefined
  };
}

export async function requireAdmin(
  request: Request
): Promise<ActiveAppUser> {
  const user = await requireActiveUser(request);
  if (user.role !== 'admin') throw new Error('Forbidden');
  return user;
}

export function errorResponse(error: unknown): Response {
  const message = error instanceof Error ? error.message : 'Bad request';
  const status = message === 'Unauthorized' ? 401 : message === 'Forbidden' ? 403 : 400;
  return Response.json({ error: message }, { status });
}
