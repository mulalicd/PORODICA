const {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} = require('@firebase/rules-unit-testing');
const {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where
} = require('firebase/firestore');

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
});

function dbFor(uid) {
  return env.authenticatedContext(uid).firestore();
}

async function seedAppUser(uid, role = 'member', status = 'active') {
  await env.withSecurityRulesDisabled(async (context) => {
    await context.firestore().collection('app_users').doc(uid).set({ uid, role, status });
  });
}

async function seed() {
  await seedAppUser('owner-1');
  const owner = dbFor('owner-1');
  await setDoc(doc(owner, 'persons', 'living-1'), {
    personId: 'living-1',
    name: 'Test Person A',
    living: true,
    ownerUid: 'owner-1',
    placeholder: false
  });
  await setDoc(doc(owner, 'persons', 'deceased-1'), {
    personId: 'deceased-1',
    name: 'Synthetic Deceased',
    living: false,
    ownerUid: 'owner-1',
    placeholder: false
  });
  await setDoc(doc(owner, 'persons', 'placeholder-1'), {
    personId: 'placeholder-1',
    name: '',
    living: true,
    ownerUid: 'owner-1',
    placeholder: true
  });
  await setDoc(doc(owner, 'relationships', 'rel-1'), {
    fromId: 'living-1',
    toId: 'deceased-1',
    role: 'parent',
    cardinality: 'one-to-one',
    ownerUid: 'owner-1'
  });
}

test('owner can list living and deceased persons with rule constraints', async () => {
  await seed();
  const owner = dbFor('owner-1');
  const living = await assertSucceeds(
    getDocs(
      query(
        collection(owner, 'persons'),
        where('ownerUid', '==', 'owner-1'),
        where('living', '==', true),
        where('name', '>=', '')
      )
    )
  );
  const deceased = await assertSucceeds(
    getDocs(
      query(
        collection(owner, 'persons'),
        where('ownerUid', '==', 'owner-1'),
        where('living', '==', false)
      )
    )
  );

  expect(living.size).toBe(2);
  expect(deceased.size).toBe(1);
});

test('owner can list owned relationships', async () => {
  await seed();
  const relationships = await assertSucceeds(
    getDocs(
      query(
        collection(dbFor('owner-1'), 'relationships'),
        where('ownerUid', '==', 'owner-1')
      )
    )
  );

  expect(relationships.size).toBe(1);
});

test('unauthorized users cannot list or read another owner\'s living persons', async () => {
  await seed();
  const other = dbFor('other-1');
  await assertFails(
    getDocs(
      query(
        collection(other, 'persons'),
        where('ownerUid', '==', 'owner-1'),
        where('living', '==', true),
        where('name', '>=', '')
      )
    )
  );
  await assertFails(getDoc(doc(other, 'persons', 'living-1')));

  const ownEmptyResult = await assertSucceeds(
    getDocs(
      query(
        collection(other, 'persons'),
        where('ownerUid', '==', 'other-1'),
        where('living', '==', true),
        where('name', '>=', '')
      )
    )
  );
  expect(ownEmptyResult.empty).toBe(true);
});
