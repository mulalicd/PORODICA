export interface SearchPersonInput {
  personId: string;
  displayName?: string;
  givenName?: string;
  familyName?: string;
  isLiving?: boolean;
  visibility?: 'private' | 'authorized_disclosure' | 'public';
  branchScope?: string;
}

export interface SearchProjection {
  projectionId: string;
  entityType: 'person';
  entityId: string;
  generationId: string;
  sourceCanonicalVersion: string;
  privacyClass: 'private' | 'authorized_disclosure' | 'public';
  branchScope: string;
  normalizedName: string;
  normalizedFamilyName: string;
  tokens: string[];
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function variantsFor(value: string): string[] {
  const original = value.trim().toLowerCase();
  const normalized = normalizeText(value);
  const variants = new Set<string>();

  for (const variant of [original, normalized]) {
    for (const part of variant.split(/\s+/).filter(Boolean)) {
      variants.add(part);
      for (let length = 2; length <= part.length; length += 1) {
        variants.add(part.slice(0, length));
      }
    }
  }

  if (normalized) {
    variants.add(normalized);
    variants.add(normalized.replace(/\s+/g, ''));
  }

  return Array.from(variants).filter(Boolean);
}

export function generateSearchProjections(
  people: SearchPersonInput[],
  generationId: string,
  sourceCanonicalVersion: string
): SearchProjection[] {
  return people.map((person) => {
    const normalizedName = normalizeText(
      [person.displayName, person.givenName, person.familyName].filter(Boolean).join(' ')
    );
    const normalizedFamilyName = normalizeText(person.familyName ?? '');
    const tokens = new Set<string>();

    for (const value of [
      person.displayName,
      person.givenName,
      person.familyName,
      normalizedName,
      normalizedFamilyName
    ]) {
      if (value) {
        for (const token of variantsFor(value)) {
          tokens.add(token);
        }
      }
    }

    return {
      projectionId: `${person.personId}:${generationId}`,
      entityType: 'person',
      entityId: person.personId,
      generationId,
      sourceCanonicalVersion,
      privacyClass: person.visibility ?? 'private',
      branchScope: person.branchScope ?? 'default',
      normalizedName,
      normalizedFamilyName,
      tokens: Array.from(tokens).sort()
    };
  });
}
