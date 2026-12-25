import { generateSearchProjections } from '../../../../search/projections';
import { projectionInputFromPerson } from '../../../../lib/mappers';
import {
  errorResponse,
  getEmulatorAdmin,
  requireEmulatorUser
} from '../../../../lib/server/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  try {
    const { uid } = await requireEmulatorUser(request);
    const body = (await request.json()) as { personIds?: unknown };
    if (
      !Array.isArray(body.personIds) ||
      body.personIds.length === 0 ||
      !body.personIds.every((id) => typeof id === 'string')
    ) {
      throw new Error('Invalid personIds');
    }
    const personIds = [...new Set(body.personIds)] as string[];
    const { db } = getEmulatorAdmin();
    const projections: Array<Record<string, unknown>> = [];

    for (const personId of personIds) {
      const snapshot = await db.collection('persons').doc(personId).get();
      if (!snapshot.exists) {
        throw new Error('Person not found');
      }
      const data = snapshot.data();
      if (!data || data.ownerUid !== uid) {
        throw new Error('Forbidden');
      }
      const [projection] = generateSearchProjections(
        [projectionInputFromPerson(data)],
        'poc4',
        'poc4-version'
      );
      projections.push({ ...projection, ownerUid: uid });
    }

    const batch = db.batch();
    for (const projection of projections) {
      batch.set(
        db.collection('searchProjections').doc(projection.projectionId as string),
        projection
      );
    }
    await batch.commit();
    return Response.json({ written: projections.length });
  } catch (error) {
    return errorResponse(error);
  }
}
