import { auth, db } from '../firebase-admin';

export async function sincronizarUsuario(uid: string, nome: string): Promise<{ criado: boolean }> {
  const ref = db.collection('usuarios').doc(uid);
  const userRecord = await auth.getUser(uid);

  try {
    await ref.create({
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
  } catch (error: any) {
    // Check if it's ALREADY_EXISTS error (gRPC code 6 or string 'ALREADY_EXISTS')
    if (error.code === 6 || error.code === 'ALREADY_EXISTS' || error.message?.includes('ALREADY_EXISTS') || error.message?.includes('already exists')) {
      return { criado: false };
    }
    throw error;
  }
}
