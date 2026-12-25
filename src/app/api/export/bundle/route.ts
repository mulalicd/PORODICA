import {
  createExportBundle,
  serializeExportBundle
} from '../../../../export/bundle';
import type { CanonicalScope } from '../../../../export/bundle';
import { assertScopeOwner } from '../../../../lib/access';
import {
  errorResponse,
  requireEmulatorUser
} from '../../../../lib/server/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  try {
    const { uid } = await requireEmulatorUser(request);
    const scope = (await request.json()) as CanonicalScope;
    assertScopeOwner(scope, uid);
    const body = serializeExportBundle(
      createExportBundle(scope, new Date().toISOString())
    );
    return new Response(body, {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="roots-lossless-bundle.json"'
      }
    });
  } catch (error) {
    return errorResponse(error);
  }
}
