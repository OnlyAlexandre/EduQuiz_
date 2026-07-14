import { z } from 'zod';

export const syncSchema = z.object({
  nome: z.string().trim().min(1, 'obrigatório'),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email(),
});

export const passwordResetVerifySchema = z.object({
  email: z.string().trim().email(),
  code: z.string().regex(/^\d{6}$/, 'código de 6 dígitos'),
});

export const passwordResetConfirmSchema = z.object({
  email: z.string().trim().email(),
  resetToken: z.string().min(32),
  newPassword: z.string().min(6, 'mínimo de 6 caracteres'),
});
