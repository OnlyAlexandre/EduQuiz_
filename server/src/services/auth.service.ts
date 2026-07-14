import { auth, db } from '../firebase-admin';

export async function sincronizarUsuario(uid: string, nome: string): Promise<{ criado: boolean }> {
  const ref = db.collection('usuarios').doc(uid);
  const doc = await ref.get();
  if (doc.exists) return { criado: false };

  const userRecord = await auth.getUser(uid);
  await ref.set({
    uid,
    name: nome,
    email: userRecord.email ?? null,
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
  });
  return { criado: true };
}
