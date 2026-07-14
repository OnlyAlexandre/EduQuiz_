import { auth, db } from '../src/firebase-admin';

const AUTH_EMULATOR = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
const FIRESTORE_EMULATOR = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
const PROJECT = process.env.GCLOUD_PROJECT ?? 'eduquiz-test';

/** Cria usuário no emulador de Auth e devolve um ID token válido. */
export async function criarUsuarioComToken(
  email: string,
  password: string,
): Promise<{ uid: string; idToken: string }> {
  const user = await auth.createUser({ email, password });
  const res = await fetch(
    `http://${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  const body = (await res.json()) as { idToken: string };
  return { uid: user.uid, idToken: body.idToken };
}

/** Apaga todos os documentos do Firestore do emulador. */
export async function limparFirestore(): Promise<void> {
  await fetch(
    `http://${FIRESTORE_EMULATOR}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
}

/** Apaga todos os usuários do emulador de Auth. */
export async function limparAuth(): Promise<void> {
  await fetch(`http://${AUTH_EMULATOR}/emulator/v1/projects/${PROJECT}/accounts`, {
    method: 'DELETE',
  });
}

/** Atalho para criar o doc de perfil no Firestore como o /auth/sync faria. */
export async function criarDocUsuario(uid: string, dados: Record<string, unknown>): Promise<void> {
  await db.collection('usuarios').doc(uid).set({
    uid,
    name: 'Teste',
    email: null,
    photoURL: null,
    telefone: null,
    createdAt: new Date(),
    ultimaStreak: null,
    xp: 0,
    streak: 0,
    course: null,
    vestibular: null,
    plano: 'gratuito',
    totalSeguidores: 0,
    totalSeguindo: 0,
    totalQuestoesRespondidas: 0,
    totalAcertos: 0,
    totalSegundosEstudados: 0,
    ...dados,
  });
}
