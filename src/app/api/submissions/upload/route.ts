import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { errorResponse, requireActiveUser } from '../../../../lib/server/firebaseAdmin';

const UPLOAD_DIR = path.join(process.cwd(), 'local-seed', 'submissions');
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.pdf', '.doc', '.docx', '.txt']);
const MAX_BYTES = 20 * 1024 * 1024; // 20 MB

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function POST(request: Request) {
  try {
    await requireActiveUser(request);
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Fajl nije priložen.' }, { status: 400 });
    }

    const ext = path.extname(file.name).toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      return NextResponse.json(
        { error: `Tip fajla nije podržan (${ext || 'nepoznat'}). Dozvoljeni su: slike, PDF, DOC/DOCX, TXT.` },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'Fajl prelazi maksimalnu veličinu od 20 MB.' }, { status: 400 });
    }

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const storedName = `${Date.now()}_${safeFileName(file.name)}`;
    const fullPath = path.join(UPLOAD_DIR, storedName);
    const buffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(fullPath, buffer);

    return NextResponse.json({
      storedName,
      originalName: file.name,
      sizeBytes: file.size,
      url: `/api/submissions/upload?file=${encodeURIComponent(storedName)}`
    });
  } catch (err) {
    if (err instanceof Error && (err.message === 'Unauthorized' || err.message === 'Forbidden')) {
      return errorResponse(err);
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Greška pri uploadu fajla.' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    await requireActiveUser(request);
  } catch (error) {
    return errorResponse(error);
  }
  const { searchParams } = new URL(request.url);
  const fileParam = searchParams.get('file');
  if (!fileParam) {
    return NextResponse.json({ error: 'Nedostaje parametar file.' }, { status: 400 });
  }

  const safe = path.basename(fileParam);
  const fullPath = path.join(UPLOAD_DIR, safe);
  if (!fs.existsSync(fullPath)) {
    return NextResponse.json({ error: 'Fajl nije pronađen.' }, { status: 404 });
  }

  const ext = path.extname(safe).toLowerCase();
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
      'Content-Type': contentTypes[ext] || 'application/octet-stream',
      'Cache-Control': 'private, max-age=3600'
    }
  });
}
