import { NextFunction, Request, Response } from 'express';
import { auth } from '../firebase-admin';
import { ApiError } from './error-handler';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      uid: string;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new ApiError(401, 'unauthenticated', 'Token de autenticação ausente'));
    return;
  }
  try {
    const decoded = await auth.verifyIdToken(header.slice('Bearer '.length));
    req.uid = decoded.uid;
    next();
  } catch {
    next(new ApiError(401, 'unauthenticated', 'Token de autenticação inválido'));
  }
}
