import { z } from 'zod';

export const cardinalityRuleSchema = z
  .object({
    min: z.number().int().nonnegative(),
    max: z.number().int().positive().nullable()
  })
  .refine((rule) => rule.max === null || rule.max >= rule.min, {
    path: ['max'],
    message: 'max must be greater than or equal to min'
  });

export const relationshipSchema = z
  .object({
    relationshipId: z.string().min(1),
    fromPersonId: z.string().min(1),
    toPersonId: z.string().min(1),
    direction: z.enum(['parent_to_child', 'child_to_parent']),
    role: z.string().min(1),
    relationshipType: z.string().min(1),
    cardinalityRuleId: z.string().min(1),
    cardinalityRule: cardinalityRuleSchema
  })
  .refine((relationship) => relationship.fromPersonId !== relationship.toPersonId, {
    path: ['toPersonId'],
    message: 'Relationship endpoints must be different'
  });
