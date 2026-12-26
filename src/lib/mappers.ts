import { evidenceSchema } from '../schemas/evidence';
import { personSchema } from '../schemas/person';
import { relationshipSchema } from '../schemas/relationship';

export interface ProjectionPersonInput {
  personId: string;
  displayName?: string;
  givenName?: string;
  familyName?: string;
  isLiving?: boolean;
  visibility: 'private' | 'authorized_disclosure' | 'public';
  branchScope: string;
}

export function withoutUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) =>
      item === undefined ? null : withoutUndefined(item)
    ) as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (nested !== undefined) {
        result[key] = withoutUndefined(nested);
      }
    }
    return result as T;
  }
  return value;
}

function normalizeEvidenceInput(input: unknown): unknown {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return input;
  }
  const record = { ...(input as Record<string, unknown>) };
  if (record.personId !== undefined) {
    if (record.subjectPersonId === undefined) {
      record.subjectPersonId = record.personId;
    }
    delete record.personId;
  }
  if (record.relationshipId !== undefined) {
    if (record.subjectRelationshipId === undefined) {
      record.subjectRelationshipId = record.relationshipId;
    }
    delete record.relationshipId;
  }
  return record;
}

export function evidenceToFirestore(
  input: unknown,
  ownerUid: string
): Record<string, unknown> {
  const evidence = evidenceSchema.parse(normalizeEvidenceInput(input));
  return withoutUndefined({ ...evidence, ownerUid });
}

export function evidenceFromFirestore(
  data: Record<string, unknown>
): Record<string, unknown> {
  return withoutUndefined(evidenceSchema.parse(normalizeEvidenceInput(data)));
}

export function personToFirestore(
  input: unknown,
  ownerUid: string
): Record<string, unknown> {
  const person = personSchema.parse(input);
  return withoutUndefined({
    ...person,
    name: person.displayName ?? '',
    living: person.isLiving,
    ownerUid,
    placeholder: person.recordKind === 'placeholder'
  });
}

export function personFromFirestore(
  data: Record<string, unknown>
): Record<string, unknown> {
  return personSchema.parse({
    personId: data.personId,
    recordKind: data.placeholder === true ? 'placeholder' : 'real',
    placeholderStatus: data.placeholder === true ? 'unresolved' : 'resolved',
    isLiving: data.livingStatus === 'unknown'
      ? undefined
      : data.isLiving ?? data.living ?? true,
    visibility: data.visibility ?? data.privacyClass ?? 'private',
    ownerUid: data.ownerUid,
    displayName: data.displayName ?? data.name
  });
}

export function cardinalityToRules(rule: {
  min: number;
  max: number | null;
}): 'one-to-one' | 'one-to-many' | 'many-to-many' {
  if (rule.min === 1 && rule.max === 1) {
    return 'one-to-one';
  }
  if (rule.min === 1 && rule.max !== 1) {
    return 'one-to-many';
  }
  return 'many-to-many';
}

export function cardinalityFromRules(
  cardinality: unknown
): { min: number; max: number | null } {
  if (cardinality === 'one-to-one') {
    return { min: 1, max: 1 };
  }
  if (cardinality === 'one-to-many') {
    return { min: 1, max: null };
  }
  if (cardinality === 'many-to-many') {
    return { min: 0, max: null };
  }
  throw new Error('Unsupported cardinality');
}

export function relationshipToFirestore(
  input: unknown
): Record<string, unknown> {
  const relationship = relationshipSchema.parse(input);
  return withoutUndefined({
    ...relationship,
    fromId: relationship.fromPersonId,
    toId: relationship.toPersonId,
    cardinality: cardinalityToRules(relationship.cardinalityRule)
  });
}

export function relationshipFromFirestore(
  data: Record<string, unknown>
): Record<string, unknown> {
  return relationshipSchema.parse({
    relationshipId: data.relationshipId,
    fromPersonId: data.fromPersonId ?? data.fromId,
    toPersonId: data.toPersonId ?? data.toId,
    direction: data.direction,
    role: data.role,
    relationshipType: data.relationshipType,
    cardinalityRuleId: data.cardinalityRuleId,
    cardinalityRule:
      data.cardinalityRule ?? cardinalityFromRules(data.cardinality)
  });
}

export function projectionInputFromPerson(
  data: Record<string, unknown>
): ProjectionPersonInput {
  if (typeof data.personId !== 'string' || data.personId.length === 0) {
    throw new Error('personId is required');
  }
  const visibility = data.visibility ?? data.privacyClass;
  return {
    personId: data.personId,
    displayName:
      typeof data.displayName === 'string'
        ? data.displayName
        : typeof data.name === 'string'
          ? data.name
          : undefined,
    givenName: typeof data.givenName === 'string' ? data.givenName : undefined,
    familyName: typeof data.familyName === 'string' ? data.familyName : undefined,
    isLiving:
      data.livingStatus === 'unknown'
        ? undefined
        : typeof data.isLiving === 'boolean'
          ? data.isLiving
          : typeof data.living === 'boolean'
            ? data.living
            : true,
    visibility:
      visibility === 'authorized_disclosure' || visibility === 'public'
        ? visibility
        : 'private',
    branchScope: typeof data.branchScope === 'string' ? data.branchScope : 'default'
  };
}
