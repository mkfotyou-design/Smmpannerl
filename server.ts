import express from 'express';
import dotenv from 'dotenv';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { publicRouter } from './src/routes/publicRoutes.ts';
import { userRouter } from './src/routes/userRoutes.ts';
import { adminRouter } from './src/routes/adminRoutes.ts';
import { smmApiV2Router } from './src/routes/smmApiV2Routes.ts';
import { startCronScheduler } from './src/services/cronService.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env['PORT'] ?? 3000);

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(
  express.json({
    limit: '3mb',
    verify: (req, _res, buf) => {
      (req as unknown as { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Security headers (never set X-Frame-Options because AI Studio runs in iframe)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

// API Routes
app.use('/api/public', publicRouter);
app.use('/api/user', userRouter);
app.use('/api/admin', adminRouter);
app.use('/api/v2', smmApiV2Router);

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`family Smm server listening on http://0.0.0.0:${PORT}`);
    startCronScheduler();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
