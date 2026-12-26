import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from './firebase';
import type { KnowledgeImport, KnowledgeRecord } from './knowledgeBase';

function cleanRecord(value: KnowledgeRecord): KnowledgeRecord {
  const result: KnowledgeRecord = {};
  for (const [key, nested] of Object.entries(value)) {
    if (nested === undefined) continue;
    if (Array.isArray(nested)) {
      result[key] = nested
        .filter((entry) => entry !== undefined)
        .map((entry) => entry && typeof entry === 'object' ? cleanRecord(entry as KnowledgeRecord) : entry);
    } else if (nested && typeof nested === 'object') {
      result[key] = cleanRecord(nested as KnowledgeRecord);
    } else {
      result[key] = nested;
    }
  }
  return result;
}

async function requireUser(ownerUid: string) {
  const user = auth.currentUser;
  if (!user || user.uid !== ownerUid) throw new Error('Owner sign-in required');
  const profile = await getDoc(doc(db, 'app_users', ownerUid));
  const data = profile.data();
  if (!profile.exists() || data?.status !== 'active' || data?.role !== 'admin') {
    throw new Error('Active administrator required');
  }
  return user;
}

function stableHash(value: string): string {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) | 0;
  }
  return (hash >>> 0).toString(36);
}

function idFor(record: KnowledgeRecord, key: string, prefix: string, stable = false): string {
  const value = typeof record[key] === 'string' ? record[key].trim() : '';
  if (value) return value;
  return stable ? `${prefix}-${stableHash(JSON.stringify(record))}` : `${prefix}-${Date.now()}`;
}

async function mergeRecord(
  collectionName: 'persons' | 'relationships' | 'evidence',
  id: string,
  input: KnowledgeRecord,
  ownerUid: string
): Promise<boolean> {
  if (!id) throw new Error('ID je obavezan.');
  const reference = doc(db, collectionName, id);
  const existing = await getDoc(reference);
  const existingOwner = existing.exists() ? existing.data().ownerUid : undefined;
  const record = cleanRecord({
    ...input,
    ownerUid: typeof existingOwner === 'string' && existingOwner ? existingOwner : ownerUid,
    updatedAt: new Date().toISOString()
  });
  await setDoc(reference, record, { merge: true });
  return !existing.exists();
}

async function syncProjections(personIds: string[], ownerUid: string): Promise<void> {
  const user = await requireUser(ownerUid);
  const token = await user.getIdToken();
  for (let index = 0; index < personIds.length; index += 50) {
    const response = await fetch('/api/search/projections', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ personIds: personIds.slice(index, index + 50) })
    });
    if (!response.ok) throw new Error(await response.text());
  }
}

export async function saveAdminPerson(input: KnowledgeRecord, ownerUid: string): Promise<void> {
  await requireUser(ownerUid);
  const id = idFor(input, 'personId', 'person');
  const displayName = typeof input.displayName === 'string' ? input.displayName.trim() : '';
  if (!displayName) throw new Error('Ime i prezime su obavezni.');
  const livingStatus = input.livingStatus === 'living' || input.livingStatus === 'deceased' || input.livingStatus === 'unknown'
    ? input.livingStatus
    : input.isLiving === false
      ? 'deceased'
      : input.isLiving === true
        ? 'living'
        : 'unknown';
  const isLiving = livingStatus === 'deceased' ? false : livingStatus === 'living' ? true : undefined;
  await mergeRecord('persons', id, {
    ...input,
    personId: id,
    displayName,
    name: displayName,
    recordKind: input.recordKind ?? 'real',
    placeholder: input.placeholder ?? false,
    isLiving,
    living: isLiving,
    livingStatus,
    visibility: input.visibility ?? 'private'
  }, ownerUid);
  await syncProjections([id], ownerUid);
}

export async function saveAdminRelationship(input: KnowledgeRecord, ownerUid: string): Promise<void> {
  await requireUser(ownerUid);
  const id = idFor(input, 'relationshipId', 'relationship');
  const fromPersonId = typeof input.fromPersonId === 'string' ? input.fromPersonId : typeof input.fromId === 'string' ? input.fromId : '';
  const toPersonId = typeof input.toPersonId === 'string' ? input.toPersonId : typeof input.toId === 'string' ? input.toId : '';
  if (!fromPersonId || !toPersonId || fromPersonId === toPersonId) {
    throw new Error('Odaberite dve različite osobe.');
  }
  await mergeRecord('relationships', id, {
    ...input,
    relationshipId: id,
    fromPersonId,
    toPersonId,
    fromId: fromPersonId,
    toId: toPersonId,
    direction: input.direction ?? 'parent_to_child',
    role: input.role ?? 'partner',
    relationshipType: input.relationshipType ?? 'marriage',
    cardinalityRuleId: input.cardinalityRuleId ?? 'one-to-one',
    cardinalityRule: input.cardinalityRule ?? { min: 0, max: 1 }
  }, ownerUid);
  await syncProjections([fromPersonId, toPersonId], ownerUid);
}

export async function uploadAdminPhoto(file: File, ownerUid: string): Promise<string> {
  const user = await requireUser(ownerUid);
  if (file.size <= 0 || file.size > 20 * 1024 * 1024) throw new Error('Fajl mora biti veličine do 20 MB.');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  if (process.env.NEXT_PUBLIC_USE_EMULATORS === 'true') {
    const body = new FormData();
    body.append('file', file);
    const token = await user.getIdToken();
    const response = await fetch('/api/submissions/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body
    });
    const data = await response.json() as { url?: string; error?: string };
    if (!response.ok || !data.url) throw new Error(data.error ?? 'Upload nije uspio.');
    return data.url;
  }
  const path = `submissions/${ownerUid}/${Date.now()}_${safeName}`;
  const reference = ref(storage, path);
  await uploadBytes(reference, file, { contentType: file.type || 'application/octet-stream' });
  return getDownloadURL(reference);
}

export interface KnowledgeImportResult {
  persons: number;
  relationships: number;
  evidence: number;
  projectionErrors: string[];
}

export async function importKnowledgeBase(
  incoming: KnowledgeImport,
  ownerUid: string
): Promise<KnowledgeImportResult> {
  await requireUser(ownerUid);
  const result: KnowledgeImportResult = { persons: 0, relationships: 0, evidence: 0, projectionErrors: [] };
  const personIds: string[] = [];
  for (const person of incoming.persons) {
    const id = idFor(person, 'personId', 'person', true);
    personIds.push(id);
    await mergeRecord('persons', id, { ...person, personId: id }, ownerUid);
    result.persons += 1;
  }
  for (const relationship of incoming.relationships) {
    const id = idFor(relationship, 'relationshipId', 'relationship', true);
    await mergeRecord('relationships', id, { ...relationship, relationshipId: id }, ownerUid);
    result.relationships += 1;
  }
  const evidence = new Map<string, KnowledgeRecord>();
  for (const record of [...incoming.evidence, ...incoming.burialPlots]) {
    const id = idFor(record, 'evidenceId', 'evidence', true);
    evidence.set(id, { ...record, evidenceId: id });
  }
  for (const record of evidence.values()) {
    await mergeRecord('evidence', textId(record.evidenceId), record, ownerUid);
    result.evidence += 1;
  }
  try {
    await syncProjections(personIds, ownerUid);
  } catch (error) {
    result.projectionErrors.push(error instanceof Error ? error.message : 'Projekcije nisu sinhronizovane.');
  }
  return result;
}

function textId(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
