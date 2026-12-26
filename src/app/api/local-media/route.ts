import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { canAccessResource } from '../../../lib/access';
import { findPersonById } from '../../../lib/personLookup';
import {
  errorResponse,
  getEmulatorAdmin,
  requireActiveUser,
  type ActiveAppUser
} from '../../../lib/server/firebaseAdmin';

const MEDIA_MAP_PATH = path.join(process.cwd(), 'local-seed', 'media-map.json');

interface MediaEntry {
  relativePath: string;
  fileName: string;
  category: string;
  extension: string;
  sizeBytes: number;
  ownerUid?: string;
}

interface MediaMap {
  archiveRoot: string;
  byPerson: Record<string, MediaEntry[]>;
}

const MIME_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function loadMediaMap(): MediaMap | null {
  if (!fs.existsSync(MEDIA_MAP_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(MEDIA_MAP_PATH, 'utf8')) as MediaMap;
  } catch {
    return null;
  }
}

async function personOwnerId(personId: string): Promise<string | null> {
  const { db } = getEmulatorAdmin();
  const snapshot = await findPersonById(
    personId,
    (id) => db.collection('persons').doc(id).get(),
    async (id) => {
      const fallback = await db
        .collection('persons')
        .where('personId', '==', id)
        .limit(1)
        .get();
      return fallback.empty ? null : fallback.docs[0];
    }
  );
  const ownerUid = snapshot?.data()?.ownerUid;
  return typeof ownerUid === 'string' && ownerUid.length > 0 ? ownerUid : null;
}

async function canAccessPerson(
  user: ActiveAppUser,
  personId: string,
  entries: MediaEntry[]
): Promise<boolean> {
  if (user.role === 'admin') return true;
  const entryOwner = entries.find((entry) => typeof entry.ownerUid === 'string' && entry.ownerUid)?.ownerUid;
  const ownerUid = entryOwner ?? await personOwnerId(personId);
  return ownerUid ? canAccessResource(user, ownerUid) : false;
}

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const user = await requireActiveUser(request);
    const mediaMap = loadMediaMap();
    if (!mediaMap) return NextResponse.json({ items: [] });

    const { searchParams } = new URL(request.url);
    const personId = searchParams.get('personId');
    const fileRel = searchParams.get('file');

    if (personId && !fileRel) {
      const items = mediaMap.byPerson[personId] ?? [];
      if (!await canAccessPerson(user, personId, items)) {
        return errorResponse(new Error('Forbidden'));
      }
      return NextResponse.json({ items });
    }

    if (!fileRel) {
      return NextResponse.json({ error: 'Missing personId or file parameter' }, { status: 400 });
    }

    const rootResolved = path.resolve(mediaMap.archiveRoot);
    const targetResolved = path.resolve(rootResolved, fileRel);
    if (targetResolved === rootResolved || !targetResolved.startsWith(rootResolved + path.sep)) {
      return NextResponse.json({ error: 'Forbidden path' }, { status: 403 });
    }

    const normalizedFile = path.normalize(fileRel);
    const matches = Object.entries(mediaMap.byPerson).flatMap(([ownerPersonId, entries]) =>
      entries
        .filter((entry) => path.normalize(entry.relativePath) === normalizedFile)
        .map((entry) => ({ ownerPersonId, entry }))
    );
    if (matches.length === 0) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    if (user.role !== 'admin') {
      const access = await Promise.all(matches.map(async ({ ownerPersonId, entry }) => {
        const ownerUid = typeof entry.ownerUid === 'string' && entry.ownerUid
          ? entry.ownerUid
          : await personOwnerId(ownerPersonId);
        return ownerUid ? canAccessResource(user, ownerUid) : false;
      }));
      if (!access.some(Boolean)) return errorResponse(new Error('Forbidden'));
    }

    if (!fs.existsSync(targetResolved)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }
    const extension = path.extname(targetResolved).toLowerCase();
    const data = fs.readFileSync(targetResolved);
    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type': MIME_TYPES[extension] ?? 'application/octet-stream',
        'Cache-Control': 'private, max-age=300'
      }
    });
  } catch (error) {
    return errorResponse(error);
  }
}
