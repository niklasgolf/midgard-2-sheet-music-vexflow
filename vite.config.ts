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
const sources = new Map([
  ['/__midgard_dev__/etude-op10-no3.mxl', ETUDE_MXL_PATH],
  ['/__midgard_dev__/valinor-etude.mxl', path.join(root, 'mxl-files', 'chopin-etude-op10-no3-midgard.mxl')],
  ['/__midgard_dev__/valinor-o-christmas-tree.mxl', path.join(root, 'mxl-files', 'o-christmas-tree-vince-guaraldi-purified.mxl')],
  ['/__midgard_dev__/valinor-etude-torrent.mxl', path.join(root, 'mxl-files', 'etude-no-4-in-c-minor-torrent-op-10-frederic-chopin-purified.mxl')],
]);

function midgardDevMxlPlugin(): Plugin {
  return {
    name: 'midgard-dev-mxl',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0];
        const source = sources.get(url ?? '');
        if (!source) {
          next();
          return;
        }
        if (!fs.existsSync(source)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('Local score MXL not found (expected under mxl-files/).');
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/vnd.recordare.musicxml');
        res.setHeader('Cache-Control', 'no-store');
        fs.createReadStream(source).pipe(res);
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
