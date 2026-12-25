import { z } from 'zod';

const evidenceBase = {
  evidenceId: z.string().min(1),
  subjectPersonId: z.string().min(1).optional(),
  subjectRelationshipId: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  reference: z.string().min(1).optional(),
  ownerUid: z.string().min(1).optional()
};

export const primarySourceSchema = z
  .object({
    ...evidenceBase,
    kind: z.literal('primary_source'),
    reference: z.string().min(1)
  })
  .strict();

export const recordSchema = z
  .object({
    ...evidenceBase,
    kind: z.literal('record'),
    recordReference: z.string().min(1),
    recordedAt: z.string().datetime().optional()
  })
  .strict();

export const unconfirmedClaimSchema = z
  .object({
    ...evidenceBase,
    kind: z.literal('unconfirmed_claim'),
    claim: z.string().min(1),
    confidence: z.number().min(0).max(1).optional()
  })
  .strict();

export const evidenceSchema = z.discriminatedUnion('kind', [
  primarySourceSchema,
  recordSchema,
  unconfirmedClaimSchema
]);
