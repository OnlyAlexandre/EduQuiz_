import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiError, errorHandler } from '../src/middleware/error-handler';
import { validate } from '../src/schemas/validate';

function appWith(route: express.RequestHandler): express.Express {
  const app = express();
  app.use(express.json());
  app.get('/t', route);
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('converte ApiError em status/code/message', async () => {
    const res = await request(
      appWith((_req, _res, next) => next(new ApiError(409, 'email-em-uso', 'E-mail já cadastrado'))),
    ).get('/t');
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ code: 'email-em-uso', message: 'E-mail já cadastrado' });
  });

  it('converte erro inesperado em 500 genérico sem vazar detalhes', async () => {
    const res = await request(
      appWith((_req, _res, next) => next(new Error('segredo interno'))),
    ).get('/t');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ code: 'internal', message: 'Erro interno do servidor' });
  });
});

describe('validate', () => {
  it('retorna os dados quando válidos', () => {
    expect(validate(z.object({ a: z.string() }), { a: 'x' })).toEqual({ a: 'x' });
  });

  it('lança ApiError 400 listando os campos inválidos', () => {
    try {
      validate(z.object({ email: z.string().email() }), { email: 'nope' });
      throw new Error('não lançou');
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(400);
      expect((e as ApiError).code).toBe('validation');
      expect((e as ApiError).message).toContain('email');
    }
  });
});
