import { getMailSettings } from './enquiry.js';

export const DEFAULT_EMAIL = 'founder.devantaglobal@gmail.com';
const GA_RE = /^(G|AW|GT)-[A-Z0-9]+$/i;
const GSC_RE = /^[A-Za-z0-9_-]{8,128}$/;
const GSC_FILE_RE = /^google[a-f0-9]{16}\.html$/;

/** Return whether the configured Google Analytics measurement ID matches gtag format. */
export function isValidGaId(value) {
  return GA_RE.test(String(value || '').trim());
}

/** Return whether the configured Search Console meta verification token is valid. */
export function isValidGscToken(value) {
  return GSC_RE.test(String(value || '').trim());
}

/** Return the validated Search Console HTML verification filename, or null when unset/invalid. */
export function getValidGscHtmlFile(env = process.env) {
  const filename = String(env.GSC_HTML_FILE || '').trim();
  return GSC_FILE_RE.test(filename) ? filename : null;
}

/** Report public boolean readiness flags for analytics and Search Console without exposing IDs. */
export function getSeoStatus(env = process.env) {
  return {
    analyticsConfigured: isValidGaId(env.GA_MEASUREMENT_ID),
    searchConsoleConfigured: Boolean(isValidGscToken(env.GSC_VERIFICATION) || getValidGscHtmlFile(env)),
  };
}

/** Build Search Console verification and Google Analytics gtag head tags from environment variables. */
export function buildHeadInjections(env = process.env, existingHtml = '') {
  const tags = [];
  const gsc = String(env.GSC_VERIFICATION || '').trim();
  if (isValidGscToken(gsc) && !existingHtml.includes('name="google-site-verification"')) {
    tags.push(`    <meta name="google-site-verification" content="${gsc}" />`);
  }
  const ga = String(env.GA_MEASUREMENT_ID || '').trim();
  if (isValidGaId(ga) && !existingHtml.includes('googletagmanager.com/gtag/js')) {
    tags.push(
      `    <script async src="https://www.googletagmanager.com/gtag/js?id=${ga}"></script>`,
      `    <script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga}');</script>`,
    );
  }
  return tags.length ? `${tags.join('\n')}\n` : '';
}

/** Apply configured site email replacement safely in llms.txt text. */
export function applyLlmsEmail(text, env = process.env) {
  const configuredEmail = getMailSettings(env).siteEmail;
  if (configuredEmail && configuredEmail !== DEFAULT_EMAIL) {
    return String(text).replaceAll(DEFAULT_EMAIL, configuredEmail);
  }
  return text;
}

/** Replace fallback contact email and inject GA/GSC tags cleanly before </head>. */
export function applyRuntimeSeo(html, env = process.env) {
  let nextHtml = applyLlmsEmail(html, env);
  const headInjections = buildHeadInjections(env, nextHtml);
  if (headInjections) {
    nextHtml = nextHtml.replace(/<\/head>/i, (match) => `${headInjections}  ${match}`);
  }
  return nextHtml;
}
