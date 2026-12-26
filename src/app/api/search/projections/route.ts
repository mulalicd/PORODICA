import { generateSearchProjections } from '../../../../search/projections';
import { projectionInputFromPerson } from '../../../../lib/mappers';
import { findPersonById } from '../../../../lib/personLookup';
import {
  errorResponse,
  getEmulatorAdmin,
  requireAdmin
} from '../../../../lib/server/firebaseAdmin';

export const runtime = 'nodejs';

export async function POST(request: Request): Promise<Response> {
  try {
    await requireAdmin(request);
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
    const missing: string[] = [];

    for (const personId of personIds) {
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
      if (!snapshot) {
        missing.push(personId);
        continue;
      }
      const data = snapshot.data();
      if (!data || typeof data.ownerUid !== 'string' || data.ownerUid.length === 0) {
        throw new Error('Forbidden');
      }
      const ownerUid = data.ownerUid;
      const [projection] = generateSearchProjections(
        [projectionInputFromPerson({ ...data, personId: snapshot.id })],
        'poc4',
        'poc4-version'
      );
      projections.push({ ...projection, ownerUid });
    }

    if (projections.length > 0) {
      const batch = db.batch();
      for (const projection of projections) {
        batch.set(
          db.collection('searchProjections').doc(projection.projectionId as string),
          projection
        );
      }
      await batch.commit();
    }
    return Response.json({ written: projections.length, missing });
  } catch (error) {
    return errorResponse(error);
  }
}
