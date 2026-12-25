export interface PersonSnapshot {
  readonly exists: boolean;
  readonly id: string;
  data(): Record<string, unknown> | undefined;
}

export async function findPersonById(
  personId: string,
  getById: (id: string) => Promise<PersonSnapshot>,
  findByPersonId: (id: string) => Promise<PersonSnapshot | null>
): Promise<PersonSnapshot | null> {
  const direct = await getById(personId);
  if (direct.exists) {
    return direct;
  }
  return findByPersonId(personId);
}
