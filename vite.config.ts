import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Dev only: serves the Vercel functions in /api (e.g. POST /api/approve) from `npm run dev`,
 * with a minimal req.body / res.status().json() shim. Production uses Vercel's own runtime.
 */
function vercelApiDev(): Plugin {
  return {
    name: 'vercel-api-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const match = url.pathname.match(/^\/api\/([a-z0-9-]+)$/i);
        if (!match) return next();
        const file = path.resolve(__dirname, 'api', `${match[1]}.ts`);
        if (!fs.existsSync(file)) return next();

        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(body));
        };
        try {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          const raw = Buffer.concat(chunks).toString('utf8');
          let body: unknown = raw;
          if ((req.headers['content-type'] ?? '').includes('application/json')) {
            try { body = raw ? JSON.parse(raw) : {}; } catch { return send(400, { error: 'Invalid JSON' }); }
          }
          const vreq = Object.assign(req, { body, query: Object.fromEntries(url.searchParams) });
          const vres = Object.assign(res, {
            status(code: number) { res.statusCode = code; return vres; },
            json(data: unknown) { send(res.statusCode || 200, data); return vres; },
            send(data: unknown) { res.end(typeof data === 'string' ? data : JSON.stringify(data)); return vres; },
          });
          const mod = await server.ssrLoadModule(file);
          await mod.default(vreq, vres);
        } catch (e) {
          server.config.logger.error(`[api/${match[1]}] ${(e as Error).stack ?? e}`);
          if (!res.headersSent) send(500, { error: `Dev API error: ${(e as Error).message}` });
        }
      });
    },
  };
}

function appShellServiceWorker(): Plugin {
  const templatePath = path.resolve(__dirname, 'src/sw.template.js');
  return {
    name: 'app-shell-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const generatedAssets = Object.keys(bundle)
        .filter((file) => /\.(?:js|mjs|css)$/.test(file))
        .map((file) => `/${file}`);
      const precache = [
        '/',
        '/index.html',
        '/brand/logo-light.png',
        '/brand/frontier79-white.png',
        '/brand/ourman-white.png',
        ...generatedAssets,
      ];
      const cacheVersion = createHash('sha256').update(precache.join('\n')).digest('hex').slice(0, 12);
      const template = fs.readFileSync(templatePath, 'utf8');
      const source = template
        .replace('__PRECACHE_ASSETS__', JSON.stringify([...new Set(precache)]))
        .replace('__CACHE_VERSION__', cacheVersion);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Make server-only vars from .env / .env.local visible to the /api functions in dev.
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ''))) process.env[k] ??= v;
  return {
    plugins: [react(), vercelApiDev(), appShellServiceWorker()],
    // ws is a Node dependency of the API code; keep it out of Vite's SSR transform.
    ssr: { external: ['ws', 'nodemailer', 'qrcode', '@supabase/supabase-js'] },
  };
});
