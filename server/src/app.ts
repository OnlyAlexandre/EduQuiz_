import cors from 'cors';
import express from 'express';
import { errorHandler } from './middleware/error-handler';

export function createApp(): express.Express {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use(errorHandler);
  return app;
}
