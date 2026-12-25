import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  personToFirestore,
  relationshipToFirestore,
  withoutUndefined
} from './mappers';
import type { CanonicalScope } from '../export/bundle';

function requireOwner(ownerUid: string): void {
  const user = auth.currentUser;
  if (!user || user.uid !== ownerUid) {
    throw new Error('Owner sign-in required');
  }
}

async function syncProjections(personIds: string[]): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign-in required');
  }
  const token = await user.getIdToken();
  const response = await fetch('/api/search/projections', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ personIds })
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
}

export async function writePerson(
  input: unknown,
  ownerUid: string
): Promise<void> {
  requireOwner(ownerUid);
  const record = personToFirestore(input, ownerUid);
  const personId = record.personId as string;
  await setDoc(doc(db, 'persons', personId), withoutUndefined(record));
  await syncProjections([personId]);
}

export async function writeRelationship(
  input: unknown,
  ownerUid: string
): Promise<void> {
  requireOwner(ownerUid);
  const record = relationshipToFirestore(input);
  const relationshipId = record.relationshipId as string;
  await setDoc(
    doc(db, 'relationships', relationshipId),
    withoutUndefined({ ...record, ownerUid })
  );
  await syncProjections([
    record.fromPersonId as string,
    record.toPersonId as string
  ]);
}

export async function listPersons(
  ownerUid: string
): Promise<Array<Record<string, unknown>>> {
  const snapshot = await getDocs(
    query(collection(db, 'persons'), where('ownerUid', '==', ownerUid))
  );
  return snapshot.docs.map((document) => document.data());
}

export async function listRelationships(): Promise<
  Array<Record<string, unknown>>
> {
  const snapshot = await getDocs(collection(db, 'relationships'));
  return snapshot.docs.map((document) => document.data());
}

export async function listSearchProjections(): Promise<
  Array<Record<string, unknown>>
> {
  const snapshot = await getDocs(collection(db, 'searchProjections'));
  return snapshot.docs.map((document) => document.data());
}

export async function searchPeople(
  text: string
): Promise<Array<Record<string, unknown>>> {
  const needle = text.trim().toLowerCase();
  const projections = await listSearchProjections();
  return projections.filter((projection) => {
    if (
      projection.privacyClass === 'private' &&
      projection.ownerUid !== auth.currentUser?.uid
    ) {
      return false;
    }
    const tokens = Array.isArray(projection.tokens)
      ? projection.tokens.join(' ')
      : '';
    const haystack = `${projection.normalizedName ?? ''} ${
      projection.normalizedFamilyName ?? ''
    } ${tokens}`.toLowerCase();
    return needle.length === 0 || haystack.includes(needle);
  });
}

export async function getExportScope(
  ownerUid: string
): Promise<CanonicalScope> {
  const [persons, relationships, searchProjections] = await Promise.all([
    listPersons(ownerUid),
    listRelationships(),
    listSearchProjections()
  ]);
  return {
    persons,
    relationships,
    evidence: [],
    searchProjections: searchProjections.filter(
      (projection) =>
        projection.privacyClass !== 'private' ||
        projection.ownerUid === ownerUid
    )
  };
}
