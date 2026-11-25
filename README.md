# Devanta Global website

A four-page responsive sourcing and procurement website built with Vite and browser-native JavaScript.

## Run locally

```sh
npm install
npm run dev
```

Vite serves the preview on port 3000. Create a production build with `npm run build`; the static output is written to `dist/`.

## Edit the website

- `index.html` is the Home page.
- `about/index.html` is About & Services.
- `categories/index.html` is Product Categories & Process.
- `contact/index.html` is Contact & Legal. Privacy, Disclaimer and Terms remain sections on this page, so the site stays at four pages.
- `src/styles.css` contains the shared responsive visual system; `src/main.js` handles navigation, prefetching, legal deep-links and direct form submission with product image uploads.
- `server/enquiry.js` and `server.js` provide `/api/enquiry` (SMTP submission + buyer auto-acknowledgement + product image attachments) and `/api/health` (readiness status), running both inside Vite dev/preview middleware and as a standalone Express server via `npm start`.
- `public/manus-routes.json`, `public/sitemap.xml`, `public/robots.txt`, and `public/llms.txt` provide route manifests, technical SEO, and AI search discovery context.

The enquiry form submits directly via `POST /api/enquiry` with product image attachments (JPG, JPEG, PNG, WebP), honeypot/timing/rate-limit spam checks, SMTP delivery to Devanta Global's business email, buyer auto-acknowledgement, and on-site confirmation. Configure `SITE_EMAIL`, `ENQUIRY_TO_EMAIL`, `SMTP_*`, and optionally `GA_MEASUREMENT_ID` / `GSC_VERIFICATION` in `.env` (see `.env.example`). Setting `SITE_EMAIL` updates the displayed business email consistently across footer, contact page, privacy policy, `llms.txt`, and structured metadata on dev/build. For internal QA without live SMTP credentials, setting `SMTP_TEST_MODE=ethereal` enables Nodemailer Ethereal preview URLs (keep disabled in production). WhatsApp uses `+91 7340466779`, and official LinkedIn and Instagram profiles are linked across footers, contact page, and metadata.

## Launch integrations

The client supplied `www.devantaglobal.com`; canonical metadata, the sitemap and robots document use that domain. Before public launch, confirm DNS/custom-domain routing and ensure the four routes and `/api/*` resolve over HTTPS on a Node.js host (`npm install && npm run build && npm start`).

No Google Analytics measurement ID or Search Console verification token was supplied yet. Once created, set `GA_MEASUREMENT_ID` and `GSC_VERIFICATION` in `.env` and run `npm run build` to inject them automatically across all pages, then submit `/sitemap.xml` in Search Console.

The three generated photographs actually used by the pages are bundled as local WebP files in `public/images`: `freight-truck-hero.webp`, `factory-inspection.webp`, and `india-product-category.webp`. Vite copies them into `dist/images`, so the build is self-contained when moved to GitHub or another host.
