import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, requireActiveUser } from '../../../lib/server/firebaseAdmin';

const MEDIA_MAP_PATH = path.join(process.cwd(), 'local-seed', 'media-map.json');

interface MediaEntry {
  relativePath: string;
  fileName: string;
  category: string;
  extension: string;
  sizeBytes: number;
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
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function loadMediaMap(): MediaMap | null {
  if (!fs.existsSync(MEDIA_MAP_PATH)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(MEDIA_MAP_PATH, 'utf8')) as MediaMap;
  } catch {
    return null;
  }
}

export async function GET(request: NextRequest) {
  try {
    await requireActiveUser(request);
  } catch (error) {
    return errorResponse(error);
  }
  const mediaMap = loadMediaMap();
  if (!mediaMap) {
    return NextResponse.json({ items: [] });
  }

  const { searchParams } = new URL(request.url);
  const personId = searchParams.get('personId');
  const fileRel = searchParams.get('file');

  // 1. Vraća listu dokumenata za osobu
  if (personId && !fileRel) {
    const items = mediaMap.byPerson[personId] ?? [];
    return NextResponse.json({ items });
  }

  // 2. Servira sam fajl (isključivo unutar archiveRoot)
  if (fileRel) {
    const rootResolved = path.resolve(mediaMap.archiveRoot);
    const targetResolved = path.resolve(rootResolved, fileRel);
    if (!targetResolved.startsWith(rootResolved + path.sep)) {
      return NextResponse.json({ error: 'Forbidden path' }, { status: 403 });
    }
    if (!fs.existsSync(targetResolved)) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }
    const ext = path.extname(targetResolved).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
    const data = fs.readFileSync(targetResolved);
    return new NextResponse(data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=300'
      }
    });
  }

  return NextResponse.json({ error: 'Missing personId or file parameter' }, { status: 400 });
}
