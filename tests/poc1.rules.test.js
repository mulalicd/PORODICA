const {
  assertSucceeds,
  assertFails,
  initializeTestEnvironment
} = require('@firebase/rules-unit-testing');
const { doc, setDoc, getDoc, collection, addDoc } = require('firebase/firestore');

let env;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-roots-poc',
    firestore: {
      rules: require('fs').readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080
    }
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await seedAppUser('owner-a');
  await seedAppUser('admin-1', 'admin', 'active');
});

function dbFor(uid) {
  return env.authenticatedContext(uid).firestore();
}

async function seedAppUser(uid, role = 'member', status = 'active') {
  await env.withSecurityRulesDisabled(async (context) => {
    await context.firestore().collection('app_users').doc(uid).set({ uid, role, status });
  });
}

describe('person access', () => {
  test('admin can write and owner can read a living person', async () => {
    const admin = dbFor('admin-1');
    const owner = dbFor('owner-a');
    await assertSucceeds(
      setDoc(doc(admin, 'persons', 'p1'), {
        name: 'Synthetic A',
        living: true,
        ownerUid: 'owner-a'
      })
    );
    await assertSucceeds(getDoc(doc(owner, 'persons', 'p1')));
  });

  test('non-owner without active membership cannot read a living person', async () => {
    const owner = dbFor('admin-1');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'p1'), {
        name: 'Synthetic A',
        living: true,
        ownerUid: 'owner-a'
      })
    );
    await assertFails(getDoc(doc(other, 'persons', 'p1')));
  });

  test('active member can read a deceased person', async () => {
    await seedAppUser('user-b');
    const owner = dbFor('admin-1');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'p2'), {
        name: 'Synthetic Deceased',
        living: false,
        ownerUid: 'owner-a'
      })
    );
    await assertSucceeds(getDoc(doc(other, 'persons', 'p2')));
  });

  test('signed-out clients cannot read or write persons', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anon, 'persons', 'p1')));
    await assertFails(
      setDoc(doc(anon, 'persons', 'p1'), {
        name: 'Anon Write',
        ownerUid: 'owner-a'
      })
    );
  });

  test('a user cannot write a person for another owner', async () => {
    const other = dbFor('user-b');
    await assertFails(
      setDoc(doc(other, 'persons', 'p3'), {
        name: 'Synthetic B',
        ownerUid: 'owner-a'
      })
    );
  });
});

describe('unresolved person access', () => {
  test('person without a name is private from non-members', async () => {
    const owner = dbFor('admin-1');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'ph1'), {
        living: true,
        ownerUid: 'owner-a'
      })
    );
    await assertFails(getDoc(doc(other, 'persons', 'ph1')));
  });

  test('explicit placeholder is private from non-members', async () => {
    const owner = dbFor('admin-1');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(owner, 'persons', 'ph2'), {
        name: 'Synthetic B',
        living: true,
        placeholder: true,
        ownerUid: 'owner-a'
      })
    );
    await assertFails(getDoc(doc(other, 'persons', 'ph2')));
  });
});

describe('relationship ownership', () => {
  beforeEach(async () => {
    await seedAppUser('user-b');
  });

  const base = {
    fromId: 'p1',
    toId: 'p2',
    role: 'parent',
    cardinality: 'one-to-many',
    ownerUid: 'user-b'
  };

  test('admin can create a relationship', async () => {
    const user = dbFor('admin-1');
    await assertSucceeds(addDoc(collection(user, 'relationships'), base));
  });

  test('relationship for another owner is rejected', async () => {
    const user = dbFor('user-b');
    await assertFails(
      addDoc(collection(user, 'relationships'), { ...base, ownerUid: 'owner-a' })
    );
  });

  test('relationship without ownerUid is rejected', async () => {
    const user = dbFor('user-b');
    await assertFails(
      addDoc(collection(user, 'relationships'), {
        fromId: base.fromId,
        toId: base.toId,
        role: base.role,
        cardinality: base.cardinality
      })
    );
  });

  test('signed-out relationship write is rejected', async () => {
    const anon = env.unauthenticatedContext().firestore();
    await assertFails(addDoc(collection(anon, 'relationships'), base));
  });
});

describe('ancillary collections', () => {
  test('admin can write projections and active members cannot', async () => {
    await seedAppUser('user-b', 'member', 'active');
    const admin = dbFor('admin-1');
    const other = dbFor('user-b');
    await assertSucceeds(
      setDoc(doc(admin, 'searchProjections', 's1'), {
        searchName: 'x',
        ownerUid: 'owner-a'
      })
    );
    await assertFails(
      setDoc(doc(other, 'searchProjections', 's2'), {
        searchName: 'x',
        ownerUid: 'owner-a'
      })
    );
  });

  test('app_users are readable by themselves and admins', async () => {
    await seedAppUser('owner-a');
    await seedAppUser('admin-1', 'admin');
    const owner = dbFor('owner-a');
    const other = dbFor('user-b');
    const admin = dbFor('admin-1');

    await assertSucceeds(getDoc(doc(owner, 'app_users', 'owner-a')));
    await assertFails(getDoc(doc(other, 'app_users', 'owner-a')));
    await assertSucceeds(getDoc(doc(admin, 'app_users', 'owner-a')));
  });
});
