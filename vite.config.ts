import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;

/** Ignored local MXL — served in development only; never copied to public/ or dist/. */
const ETUDE_MXL_PATH = path.join(
  root,
  'mxl-files',
  'f-chopin-etude-in-e-major-op10-no3-tristesse.mxl'
);

/** Must match `DEV_ETUDE_MXL_URL` in `src/midgard/dev/localEtudePreview.ts`. */
const DEV_ETUDE_MXL_URL = '/__midgard_dev__/etude-op10-no3.mxl';

function midgardDevMxlPlugin(): Plugin {
  return {
    name: 'midgard-dev-mxl',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0];
        if (url !== DEV_ETUDE_MXL_URL) {
          next();
          return;
        }
        if (!fs.existsSync(ETUDE_MXL_PATH)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Local Étude MXL not found (expected under mxl-files/).');
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/vnd.recordare.musicxml');
        res.setHeader('Cache-Control', 'no-store');
        fs.createReadStream(ETUDE_MXL_PATH).pipe(res);
      });
    },
  };
}

/**
 * Dev-only MXL middleware for the Étude startup preview.
 * Verification HTML under /verification/ remains available in dev only.
 */
export default defineConfig({
  plugins: [midgardDevMxlPlugin()],
  server: {
    fs: {
      allow: [root],
    },
  },
});
