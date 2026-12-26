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
  await seedAppUser('owner-1');
});

function dbFor(uid) {
  return env.authenticatedContext(uid).firestore();
}

async function seedAppUser(uid, role = 'member', status = 'active') {
  await env.withSecurityRulesDisabled(async (context) => {
    await context.firestore().collection('app_users').doc(uid).set({ uid, role, status });
  });
}

async function seedEvidence() {
  await seedAppUser('admin-1', 'admin', 'active');
  const owner = dbFor('admin-1');
  await setDoc(doc(owner, 'evidence', 'evidence-1'), {
    evidenceId: 'evidence-1',
    kind: 'primary_source',
    reference: 'synthetic-source-1',
    subjectPersonId: 'person-1',
    ownerUid: 'owner-1'
  });
}

test('admin can create evidence and owner can list it', async () => {
  await seedAppUser('admin-1', 'admin', 'active');
  const owner = dbFor('owner-1');
  const admin = dbFor('admin-1');
  await assertSucceeds(
    setDoc(doc(admin, 'evidence', 'evidence-1'), {
      evidenceId: 'evidence-1',
      kind: 'unconfirmed_claim',
      claim: 'Synthetic unconfirmed claim',
      subjectRelationshipId: 'rel-1',
      ownerUid: 'owner-1'
    })
  );

  const snapshot = await assertSucceeds(
    getDocs(
      query(collection(owner, 'evidence'), where('ownerUid', '==', 'owner-1'))
    )
  );
  expect(snapshot.size).toBe(1);
});

test('other users cannot read or list another owner evidence', async () => {
  await seedEvidence();
  const other = dbFor('other-1');

  await assertFails(getDoc(doc(other, 'evidence', 'evidence-1')));
  await assertFails(
    getDocs(
      query(collection(other, 'evidence'), where('ownerUid', '==', 'owner-1'))
    )
  );

  await assertFails(
    getDocs(
      query(collection(other, 'evidence'), where('ownerUid', '==', 'other-1'))
    )
  );
});

test('evidence rules reject missing ownership and ownership spoofing', async () => {
  const owner = dbFor('owner-1');
  const other = dbFor('other-1');

  await assertFails(
    setDoc(doc(owner, 'evidence', 'invalid'), {
      evidenceId: 'invalid',
      kind: 'primary_source',
      reference: 'synthetic-source-1'
    })
  );
  await assertFails(
    setDoc(doc(other, 'evidence', 'spoofed'), {
      evidenceId: 'spoofed',
      kind: 'record',
      recordReference: 'synthetic-record-1',
      ownerUid: 'owner-1'
    })
  );
});
