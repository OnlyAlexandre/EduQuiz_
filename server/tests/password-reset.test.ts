import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { auth, db } from '../src/firebase-admin';
import { criarDocUsuario, criarUsuarioComToken, limparAuth, limparFirestore } from './helpers';

async function setupUsuario(): Promise<string> {
  const { uid } = await criarUsuarioComToken('ana@a.com', 'senhaAntiga1');
  await criarDocUsuario(uid, { email: 'ana@a.com', name: 'Ana' });
  return uid;
}

describe('password reset', () => {
  beforeEach(async () => {
    await limparAuth();
    await limparFirestore();
  });

  it('request: 404 para e-mail desconhecido', async () => {
    const res = await request(createApp())
      .post('/api/auth/password-reset/request')
      .send({ email: 'ninguem@a.com' });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('email-nao-encontrado');
  });

  it('request: grava código de 6 dígitos não usado', async () => {
    await setupUsuario();
    const res = await request(createApp())
      .post('/api/auth/password-reset/request')
      .send({ email: 'ana@a.com' });
    expect(res.status).toBe(200);
    const doc = await db.collection('password_reset').doc('ana@a.com').get();
    expect(doc.exists).toBe(true);
    expect(doc.data()!.code).toMatch(/^\d{6}$/);
    expect(doc.data()!.used).toBe(false);
  });

  it('verify: código errado → 400; correto → resetToken; reuso → 400', async () => {
    await setupUsuario();
    const app = createApp();
    await request(app).post('/api/auth/password-reset/request').send({ email: 'ana@a.com' });
    const code = (await db.collection('password_reset').doc('ana@a.com').get()).data()!.code as string;

    const errado = await request(app)
      .post('/api/auth/password-reset/verify')
      .send({ email: 'ana@a.com', code: code === '000000' ? '111111' : '000000' });
    expect(errado.status).toBe(400);

    const ok = await request(app)
      .post('/api/auth/password-reset/verify')
      .send({ email: 'ana@a.com', code });
    expect(ok.status).toBe(200);
    expect(typeof ok.body.resetToken).toBe('string');
    expect(ok.body.resetToken.length).toBeGreaterThanOrEqual(32);

    const reuso = await request(app)
      .post('/api/auth/password-reset/verify')
      .send({ email: 'ana@a.com', code });
    expect(reuso.status).toBe(400);
  });

  it('verify: código expirado (>15min) → 400', async () => {
    await setupUsuario();
    const app = createApp();
    await request(app).post('/api/auth/password-reset/request').send({ email: 'ana@a.com' });
    const ref = db.collection('password_reset').doc('ana@a.com');
    const code = (await ref.get()).data()!.code as string;
    await ref.update({ createdAt: new Date(Date.now() - 16 * 60 * 1000) });

    const res = await request(app)
      .post('/api/auth/password-reset/verify')
      .send({ email: 'ana@a.com', code });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('codigo-invalido');
  });

  it('confirm: troca a senha de verdade e invalida o token', async () => {
    const uid = await setupUsuario();
    const app = createApp();
    await request(app).post('/api/auth/password-reset/request').send({ email: 'ana@a.com' });
    const code = (await db.collection('password_reset').doc('ana@a.com').get()).data()!.code as string;
    const { body } = await request(app)
      .post('/api/auth/password-reset/verify')
      .send({ email: 'ana@a.com', code });

    const res = await request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ email: 'ana@a.com', resetToken: body.resetToken, newPassword: 'novaSenha123' });
    expect(res.status).toBe(200);

    // login com a senha nova funciona no emulador
    const login = await fetch(
      `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099'}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'ana@a.com', password: 'novaSenha123', returnSecureToken: true }),
      },
    );
    expect(login.status).toBe(200);

    // token não pode ser reutilizado
    const denovo = await request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ email: 'ana@a.com', resetToken: body.resetToken, newPassword: 'outraSenha123' });
    expect(denovo.status).toBe(400);
    expect(denovo.body.code).toBe('token-invalido');
  });
});
