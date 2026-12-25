import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  evidenceToFirestore,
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

async function syncProjections(
  personIds: string[],
  required = false
): Promise<void> {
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
  const result = (await response.json()) as { missing?: string[] };
  if (required && result.missing && result.missing.length > 0) {
    throw new Error(`Person not found after setDoc: ${result.missing.join(', ')}`);
  }
}

export async function writePerson(
  input: unknown,
  ownerUid: string
): Promise<void> {
  requireOwner(ownerUid);
  const record = personToFirestore(input, ownerUid);
  const personId = record.personId as string;
  const personRef = doc(db, 'persons', personId);
  await setDoc(personRef, withoutUndefined(record));
  const confirmation = await getDoc(personRef);
  if (!confirmation.exists()) {
    throw new Error('Person not found after setDoc');
  }
  await syncProjections([personRef.id], true);
}

export async function writeRelationship(
  input: unknown,
  ownerUid: string
): Promise<void> {
  requireOwner(ownerUid);
  const record = relationshipToFirestore(input);
  const relationshipId = record.relationshipId as string;
  const relationshipRef = doc(db, 'relationships', relationshipId);
  await setDoc(
    relationshipRef,
    withoutUndefined({ ...record, ownerUid })
  );
  await syncProjections(
    [
      record.fromPersonId as string,
      record.toPersonId as string
    ],
    false
  );
}

export async function writeEvidence(
  input: unknown,
  ownerUid: string
): Promise<void> {
  requireOwner(ownerUid);
  const record = evidenceToFirestore(input, ownerUid);
  const evidenceId = record.evidenceId as string;
  const evidenceRef = doc(db, 'evidence', evidenceId);
  await setDoc(evidenceRef, withoutUndefined(record));
  const confirmation = await getDoc(evidenceRef);
  if (!confirmation.exists()) {
    throw new Error('Evidence not found after setDoc');
  }
}

export async function listPersons(
  ownerUid: string
): Promise<Array<Record<string, unknown>>> {
  const [living, deceased] = await Promise.all([
    getDocs(
      query(
        collection(db, 'persons'),
        where('ownerUid', '==', ownerUid),
        where('living', '==', true),
        where('name', '>=', '')
      )
    ),
    getDocs(
      query(
        collection(db, 'persons'),
        where('ownerUid', '==', ownerUid),
        where('living', '==', false)
      )
    )
  ]);
  return [...living.docs, ...deceased.docs].map((document) => document.data());
}

export async function listRelationships(
  ownerUid: string
): Promise<Array<Record<string, unknown>>> {
  const snapshot = await getDocs(
    query(collection(db, 'relationships'), where('ownerUid', '==', ownerUid))
  );
  return snapshot.docs.map((document) => document.data());
}

export async function listEvidence(
  ownerUid: string
): Promise<Array<Record<string, unknown>>> {
  const snapshot = await getDocs(
    query(collection(db, 'evidence'), where('ownerUid', '==', ownerUid))
  );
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
  const [persons, relationships, evidence, searchProjections] = await Promise.all([
    listPersons(ownerUid),
    listRelationships(ownerUid),
    listEvidence(ownerUid),
    listSearchProjections()
  ]);
  return {
    persons,
    relationships,
    evidence,
    searchProjections: searchProjections.filter(
      (projection) =>
        projection.privacyClass !== 'private' ||
        projection.ownerUid === ownerUid
    )
  };
}
