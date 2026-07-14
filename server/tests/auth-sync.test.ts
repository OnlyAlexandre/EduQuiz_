import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { db } from '../src/firebase-admin';
import { criarUsuarioComToken, limparAuth, limparFirestore } from './helpers';

describe('POST /api/auth/sync', () => {
  beforeEach(async () => {
    await limparAuth();
    await limparFirestore();
  });

  it('401 sem token', async () => {
    const res = await request(createApp()).post('/api/auth/sync').send({ nome: 'Ana' });
    expect(res.status).toBe(401);
  });

  it('400 sem nome', async () => {
    const { idToken } = await criarUsuarioComToken('a@a.com', 'senha123');
    const res = await request(createApp())
      .post('/api/auth/sync')
      .set('Authorization', `Bearer ${idToken}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it('cria o doc do usuário com defaults e retorna 201', async () => {
    const { uid, idToken } = await criarUsuarioComToken('ana@a.com', 'senha123');
    const res = await request(createApp())
      .post('/api/auth/sync')
      .set('Authorization', `Bearer ${idToken}`)
      .send({ nome: 'Ana' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ uid });

    const doc = await db.collection('usuarios').doc(uid).get();
    expect(doc.exists).toBe(true);
    const data = doc.data()!;
    expect(data.name).toBe('Ana');
    expect(data.email).toBe('ana@a.com');
    expect(data.xp).toBe(0);
    expect(data.streak).toBe(0);
    expect(data.plano).toBe('gratuito');
    expect(data.totalQuestoesRespondidas).toBe(0);
  });

  it('é idempotente: segunda chamada não sobrescreve e retorna 200', async () => {
    const { uid, idToken } = await criarUsuarioComToken('ana@a.com', 'senha123');
    const app = createApp();
    await request(app).post('/api/auth/sync').set('Authorization', `Bearer ${idToken}`).send({ nome: 'Ana' });
    await db.collection('usuarios').doc(uid).update({ xp: 500 });

    const res = await request(app)
      .post('/api/auth/sync')
      .set('Authorization', `Bearer ${idToken}`)
      .send({ nome: 'Outro Nome' });
    expect(res.status).toBe(200);
    const doc = await db.collection('usuarios').doc(uid).get();
    expect(doc.data()!.xp).toBe(500);
    expect(doc.data()!.name).toBe('Ana');
  });
});
