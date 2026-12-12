import { z } from 'zod';
import { EmailSchema, PasswordSchema } from './common';

export const RegisterSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
  name: z.string().min(1, 'Name required').max(100),
  location: z.string().max(100).optional(),
});

export type RegisterInput = z.infer<typeof RegisterSchema>;

export const LoginSchema = z.object({
  email: EmailSchema,
  password: z.string().min(1, 'Password required'),
});

export type LoginInput = z.infer<typeof LoginSchema>;

export const TokenSchema = z.object({
  token: z.string().min(1),
  type: z.enum(['access', 'refresh']).default('access'),
});

export type TokenResponse = z.infer<typeof TokenSchema>;

export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  email: EmailSchema,
  name: z.string().min(1),
  location: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;
