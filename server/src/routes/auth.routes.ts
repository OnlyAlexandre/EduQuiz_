import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth';
import {
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  passwordResetVerifySchema,
  syncSchema,
} from '../schemas/auth.schemas';
import { validate } from '../schemas/validate';
import * as authService from '../services/auth.service';
import * as resetService from '../services/password-reset.service';

export const authRouter = Router();

authRouter.post('/sync', requireAuth, async (req, res, next) => {
  try {
    const { nome } = validate(syncSchema, req.body);
    const { criado } = await authService.sincronizarUsuario(req.uid, nome);
    res.status(criado ? 201 : 200).json({ uid: req.uid });
  } catch (e) {
    next(e);
  }
});

const resetRequestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
});

authRouter.post('/password-reset/request', resetRequestLimiter, async (req, res, next) => {
  try {
    const { email } = validate(passwordResetRequestSchema, req.body);
    await resetService.solicitarReset(email);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

authRouter.post('/password-reset/verify', async (req, res, next) => {
  try {
    const { email, code } = validate(passwordResetVerifySchema, req.body);
    const resetToken = await resetService.verificarCodigo(email, code);
    res.json({ resetToken });
  } catch (e) {
    next(e);
  }
});

authRouter.post('/password-reset/confirm', async (req, res, next) => {
  try {
    const { email, resetToken, newPassword } = validate(passwordResetConfirmSchema, req.body);
    await resetService.confirmarNovaSenha(email, resetToken, newPassword);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
