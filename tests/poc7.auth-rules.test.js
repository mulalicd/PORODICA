const {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} = require('@firebase/rules-unit-testing');
const {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc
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
  await seedAppUser('owner-1', 'member', 'active');
  await seedAppUser('admin-1', 'admin', 'active');
});

function dbFor(uid, email) {
  return env.authenticatedContext(uid, email ? { email } : undefined).firestore();
}

async function seedAppUser(uid, role = 'member', status = 'active') {
  await env.withSecurityRulesDisabled(async (context) => {
    await context.firestore().collection('app_users').doc(uid).set({ uid, role, status });
  });
}

async function seedProtectedData() {
  const admin = dbFor('admin-1');
  await setDoc(doc(admin, 'persons', 'person-1'), {
    personId: 'person-1',
    name: 'Synthetic Person',
    ownerUid: 'owner-1'
  });
  await env.withSecurityRulesDisabled(async (context) => {
    await context.firestore().collection('submission_queue').doc('submission-1').set({
      submissionId: 'submission-1',
      submittedByUid: 'pending-1',
      status: 'pending',
      targetPersonId: 'person-1',
      description: 'Synthetic submission'
    });
  });
}

function pendingProfile(email = 'pending@example.invalid') {
  return {
    displayName: 'Synthetic Pending User',
    email,
    role: 'member',
    status: 'pending',
    createdAt: new Date().toISOString()
  };
}

test('self-signup creates only a member pending profile bound to auth email', async () => {
  const user = dbFor('pending-1', 'pending@example.invalid');
  await assertSucceeds(
    setDoc(doc(user, 'app_users', 'pending-1'), pendingProfile())
  );
  await assertFails(
    setDoc(doc(user, 'app_users', 'pending-1'), {
      ...pendingProfile(),
      status: 'active'
    })
  );
});

test('self-signup rejects email spoofing and role escalation', async () => {
  const user = dbFor('pending-2', 'pending@example.invalid');
  await assertFails(
    setDoc(doc(user, 'app_users', 'pending-2'), pendingProfile('other@example.invalid'))
  );
  await assertFails(
    setDoc(doc(user, 'app_users', 'pending-2'), {
      ...pendingProfile(),
      role: 'admin'
    })
  );
});

test('pending, rejected and invalid-role users cannot read or write protected collections', async () => {
  await seedProtectedData();
  await seedAppUser('pending-1', 'member', 'pending');
  await seedAppUser('rejected-1', 'member', 'rejected');
  for (const uid of ['pending-1', 'rejected-1']) {
    const user = dbFor(uid);
    await assertFails(getDoc(doc(user, 'persons', 'person-1')));
    await assertFails(getDocs(collection(user, 'persons')));
    await assertFails(
      setDoc(doc(user, 'persons', `blocked-${uid}`), {
        personId: `blocked-${uid}`,
        ownerUid: uid
      })
    );
    await assertFails(getDoc(doc(user, 'submission_queue', 'submission-1')));
  }
  await seedAppUser('invalid-1', 'owner', 'active');
  const invalid = dbFor('invalid-1');
  await assertFails(getDoc(doc(invalid, 'persons', 'person-1')));
});

test('pending user cannot approve itself or delete its profile', async () => {
  await seedAppUser('pending-1', 'member', 'pending');
  const user = dbFor('pending-1');
  await assertFails(
    updateDoc(doc(user, 'app_users', 'pending-1'), { status: 'active' })
  );
  await assertFails(deleteDoc(doc(user, 'app_users', 'pending-1')));
});

test('admin approval activates access without changing canonical data rules', async () => {
  await seedProtectedData();
  await seedAppUser('pending-1', 'member', 'pending');
  const admin = dbFor('admin-1');
  await assertSucceeds(
    updateDoc(doc(admin, 'app_users', 'pending-1'), { status: 'active' })
  );
  const user = dbFor('pending-1');
  await assertSucceeds(getDoc(doc(user, 'persons', 'person-1')));
});

test('admin cannot accidentally lock itself out', async () => {
  const admin = dbFor('admin-1');
  await assertFails(
    updateDoc(doc(admin, 'app_users', 'admin-1'), { role: 'member' })
  );
  await assertFails(
    updateDoc(doc(admin, 'app_users', 'admin-1'), { status: 'suspended' })
  );
  await assertFails(deleteDoc(doc(admin, 'app_users', 'admin-1')));
  await assertSucceeds(
    updateDoc(doc(admin, 'app_users', 'admin-1'), { displayName: 'Synthetic Admin' })
  );
});

test('active non-owner cannot write canonical records or take ownership', async () => {
  await seedProtectedData();
  await seedAppUser('member-2', 'member', 'active');
  const member = dbFor('member-2');
  await assertFails(
    setDoc(doc(member, 'persons', 'person-1'), {
      personId: 'person-1',
      name: 'Synthetic Person',
      living: false,
      ownerUid: 'member-2'
    })
  );
  await assertFails(
    setDoc(doc(member, 'persons', 'member-person'), {
      personId: 'member-person',
      name: 'Synthetic Member Person',
      living: false,
      ownerUid: 'member-2'
    })
  );
  await assertFails(updateDoc(doc(member, 'persons', 'person-1'), { ownerUid: 'member-2' }));
  await assertFails(deleteDoc(doc(member, 'persons', 'person-1')));
});

test('admin can write canonical records while member write remains forbidden', async () => {
  const admin = dbFor('admin-1');
  await assertSucceeds(
    setDoc(doc(admin, 'persons', 'admin-person'), {
      personId: 'admin-person',
      name: 'Synthetic Admin Person',
      living: false,
      ownerUid: 'owner-1'
    })
  );
  await seedAppUser('member-2', 'member', 'active');
  const member = dbFor('member-2');
  await assertFails(
    setDoc(doc(member, 'persons', 'member-person'), {
      personId: 'member-person',
      name: 'Synthetic Member Person',
      living: false,
      ownerUid: 'member-2'
    })
  );
});
