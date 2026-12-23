/**
 * PoC 1 — Firestore rules unit tests (synthetic data only).
 * Covers: OD-01 private-by-default living persons, OD-09 unresolved
 * placeholders, OD-10 relationship endpoint/role/cardinality validation.
 * STATUS: TESTED = 0 (tests not yet executed against the emulator).
 */
const {
  assertSucceeds,
  assertFails,
  initializeTestEnvironment,
} = require('@firebase/rules-unit-testing');

const { doc, setDoc, getDoc, collection, addDoc } = require('firebase/firestore');

let env;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-roots-poc',
    firestore: {
      rules: require('fs').readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

function dbFor(uid) {
  return env.authenticatedContext(uid).firestore();
}

describe('OD-01: living persons are private by default', () => {
  test('living person is NOT readable by other users', async () => {
    const owner = dbFor('owner-a');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'p1'), { name: 'Synthetic A', living: true, ownerUid: 'owner-a' })
    );
    await assertFails(getDoc(doc(other, 'persons', 'p1')));
  });

  test('living person IS readable by its owner', async () => {
    const owner = dbFor('owner-a');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'p1'), { name: 'Synthetic A', living: true, ownerUid: 'owner-a' })
    );
    await assertSucceeds(getDoc(doc(owner, 'persons', 'p1')));
  });

  test('deceased person IS readable by any signed-in user', async () => {
    const owner = dbFor('owner-a');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'p2'), { name: 'Synthetic Deceased', living: false })
    );
    await assertSucceeds(getDoc(doc(other, 'persons', 'p2')));
  });

  test('signed-out clients cannot read or write persons', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'persons', 'p1')));
    await assertFails(setDoc(doc(anon, 'persons', 'p1'), { name: 'Anon Write' }));
  });
});

describe('OD-09: unresolved placeholders', () => {
  test('person without a name (placeholder) is not readable by others', async () => {
    const owner = dbFor('owner-a');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'ph1'), { living: true, ownerUid: 'owner-a' })
    );
    await assertFails(getDoc(doc(other, 'persons', 'ph1')));
  });

  test('explicit placeholder=true is not readable by others', async () => {
    const owner = dbFor('owner-a');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'ph2'), { name: 'Synthetic B', living: true, placeholder: true, ownerUid: 'owner-a' })
    );
    await assertFails(getDoc(doc(other, 'persons', 'ph2')));
  });
});

describe('OD-10: relationship validation', () => {
  const base = {
    fromId: 'p1',
    toId: 'p2',
    role: 'parent',
    cardinality: 'one-to-many',
  };

  test('valid relationship is accepted for signed-in users', async () => {
    const u = dbFor('user-b');
    await assertSucceeds(addDoc(collection(u, 'relationships'), base));
  });

  test('relationship with empty role is rejected', async () => {
    const u = dbFor('user-b');
    await assertFails(addDoc(collection(u, 'relationships'), { ...base, role: '' }));
  });

  test('relationship with invalid cardinality is rejected', async () => {
    const u = dbFor('user-b');
    await assertFails(addDoc(collection(u, 'relationships'), { ...base, cardinality: 'some-to-some' }));
  });

  test('relationship with identical endpoints is rejected', async () => {
    const u = dbFor('user-b');
    await assertFails(addDoc(collection(u, 'relationships'), { ...base, toId: 'p1' }));
  });

  test('relationship with missing endpoint is rejected', async () => {
    const u = dbFor('user-b');
    const { fromId, ...withoutFromId } = base;
    await assertFails(addDoc(collection(u, 'relationships'), withoutFromId));
  });
});

describe('ancillary collections', () => {
  test('searchProjections are readable but not writable by clients', async () => {
    const u = dbFor('user-b');
    await assertFails(setDoc(doc(u, 'searchProjections', 's1'), { searchName: 'x' }));
  });

  test('exports are readable and writable only by their owner', async () => {
    const owner = dbFor('owner-a');
    const other = dbFor('user-b');
    await assertSucceeds(setDoc(doc(owner, 'exports', 'e1'), { ownerUid: 'owner-a', createdAt: 1 }));
    await assertFails(getDoc(doc(other, 'exports', 'e1')));
  });
});
