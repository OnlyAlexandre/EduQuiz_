import { randomBytes, randomInt } from 'crypto';
import { auth, db } from '../firebase-admin';
import { ApiError } from '../middleware/error-handler';
import { enviarEmail } from './mailer';

const EXPIRACAO_CODIGO_MS = 15 * 60 * 1000;
const EXPIRACAO_TOKEN_MS = 10 * 60 * 1000;

/** Mesma regra do client antigo: 6 dígitos, nenhum dígito repetido mais de 2x. */
export function gerarCodigo(): string {
  for (;;) {
    const code = Array.from({ length: 6 }, () => randomInt(10).toString()).join('');
    const freq = new Map<string, number>();
    for (const d of code) freq.set(d, (freq.get(d) ?? 0) + 1);
    if (![...freq.values()].some((n) => n > 2)) return code;
  }
}

export async function solicitarReset(email: string): Promise<void> {
  const usuarios = await db.collection('usuarios').where('email', '==', email).limit(1).get();
  if (usuarios.empty) {
    throw new ApiError(404, 'email-nao-encontrado', 'E-mail não encontrado');
  }
  const code = gerarCodigo();
  await db.collection('password_reset').doc(email).set({
    email,
    code,
    createdAt: new Date(),
    used: false,
  });
  await enviarEmail(email, 'EduQuiz — código de recuperação', `Seu código de recuperação é: ${code}. Ele expira em 15 minutos.`);
}

export async function verificarCodigo(email: string, code: string): Promise<string> {
  const ref = db.collection('password_reset').doc(email);
  const doc = await ref.get();
  const data = doc.data();
  const createdAt: Date | undefined = data?.createdAt?.toDate?.() ?? data?.createdAt;
  const valido =
    doc.exists &&
    data!.used === false &&
    data!.code === code &&
    createdAt instanceof Date &&
    Date.now() - createdAt.getTime() <= EXPIRACAO_CODIGO_MS;

  if (!valido) {
    throw new ApiError(400, 'codigo-invalido', 'Código inválido ou expirado');
  }

  const resetToken = randomBytes(32).toString('hex');
  await ref.update({
    used: true,
    resetToken,
    resetTokenExpiraEm: new Date(Date.now() + EXPIRACAO_TOKEN_MS),
  });
  return resetToken;
}

export async function confirmarNovaSenha(email: string, resetToken: string, newPassword: string): Promise<void> {
  const ref = db.collection('password_reset').doc(email);
  const doc = await ref.get();
  const data = doc.data();
  const expiraEm: Date | undefined = data?.resetTokenExpiraEm?.toDate?.() ?? data?.resetTokenExpiraEm;
  const valido =
    doc.exists &&
    typeof data?.resetToken === 'string' &&
    data.resetToken === resetToken &&
    expiraEm instanceof Date &&
    Date.now() <= expiraEm.getTime();

  if (!valido) {
    throw new ApiError(400, 'token-invalido', 'Token de redefinição inválido ou expirado');
  }

  const user = await auth.getUserByEmail(email).catch(() => null);
  if (!user) {
    throw new ApiError(404, 'usuario-nao-encontrado', 'Usuário não encontrado');
  }
  await auth.updateUser(user.uid, { password: newPassword });
  await ref.delete();
}
