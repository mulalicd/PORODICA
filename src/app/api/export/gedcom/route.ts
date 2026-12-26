import JSZip from 'jszip';
import { generateGedcomExport } from '../../../../export/gedcom';
import type { CanonicalScope } from '../../../../export/bundle';
import { assertScopeOwner } from '../../../../lib/access';
import {
  errorResponse,
  requireAdmin
} from '../../../../lib/server/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  try {
    const user = await requireAdmin(request);
    const scope = (await request.json()) as CanonicalScope;
    assertScopeOwner(scope, user.uid, user.role);
    const result = generateGedcomExport(scope, new Date().toISOString());
    const zip = new JSZip();
    zip.file('roots.ged', result.gedcom);
    zip.file('loss-report.json', result.lossReportJson);
    const buffer = await zip.generateAsync({ type: 'nodebuffer' });
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition':
          'attachment; filename="roots-gedcom-loss-report.zip"'
      }
    });
  } catch (error) {
    return errorResponse(error);
  }
}
