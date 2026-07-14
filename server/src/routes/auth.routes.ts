import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { syncSchema } from '../schemas/auth.schemas';
import { validate } from '../schemas/validate';
import * as authService from '../services/auth.service';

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
