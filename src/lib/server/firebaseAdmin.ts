import 'server-only';

import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const demoProjectId = 'demo-roots-poc';

function assertLoopbackHost(value: string | undefined, name: string): void {
  if (!value || !/^(127\.0\.0\.1|localhost|::1)(:\d+)?$/.test(value)) {
    throw new Error(`${name} must point to a loopback emulator`);
  }
}

function emulatorApp() {
  assertLoopbackHost(
    process.env.FIRESTORE_EMULATOR_HOST,
    'FIRESTORE_EMULATOR_HOST'
  );
  assertLoopbackHost(
    process.env.FIREBASE_AUTH_EMULATOR_HOST,
    'FIREBASE_AUTH_EMULATOR_HOST'
  );
  const existing = getApps().find(
    (app) => app.options.projectId === demoProjectId
  );
  if (existing) {
    return existing;
  }
  if (getApps().length > 0) {
    throw new Error('A non-demo Firebase app is already initialized');
  }
  return initializeApp({ projectId: demoProjectId });
}

export function getEmulatorAdmin() {
  const app = emulatorApp();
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

export function errorResponse(error: unknown): Response {
  const message = error instanceof Error ? error.message : 'Bad request';
  const status = message === 'Unauthorized' ? 401 : message === 'Forbidden' ? 403 : 400;
  return Response.json({ error: message }, { status });
}
