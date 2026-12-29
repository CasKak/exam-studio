import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDatabase, type DatabaseContext } from './db/connection';
import { HttpValidationError } from './engines/validator';
import { createCoursesRouter } from './routes/courses';
import { createMindMapsRouter } from './routes/mindmaps';
import { createQuestionsRouter } from './routes/questions';
import { createImportRouter } from './routes/import';
import { createSessionsRouter } from './routes/sessions';
import { createWrongBookRouter } from './routes/wrongBook';
import { createSettingsRouter } from './routes/settings';
import {
  setDefaultUpdateFetchImpl,
  setUpdaterRuntimeMeta,
  type UpdaterRuntimeMeta,
} from './services/updater';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface CreateAppOptions {
  dataDir?: string;
  seedDir?: string;
  clientDistDir?: string;
  skipAutoSeed?: boolean;
  allowCwdFallback?: boolean;
  onBeforeInstallUpdate?: (installerPath: string) => void;
  onApplyHotUpdate?: (bundleDir: string, version: string) => void;
  onBeforeUninstall?: () => void;
  updateFetchImpl?: typeof fetch;
  runtimeMeta?: UpdaterRuntimeMeta;
}

export interface AppBundle {
  app: Express;
  ctx: DatabaseContext;
}

function isLoopbackOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (host === '127.0.0.1' || host === 'localhost' || host === '[::1]')
    );
  } catch {
    return false;
  }
}

function resolveClientDistDir(custom?: string, allowCwdFallback = false): string | null {
  const explicit = custom || process.env.EXAM_STUDIO_CLIENT_DIST_DIR;
  if (explicit) {
    const resolved = path.resolve(explicit);
    return fs.existsSync(path.join(resolved, 'index.html')) ? resolved : null;
  }

  // Always prefer build/package-relative directories before process.cwd()
  // so running from an external working directory never hijacks index.html.
  const candidates = [
    path.resolve(__dirname, '../client'),
    path.resolve(__dirname, '../../dist/client'),
  ];
  if (allowCwdFallback) {
    candidates.push(path.resolve(process.cwd(), 'dist/client'));
  }

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

export function createApp(options?: CreateAppOptions): AppBundle {
  if (options?.updateFetchImpl) {
    setDefaultUpdateFetchImpl(options.updateFetchImpl);
  }
  if (options?.runtimeMeta) {
    setUpdaterRuntimeMeta(options.runtimeMeta);
  }
  const ctx = initDatabase({
    dataDir: options?.dataDir,
    seedDir: options?.seedDir,
    skipAutoSeed: options?.skipAutoSeed,
  });

  const app = express();

  // Localhost-only CORS boundary: allow same-origin / non-browser requests and loopback origins only
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || isLoopbackOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
    }),
  );

  // Reject cross-site state-changing API requests from non-loopback origins
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && !isLoopbackOrigin(origin)) {
      res.status(403).json({ error: '拒绝来自非本机来源的跨站访问。' });
      return;
    }
    const secFetchSite = req.headers['sec-fetch-site'];
    if (
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      req.method !== 'OPTIONS' &&
      secFetchSite === 'cross-site'
    ) {
      res.status(403).json({ error: '拒绝跨站写入请求。' });
      return;
    }
    next();
  });

  app.use(express.json({ limit: '25mb' }));

  const clientDistDir = resolveClientDistDir(options?.clientDistDir, options?.allowCwdFallback);

  app.get('/api/health', (_req, res) => {
    const courseRow = ctx.db.prepare('SELECT COUNT(*) as c FROM courses').get() as { c: number };
    const missingSeedOnEmptyDb = ctx.seedStatus === 'missing_seed' && Number(courseRow.c) === 0;
    const clientReady = Boolean(clientDistDir && fs.existsSync(path.join(clientDistDir, 'index.html')));
    const status = missingSeedOnEmptyDb ? 'degraded' : 'ready';
    res.status(missingSeedOnEmptyDb ? 503 : 200).json({
      ok: !missingSeedOnEmptyDb,
      status,
      dataDir: ctx.dataDir,
      seedDir: ctx.seedDir,
      seedStatus: ctx.seedStatus,
      clientReady,
      courseCount: Number(courseRow.c),
      warnings: [
        ...(missingSeedOnEmptyDb ? ['首次空库启动未找到预置题库文件 software_engineering.json。'] : []),
        ...(!clientReady ? ['未检测到前端静态产物 dist/client/index.html。'] : []),
      ],
    });
  });

  app.use('/api/courses/:courseId/mindmaps', createMindMapsRouter(ctx));
  app.use('/api/courses', createCoursesRouter(ctx));
  app.use('/api/questions', createQuestionsRouter(ctx));
  app.use('/api/import', createImportRouter(ctx));
  app.use('/api/sessions', createSessionsRouter(ctx));
  app.use('/api/wrong-book', createWrongBookRouter(ctx));
  app.use(
    '/api/settings',
    createSettingsRouter(ctx, {
      onBeforeInstallUpdate: options?.onBeforeInstallUpdate,
      onApplyHotUpdate: options?.onApplyHotUpdate,
      onBeforeUninstall: options?.onBeforeUninstall,
    }),
  );

  // Serve diagram images & future uploaded assets from isolated dataDir
  app.use('/assets', express.static(ctx.assetsDir, { maxAge: '7d' }));

  // Production static SPA hosting
  if (clientDistDir) {
    app.use(express.static(clientDistDir));
    app.use((req, res, next) => {
      if (
        req.method === 'GET' &&
        !req.path.startsWith('/api/') &&
        !req.path.startsWith('/assets/')
      ) {
        res.sendFile(path.join(clientDistDir, 'index.html'));
        return;
      }
      next();
    });
  }

  // Unified JSON error handler (400/413/422/409/500)
  app.use((err: Error & { status?: number; type?: string; code?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpValidationError) {
      res.status(err.status).json({ error: err.message, details: err.details });
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: '上传文件体积超过 15 MiB 限制，请拆分后再导入。' });
        return;
      }
      res.status(400).json({ error: `文件上传失败：${err.message}` });
      return;
    }
    if (err.type === 'entity.too.large' || err.status === 413) {
      res.status(413).json({ error: '请求体过大（超过 25 MiB 限制）。' });
      return;
    }
    if (err instanceof SyntaxError && err.status === 400) {
      res.status(400).json({ error: '请求体不是合法的 JSON 格式。' });
      return;
    }
    if (err.status && err.status >= 400 && err.status < 500) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error('[ExamStudio Error]', err);
    res.status(500).json({ error: err.message || '服务器内部错误。' });
  });

  return { app, ctx };
}
