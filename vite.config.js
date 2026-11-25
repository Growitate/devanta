import 'dotenv/config';
import { defineConfig } from 'vite';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { createEnquiryMiddleware, createHealthMiddleware } from './server/enquiry.js';
import { applyLlmsEmail, applyRuntimeSeo, getValidGscHtmlFile } from './server/seo.js';

function registerAppMiddlewares(server) {
  server.middlewares.use('/api/health', createHealthMiddleware());
  server.middlewares.use('/api/enquiry', createEnquiryMiddleware());
  server.middlewares.use((req, res, next) => {
    const pathname = (req.url || '/').split('?')[0];
    const gscFile = getValidGscHtmlFile(process.env);
    if (gscFile && pathname === `/${gscFile}`) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(`google-site-verification: ${gscFile}`);
      return;
    }
    if (pathname === '/llms.txt') {
      const llmsPath = resolve(import.meta.dirname, 'public/llms.txt');
      if (fs.existsSync(llmsPath)) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(applyLlmsEmail(fs.readFileSync(llmsPath, 'utf8'), process.env));
        return;
      }
    }
    if (pathname === '/site.webmanifest') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    }
    if (pathname.startsWith('/images/') || pathname.match(/\.(webp|png|jpg|jpeg|svg|ico)$/)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
    next();
  });
}

function devantaPlugins() {
  let outDirPath = resolve(import.meta.dirname, 'dist');
  return {
    name: 'devanta-server-and-seo',
    configResolved(config) {
      outDirPath = resolve(config.root, config.build.outDir);
    },
    configureServer: registerAppMiddlewares,
    configurePreviewServer: registerAppMiddlewares,
    transformIndexHtml(html) {
      return applyRuntimeSeo(html, process.env);
    },
    writeBundle() {
      const llmsDest = resolve(outDirPath, 'llms.txt');
      if (fs.existsSync(llmsDest)) {
        const raw = fs.readFileSync(llmsDest, 'utf8');
        const updated = applyLlmsEmail(raw, process.env);
        if (updated !== raw) {
          fs.writeFileSync(llmsDest, updated, 'utf8');
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [devantaPlugins()],
  server: {
    host: '0.0.0.0',
    port: 411,
    strictPort: true,
    allowedHosts: ['devanta.cyberpunk.co.in', '.cyberpunk.co.in', 'localhost', '127.0.0.1'],
  },
  preview: {
    host: '0.0.0.0',
    port: 411,
    strictPort: true,
    allowedHosts: ['devanta.cyberpunk.co.in', '.cyberpunk.co.in', 'localhost', '127.0.0.1'],
  },
  build: {
    rollupOptions: {
      input: {
        home: resolve(import.meta.dirname, 'index.html'),
        about: resolve(import.meta.dirname, 'about/index.html'),
        categories: resolve(import.meta.dirname, 'categories/index.html'),
        contact: resolve(import.meta.dirname, 'contact/index.html'),
      },
    },
  },
});
