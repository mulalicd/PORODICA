import { z } from 'zod';

export const visibilitySchema = z.enum(['private', 'authorized_disclosure', 'public']);

export const personSchema = z
  .object({
    personId: z.string().min(1),
    recordKind: z.enum(['real', 'placeholder']).default('real'),
    placeholderStatus: z.enum(['unresolved', 'resolved']).optional(),
    isLiving: z.boolean().optional(),
    visibility: visibilitySchema.default('private'),
    ownerUid: z.string().min(1).optional(),
    displayName: z.string().optional()
  })
  .superRefine((person, context) => {
    if (person.recordKind === 'placeholder' && person.placeholderStatus !== 'unresolved') {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['placeholderStatus'],
        message: 'Placeholder records must have placeholderStatus=unresolved'
      });
    }
  });
