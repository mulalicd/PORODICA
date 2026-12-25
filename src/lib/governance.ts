export type AppUserRole = 'admin' | 'member';
export type AppUserStatus = 'active' | 'revoked';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface AppUserRecord {
  uid: string;
  email: string;
  displayName: string;
  role: AppUserRole;
  status: AppUserStatus;
  grantedByUid?: string;
  grantedAt?: string;
}

export interface SubmissionRecord {
  submissionId: string;
  submittedByUid: string;
  targetPersonId: string;
  description: string;
  fileName: string;
  fileRef?: string;
  category: 'photo' | 'document' | 'correction' | 'other';
  status: SubmissionStatus;
  createdAt: string;
  reviewedByUid?: string;
  reviewedAt?: string;
  reviewNote?: string;
}

export function validateSubmissionInput(input: {
  targetPersonId?: string;
  description?: string;
  fileName?: string;
}): string | null {
  if (!input.targetPersonId || input.targetPersonId.trim().length === 0) {
    return 'Morate navesti na koju se osobu odnosi prijedlog (targetPersonId).';
  }
  if (!input.description || input.description.trim().length < 5) {
    return 'Opis mora sadržavati najmanje 5 znakova (na koga se odnosi slika/dokument).';
  }
  if (!input.fileName || input.fileName.trim().length === 0) {
    return 'Unesite naziv fajla ili dokumenta.';
  }
  return null;
}
