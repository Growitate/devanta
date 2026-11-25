import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createEnquiryMiddleware, createHealthMiddleware } from './server/enquiry.js';
import { applyLlmsEmail, applyRuntimeSeo, getValidGscHtmlFile } from './server/seo.js';

const app = express();
const port = Number(process.env.PORT || 411);
const distDir = path.resolve(import.meta.dirname, 'dist');
const CANONICAL_DIR_ROUTES = new Set(['/about', '/categories', '/contact']);
const HTML_ROUTES = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/about/', 'about/index.html'],
  ['/about/index.html', 'about/index.html'],
  ['/categories/', 'categories/index.html'],
  ['/categories/index.html', 'categories/index.html'],
  ['/contact/', 'contact/index.html'],
  ['/contact/index.html', 'contact/index.html'],
]);

app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use('/api', (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.use('/api/health', createHealthMiddleware());
app.use('/api/enquiry', createEnquiryMiddleware());

app.get('/llms.txt', (_req, res) => {
  const llmsPath = path.join(distDir, 'llms.txt');
  if (!fs.existsSync(llmsPath)) {
    res.status(404).end();
    return;
  }
  res.type('text/plain; charset=utf-8').send(applyLlmsEmail(fs.readFileSync(llmsPath, 'utf8'), process.env));
});

app.get('/site.webmanifest', (_req, res, next) => {
  const manifestPath = path.join(distDir, 'site.webmanifest');
  if (!fs.existsSync(manifestPath)) {
    next();
    return;
  }
  res.type('application/manifest+json; charset=utf-8').sendFile(manifestPath);
});

app.get('/sitemap.xml', (_req, res, next) => {
  const sitemapPath = path.join(distDir, 'sitemap.xml');
  if (!fs.existsSync(sitemapPath)) {
    next();
    return;
  }
  res.type('application/xml; charset=utf-8').sendFile(sitemapPath);
});

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    next();
    return;
  }
  if (CANONICAL_DIR_ROUTES.has(req.path)) {
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    res.redirect(301, `${req.path}/${query}`);
    return;
  }
  const gscFile = getValidGscHtmlFile(process.env);
  if (gscFile && req.path === `/${gscFile}`) {
    res.type('text/html; charset=utf-8').send(`google-site-verification: ${gscFile}`);
    return;
  }
  const relHtml = HTML_ROUTES.get(req.path);
  if (relHtml) {
    const filePath = path.join(distDir, relHtml);
    if (fs.existsSync(filePath)) {
      const rendered = applyRuntimeSeo(fs.readFileSync(filePath, 'utf8'), process.env);
      res.type('text/html; charset=utf-8').send(rendered);
      return;
    }
  }
  next();
});

app.use(
  '/images',
  express.static(path.join(distDir, 'images'), {
    maxAge: '365d',
    immutable: true,
  }),
);

app.use(
  express.static(distDir, {
    extensions: ['html'],
  }),
);

app.use((_req, res) => {
  res.status(404).set('X-Robots-Tag', 'noindex, nofollow');
  const homePath = path.join(distDir, 'index.html');
  if (fs.existsSync(homePath)) {
    res.type('text/html; charset=utf-8').send(applyRuntimeSeo(fs.readFileSync(homePath, 'utf8'), process.env));
    return;
  }
  res.end('Not found');
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Devanta Global server listening on http://0.0.0.0:${port}`);
});
