import { defineConfig } from 'vite';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

function localApiPlugin() {
  return {
    name: 'local-vercel-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const urlPath = (req.url || '').split('?')[0];
        const routes = {
          '/api/auth': './api/auth.js',
          '/api/session': './api/session.js',
          '/api/logout': './api/logout.js',
          '/api/chat': './api/chat.js',
          '/api/doc': './api/doc.js',
          '/api/weather': './api/weather.js'
        };
        const target = routes[urlPath];
        if (!target) return next();

        try {
          const mod = await server.ssrLoadModule(target);
          await mod.default(req, res);
        } catch (err) {
          console.error(`[local-api] Error in ${urlPath}:`, err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ error: 'Error interno en el servidor local.' }));
          } else {
            res.end();
          }
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [localApiPlugin()],
  build: {
    target: 'es2022',
    outDir: 'dist'
  },
  server: {
    port: 5173
  }
});
