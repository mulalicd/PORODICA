export interface AccessScope {
  persons: Array<Record<string, unknown>>;
  relationships: Array<Record<string, unknown>>;
  evidence: Array<Record<string, unknown>>;
  searchProjections: Array<Record<string, unknown>>;
}

export function assertScopeOwner(scope: AccessScope, uid: string): void {
  if (uid.length === 0) {
    throw new Error('Forbidden');
  }
  for (const person of scope.persons) {
    const isPrivate =
      person.visibility === 'private' ||
      person.privacyClass === 'private' ||
      person.isLiving === true ||
      person.living === true;
    if (isPrivate && person.ownerUid !== uid) {
      throw new Error('Forbidden');
    }
  }
  for (const record of scope.evidence) {
    if (record.ownerUid !== uid) {
      throw new Error('Forbidden');
    }
  }
  for (const collection of [scope.relationships, scope.searchProjections]) {
    for (const record of collection) {
      if (record.ownerUid !== undefined && record.ownerUid !== uid) {
        throw new Error('Forbidden');
      }
    }
  }
}
