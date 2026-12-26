jest.mock('firebase/firestore', () => ({
  doc: jest.fn((database, collectionName, id) => ({ collectionName, id })),
  getDoc: jest.fn(),
  setDoc: jest.fn(() => Promise.resolve()),
  deleteDoc: jest.fn()
}));

jest.mock('firebase/storage', () => ({
  ref: jest.fn(),
  uploadBytes: jest.fn(),
  getDownloadURL: jest.fn()
}));

jest.mock('../src/lib/firebase', () => ({
  auth: {
    currentUser: {
      uid: 'admin-1',
      getIdToken: jest.fn(() => Promise.resolve('synthetic-token'))
    }
  },
  db: {},
  storage: {}
}));

const firestore = require('firebase/firestore');
const { auth } = require('../src/lib/firebase');
const {
  importKnowledgeBase,
  saveAdminPerson
} = require('../src/lib/knowledgeBaseStore');

function containsUndefined(value) {
  if (value === undefined) return true;
  if (Array.isArray(value)) return value.some(containsUndefined);
  if (value !== null && typeof value === 'object') return Object.values(value).some(containsUndefined);
  return false;
}

beforeEach(() => {
  jest.clearAllMocks();
  auth.currentUser.uid = 'admin-1';
  firestore.getDoc.mockImplementation((reference) => {
    if (reference.collectionName === 'app_users') {
      return Promise.resolve({
        exists: () => true,
        data: () => ({ status: 'active', role: 'admin' })
      });
    }
    return Promise.resolve({ exists: () => false, data: () => ({}) });
  });
  global.fetch = jest.fn(() => Promise.resolve({
    ok: true,
    text: () => Promise.resolve(''),
    json: () => Promise.resolve({})
  }));
});

test('requires an active administrator before writing', async () => {
  firestore.getDoc.mockImplementation((reference) => {
    if (reference.collectionName === 'app_users') {
      return Promise.resolve({
        exists: () => true,
        data: () => ({ status: 'active', role: 'member' })
      });
    }
    return Promise.resolve({ exists: () => false, data: () => ({}) });
  });

  await expect(saveAdminPerson({ displayName: 'Test Person' }, 'admin-1')).rejects.toThrow('Active administrator required');
  expect(firestore.setDoc).not.toHaveBeenCalled();
});

test('removes undefined fields and uses merge writes for admin person saves', async () => {
  await saveAdminPerson({
    personId: 'person-test',
    displayName: 'Test Person',
    birth: undefined,
    nested: { value: undefined, keep: 'yes' }
  }, 'admin-1');

  expect(firestore.setDoc).toHaveBeenCalledTimes(1);
  const [reference, record, options] = firestore.setDoc.mock.calls[0];
  expect(reference).toMatchObject({ collectionName: 'persons', id: 'person-test' });
  expect(options).toEqual({ merge: true });
  expect(containsUndefined(record)).toBe(false);
  expect(record.nested).toEqual({ keep: 'yes' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('import generates stable unique IDs and never deletes records', async () => {
  await importKnowledgeBase({
    persons: [{ displayName: 'Test A' }, { displayName: 'Test B' }],
    relationships: [],
    evidence: [],
    burialPlots: [],
    warnings: [],
    excludedFiles: []
  }, 'admin-1');

  const writes = firestore.setDoc.mock.calls.filter(([reference]) => reference.collectionName === 'persons');
  expect(writes).toHaveLength(2);
  expect(new Set(writes.map(([, record]) => record.personId)).size).toBe(2);
  expect(writes.every(([, , options]) => options.merge === true)).toBe(true);
  expect(firestore.deleteDoc).not.toHaveBeenCalled();
});

test('preserves existing ownership and reports projection authorization errors', async () => {
  firestore.getDoc.mockImplementation((reference) => {
    if (reference.collectionName === 'app_users') {
      return Promise.resolve({
        exists: () => true,
        data: () => ({ status: 'active', role: 'admin' })
      });
    }
    return Promise.resolve({
      exists: () => true,
      data: () => ({ ownerUid: 'other-owner' })
    });
  });
  global.fetch = jest.fn(() => Promise.resolve({
    ok: false,
    text: () => Promise.resolve('Forbidden')
  }));

  const result = await importKnowledgeBase({
    persons: [{ personId: 'person-test', displayName: 'Test Person' }],
    relationships: [],
    evidence: [],
    burialPlots: [],
    warnings: [],
    excludedFiles: []
  }, 'admin-1');

  expect(firestore.setDoc.mock.calls[0][1].ownerUid).toBe('other-owner');
  expect(result.projectionErrors).toContain('Forbidden');
});

test('keeps unknown living status without setting a living flag', async () => {
  await saveAdminPerson({
    personId: 'person-unknown',
    displayName: 'Test Unknown',
    livingStatus: 'unknown'
  }, 'admin-1');
  const record = firestore.setDoc.mock.calls[0][1];
  expect(record.livingStatus).toBe('unknown');
  expect(record.isLiving).toBeUndefined();
  expect(record.living).toBeUndefined();
});
