import { z } from 'zod';

export const IdSchema = z.string().min(1).max(128);
export const EmailSchema = z.string().email('Invalid email address');
export const PasswordSchema = z.string().min(8, 'Password must be at least 8 characters');

export const DateTimeStringSchema = z.string().datetime('Must be an ISO 8601 datetime string');

export const SkillLevelSchema = z.number().min(0).max(1, 'Skill level must be between 0 and 1');

export const ExperienceMonthsSchema = z.number().int().min(0).max(720, 'Experience months must be 0-720');

export const PaginationSchema = z.object({
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).default(0),
});

export type Pagination = z.infer<typeof PaginationSchema>;

export const ErrorResponseSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
