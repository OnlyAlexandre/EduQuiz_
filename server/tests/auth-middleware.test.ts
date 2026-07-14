import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { requireAuth } from '../src/middleware/auth';
import { errorHandler } from '../src/middleware/error-handler';
import { criarUsuarioComToken, limparAuth, limparFirestore } from './helpers';

function protectedApp(): express.Express {
  const app = express();
  app.get('/quem-sou', requireAuth, (req, res) => res.json({ uid: req.uid }));
  app.use(errorHandler);
  return app;
}

describe('requireAuth', () => {
  beforeEach(async () => {
    await limparAuth();
    await limparFirestore();
  });

  it('401 sem header Authorization', async () => {
    const res = await request(protectedApp()).get('/quem-sou');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('unauthenticated');
  });

  it('401 com token inválido', async () => {
    const res = await request(protectedApp())
      .get('/quem-sou')
      .set('Authorization', 'Bearer token-falso');
    expect(res.status).toBe(401);
  });

  it('popula req.uid com token válido', async () => {
    const { uid, idToken } = await criarUsuarioComToken('a@a.com', 'senha123');
    const res = await request(protectedApp())
      .get('/quem-sou')
      .set('Authorization', `Bearer ${idToken}`);
    expect(res.status).toBe(200);
    expect(res.body.uid).toBe(uid);
  });
});
