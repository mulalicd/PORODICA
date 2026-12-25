export type AppUserRole = 'admin' | 'member';
export type AppUserStatus = 'pending' | 'active' | 'rejected' | 'suspended' | 'revoked';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface AppUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: AppUserRole;
  status: AppUserStatus;
  createdAt?: string;
  grantedByUid?: string;
  grantedAt?: string;
}

export interface SubmissionRecord {
  submissionId: string;
  submittedByUid: string;
  targetPersonId: string;
  proposedPersonName?: string;
  description: string;
  fileName: string;
  fileRef?: string;
  category: 'photo' | 'document' | 'correction' | 'other';
  status: SubmissionStatus;
  createdAt: string;
  submittedAt?: string;
  reviewedByUid?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export function validateSubmissionInput(input: {
  targetPersonId?: string;
  proposedPersonName?: string;
  description?: string;
  fileName?: string;
}): string | null {
  if (!input.targetPersonId || input.targetPersonId.trim().length === 0) {
    return 'Morate odabrati na koga se odnosi prijedlog (osobu, cijelu porodicu ili novog člana).';
  }
  if (input.targetPersonId === 'NEW_PERSON' && (!input.proposedPersonName || input.proposedPersonName.trim().length < 2)) {
    return 'Unesite ime i prezime (ili opis) predloženog novog člana porodice.';
  }
  if (!input.description || input.description.trim().length < 5) {
    return 'Opis mora sadržavati najmanje 5 znakova (na koga se odnosi slika/dokument).';
  }
  if (!input.fileName || input.fileName.trim().length === 0) {
    return 'Unesite naziv fajla ili dokumenta.';
  }
  return null;
}
