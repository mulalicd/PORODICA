import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { canAccessResource } from '../../../../lib/access';
import {
  errorResponse,
  getEmulatorAdmin,
  requireActiveUser,
  type ActiveAppUser
} from '../../../../lib/server/firebaseAdmin';

const UPLOAD_DIR = path.join(process.cwd(), 'local-seed', 'submissions');
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.pdf', '.doc', '.docx', '.txt']);
const MAX_BYTES = 20 * 1024 * 1024;

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function parseResource(fileParam: string): { uid: string; fileName: string } | null {
  const parts = fileParam.replace(/\\/g, '/').split('/');
  if (parts.length !== 2) return null;
  const [uid, fileName] = parts;
  if (!uid || !fileName || uid === '.' || uid === '..' || fileName === '.' || fileName === '..') {
    return null;
  }
  if (path.basename(fileName) !== fileName) return null;
  return { uid, fileName };
}

function parseLegacyFileName(fileParam: string): string | null {
  if (fileParam.includes('/') || fileParam.includes('\\')) return null;
  if (fileParam === '.' || fileParam === '..' || path.basename(fileParam) !== fileParam) return null;
  return fileParam;
}

async function canAccessLegacyFile(user: ActiveAppUser, fileName: string): Promise<boolean> {
  if (user.role === 'admin') return true;
  const { db } = getEmulatorAdmin();
  const fileRefs = [
    `/api/submissions/upload?file=${encodeURIComponent(fileName)}`,
    `/api/submissions/upload?file=${fileName}`
  ];
  const snapshots = await Promise.all(
    fileRefs.map((fileRef) => db.collection('submission_queue').where('fileRef', '==', fileRef).get())
  );
  const submissions = new Map<string, Record<string, unknown>>();
  for (const snapshot of snapshots) {
    for (const document of snapshot.docs) submissions.set(document.id, document.data());
  }
  if (submissions.size === 0) return false;
  return [...submissions.values()].every((submission) => submission.submittedByUid === user.uid);
}

export async function POST(request: Request): Promise<Response> {
  try {
    const user = await requireActiveUser(request);
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Fajl nije priložen.' }, { status: 400 });
    }

    const extension = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXT.has(extension)) {
      return NextResponse.json(
        { error: `Tip fajla nije podržan (${extension || 'nepoznato'}). Dozvoljeni su: slike, PDF, DOC/DOCX, TXT.` },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Fajl prelazi maksimalnu veličinu od 20 MB.' }, { status: 400 });
    }

    const storedName = `${Date.now()}_${safeFileName(file.name)}`;
    const directory = path.join(UPLOAD_DIR, user.uid);
    fs.mkdirSync(directory, { recursive: true });
    const fullPath = path.join(directory, storedName);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(fullPath, buffer);
    const resource = `${user.uid}/${storedName}`;

    return NextResponse.json({
      storedName,
      originalName: file.name,
      sizeBytes: file.size,
      url: `/api/submissions/upload?file=${encodeURIComponent(resource)}`
    });
  } catch (error) {
    if (error instanceof Error && (error.message === 'Unauthorized' || error.message === 'Forbidden')) {
      return errorResponse(error);
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Greška pri uploadu fajla.' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    const user = await requireActiveUser(request);
    const { searchParams } = new URL(request.url);
    const fileParam = searchParams.get('file');
    if (!fileParam) {
      return NextResponse.json({ error: 'Nedostaje parametar file.' }, { status: 400 });
    }
    const resource = parseResource(fileParam);
    const legacyFileName = resource ? null : parseLegacyFileName(fileParam);
    if (!resource && !legacyFileName) {
      return NextResponse.json({ error: 'Neispravan put resursa.' }, { status: 400 });
    }
    if (resource && !canAccessResource(user, resource.uid)) {
      return errorResponse(new Error('Forbidden'));
    }
    if (legacyFileName && !await canAccessLegacyFile(user, legacyFileName)) {
      return errorResponse(new Error('Forbidden'));
    }

    const fullPath = resource
      ? path.join(UPLOAD_DIR, resource.uid, resource.fileName)
      : path.join(UPLOAD_DIR, legacyFileName!);
    if (!fs.existsSync(fullPath)) {
      return NextResponse.json({ error: 'Fajl nije pronađen.' }, { status: 404 });
    }
    const extension = path.extname(resource?.fileName ?? legacyFileName ?? '').toLowerCase();
    const contentTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
      '.txt': 'text/plain; charset=utf-8'
    };
    const data = fs.readFileSync(fullPath);
    return new Response(data, {
      headers: {
        'Content-Type': contentTypes[extension] || 'application/octet-stream',
        'Cache-Control': 'private, max-age=3600'
      }
    });
  } catch (error) {
    return errorResponse(error);
  }
}
