import { ZodSchema } from 'zod';
import { ApiError } from '../middleware/error-handler';

export function validate<T>(schema: ZodSchema<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const detalhes = result.error.issues
      .map((i) => `${i.path.join('.') || 'body'}: ${i.message}`)
      .join('; ');
    throw new ApiError(400, 'validation', detalhes);
  }
  return result.data;
}
