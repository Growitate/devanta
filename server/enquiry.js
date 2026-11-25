import multer from 'multer';
import nodemailer from 'nodemailer';
import path from 'node:path';
import crypto from 'node:crypto';
import { getSeoStatus } from './seo.js';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
const MIN_FILL_MS = 1500;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Escape HTML characters before inserting user values into HTML email bodies. */
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Strip carriage returns/newlines to block email header injection. */
function sanitizeHeaderValue(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

function normalizeField(value, maxLength = 2000) {
  return String(value ?? '').trim().slice(0, maxLength);
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function buildEnquiryEmails({ fields, files, referenceId, officialEmail, fromHeader }) {
  const safeName = sanitizeHeaderValue(fields.fullName);
  const safeProduct = sanitizeHeaderValue(fields.product);
  const safeEmail = sanitizeHeaderValue(fields.email);

  const summaryRows = [
    ['Reference ID', referenceId],
    ['Full name', fields.fullName],
    ['Work email', fields.email],
    ['Company', fields.company || 'Not provided'],
    ['WhatsApp / phone', fields.phone || 'Not provided'],
    ['Product to source', fields.product],
    ['Estimated quantity', fields.quantity || 'Not provided'],
    ['Destination country', fields.destination],
    ['Target timeline', fields.timeline || 'Not provided'],
    ['Product specifications', fields.specifications || 'Not provided'],
    ['Attached product images', files.length ? files.map((f) => `${f.originalname} (${Math.max(1, Math.round(f.size / 1024))} KB)`).join(', ') : 'None'],
  ];

  const textSummary = [
    `New India Sourcing Enquiry (${referenceId})`,
    '',
    ...summaryRows.map(([label, val]) => `${label}: ${val}`),
    '',
    'Requirement details:',
    fields.message,
  ].join('\n');

  const htmlRows = summaryRows
    .map(
      ([label, val]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #e6ebf0;color:#5b6773;font-weight:600;width:190px;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:8px 12px;border-bottom:1px solid #e6ebf0;color:#202a33;">${escapeHtml(val)}</td></tr>`,
    )
    .join('');

  const businessHtml = `
    <div style="font-family:'DM Sans',Arial,sans-serif;max-width:680px;margin:0 auto;background:#ffffff;border:1px solid #dbe4ec;border-radius:10px;overflow:hidden;">
      <div style="background:#1a222b;color:#ffffff;padding:24px 28px;">
        <div style="color:#ffa642;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;">Devanta Global · New Enquiry</div>
        <h2 style="margin:8px 0 0;font-size:22px;font-weight:600;">${escapeHtml(safeProduct)}</h2>
        <div style="margin-top:6px;color:rgba(255,255,255,0.72);font-size:13px;">Reference: ${escapeHtml(referenceId)}</div>
      </div>
      <div style="padding:24px 28px;">
        <table style="width:100%;border-collapse:collapse;font-size:14px;">${htmlRows}</table>
        <div style="margin-top:20px;padding:16px;background:#f4f7fa;border-radius:8px;">
          <div style="font-size:12px;font-weight:700;color:#526272;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Buyer Requirement Details</div>
          <div style="color:#202a33;font-size:14px;line-height:1.65;white-space:pre-wrap;">${escapeHtml(fields.message)}</div>
        </div>
      </div>
    </div>`;

  const attachments = files.map((file) => ({
    filename: sanitizeHeaderValue(path.basename(file.originalname)) || 'attachment',
    content: file.buffer,
    contentType: file.mimetype,
  }));

  const businessMail = {
    from: fromHeader,
    to: officialEmail,
    replyTo: `"${safeName.replace(/"/g, '')}" <${safeEmail}>`,
    subject: `New India Sourcing Enquiry [${referenceId}] — ${safeProduct} (${safeName})`,
    text: textSummary,
    html: businessHtml,
    attachments,
  };

  const fileListText = files.length ? files.map((f) => `- ${f.originalname}`).join('\n') : 'None';
  const buyerText = [
    `Dear ${fields.fullName},`,
    '',
    'Thank you for contacting Devanta Global. We have received your sourcing enquiry and our India-side team will review your requirements and get back to you shortly.',
    '',
    `Reference ID: ${referenceId}`,
    `Product to source: ${fields.product}`,
    `Destination country: ${fields.destination}`,
    fields.quantity ? `Estimated quantity: ${fields.quantity}` : null,
    `Uploaded product images:\n${fileListText}`,
    '',
    'If you have additional specifications or urgent questions, reply directly to this email or contact us on WhatsApp at +91 7340466779.',
    '',
    'Best regards,',
    'Devanta Global',
    `Email: ${officialEmail}`,
    'Website: https://www.devantaglobal.com/',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const buyerHtml = `
    <div style="font-family:'DM Sans',Arial,sans-serif;max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #dbe4ec;border-radius:10px;overflow:hidden;">
      <div style="background:#1a222b;color:#ffffff;padding:24px 28px;">
        <div style="color:#ffa642;font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;">WE SOURCE. WE INSPECT. WE DELIVER.</div>
        <h2 style="margin:8px 0 0;font-size:22px;font-weight:600;">Thank you for your sourcing enquiry</h2>
      </div>
      <div style="padding:24px 28px;color:#292f36;font-size:14px;line-height:1.7;">
        <p style="margin-top:0;">Dear ${escapeHtml(fields.fullName)},</p>
        <p>We have received your India sourcing enquiry under reference <strong>${escapeHtml(referenceId)}</strong>. Our team is reviewing your requirement and will respond shortly with next steps.</p>
        <div style="margin:18px 0;padding:14px 16px;background:#f4f7fa;border-radius:8px;font-size:13px;">
          <div><strong>Product:</strong> ${escapeHtml(fields.product)}</div>
          <div><strong>Destination:</strong> ${escapeHtml(fields.destination)}</div>
          ${fields.quantity ? `<div><strong>Estimated quantity:</strong> ${escapeHtml(fields.quantity)}</div>` : ''}
          ${files.length ? `<div><strong>Product images received:</strong> ${escapeHtml(files.map((f) => f.originalname).join(', '))}</div>` : ''}
        </div>
        <p>If you need to share additional details or reference files, you can reply directly to this email or message us on WhatsApp at <a href="https://wa.me/917340466779" style="color:#1886af;text-decoration:none;font-weight:600;">+91 7340466779</a>.</p>
        <p style="margin-bottom:0;color:#5b6773;">Best regards,<br /><strong style="color:#1a222b;">Devanta Global</strong><br />${escapeHtml(officialEmail)} · www.devantaglobal.com</p>
      </div>
    </div>`;

  const ackMail = {
    from: fromHeader,
    to: safeEmail,
    replyTo: officialEmail,
    subject: `Enquiry Received [${referenceId}] — Devanta Global`,
    text: buyerText,
    html: buyerHtml,
  };

  return { businessMail, ackMail };
}

export function getMailSettings(env = process.env) {
  const siteEmail = sanitizeHeaderValue(env.SITE_EMAIL || env.ENQUIRY_TO_EMAIL || 'founder.devantaglobal@gmail.com');
  const toEmail = sanitizeHeaderValue(env.ENQUIRY_TO_EMAIL || env.SITE_EMAIL || env.SMTP_USER || siteEmail);
  const smtpHost = sanitizeHeaderValue(env.SMTP_HOST || '');
  const smtpPort = Number(env.SMTP_PORT || 465);
  const smtpSecure = env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : smtpPort === 465;
  const smtpUser = sanitizeHeaderValue(env.SMTP_USER || '');
  const smtpPass = String(env.SMTP_PASS || '');
  const fromName = sanitizeHeaderValue(env.SMTP_FROM_NAME || 'Devanta Global');
  const fromEmail = sanitizeHeaderValue(env.SMTP_FROM_EMAIL || smtpUser || siteEmail);
  const fromHeader = `"${fromName.replace(/"/g, '')}" <${fromEmail}>`;
  const isConfigured = Boolean(smtpHost && smtpUser && smtpPass && toEmail);
  const testMode = !isConfigured && String(env.SMTP_TEST_MODE || '').toLowerCase() === 'ethereal';

  return {
    siteEmail,
    toEmail,
    smtpHost,
    smtpPort,
    smtpSecure,
    smtpUser,
    smtpPass,
    fromHeader,
    isConfigured,
    testMode,
  };
}

/** Return public health status without exposing secrets. */
export function createHealthMiddleware(options = {}) {
  return function healthMiddleware(req, res, next) {
    if (req.method !== 'GET') {
      if (typeof next === 'function') next();
      else sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }
    const env = options.env || process.env;
    const settings = getMailSettings(env);
    const seo = getSeoStatus(env);
    sendJson(res, 200, {
      ok: true,
      smtpConfigured: settings.isConfigured,
      testMode: settings.testMode ? 'ethereal' : null,
      siteEmail: settings.siteEmail,
      analyticsConfigured: seo.analyticsConfigured,
      searchConsoleConfigured: seo.searchConsoleConfigured,
    });
  };
}

let cachedEtherealPromise = null;
async function getEtherealTransport() {
  if (!cachedEtherealPromise) {
    cachedEtherealPromise = nodemailer.createTestAccount().then((account) => ({
      account,
      transporter: nodemailer.createTransport({
        host: account.smtp.host,
        port: account.smtp.port,
        secure: account.smtp.secure,
        auth: { user: account.user, pass: account.pass },
      }),
    }));
  }
  try {
    return await cachedEtherealPromise;
  } catch (err) {
    cachedEtherealPromise = null;
    throw err;
  }
}

/**
 * Create a Connect/Express middleware handling sourcing enquiry submissions,
 * attachments, spam checks, SMTP notification, and buyer auto-acknowledgement.
 */
export function createEnquiryMiddleware(options = {}) {
  const rateHistory = new Map();

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      files: MAX_FILES,
      fileSize: MAX_FILE_BYTES,
    },
    fileFilter(_req, file, cb) {
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIMES.has(file.mimetype)) {
        cb(new Error(`Unsupported file type "${file.originalname}". Allowed formats: JPG, JPEG, PNG, and WebP product images only.`));
        return;
      }
      cb(null, true);
    },
  }).array('attachments', MAX_FILES);

  return function enquiryMiddleware(req, res, next) {
    if (req.method !== 'POST') {
      if (typeof next === 'function' && req.url && req.url !== '/' && !req.url.startsWith('/?')) {
        next();
        return;
      }
      sendJson(res, 405, { ok: false, error: 'Method not allowed.' });
      return;
    }

    const ip = getClientIp(req);
    const now = Date.now();
    const recent = (rateHistory.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
    if (recent.length >= RATE_MAX_REQUESTS) {
      sendJson(res, 429, { ok: false, error: 'Too many enquiries submitted recently. Please wait a few minutes or contact us via WhatsApp/email.' });
      return;
    }

    upload(req, res, async (uploadErr) => {
      if (uploadErr) {
        const message = uploadErr.code === 'LIMIT_FILE_SIZE'
          ? 'Each uploaded image must be 5 MB or smaller.'
          : uploadErr.code === 'LIMIT_FILE_COUNT'
            ? `You can upload at most ${MAX_FILES} images per enquiry.`
            : uploadErr.message || 'Could not process uploaded images.';
        sendJson(res, 400, { ok: false, error: message });
        return;
      }

      const body = req.body || {};
      const files = Array.isArray(req.files) ? req.files : [];

      const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
      if (totalBytes > MAX_TOTAL_BYTES) {
        sendJson(res, 400, { ok: false, error: 'Total uploaded images cannot exceed 10 MB.' });
        return;
      }

      // Basic spam checks: honeypot + minimum form interaction time
      const honeypot = normalizeField(body.website_url, 200);
      if (honeypot) {
        sendJson(res, 400, { ok: false, error: 'Submission rejected by spam check.' });
        return;
      }

      const startedAt = Number(body.formStartedAt);
      const elapsed = now - startedAt;
      if (!Number.isFinite(startedAt) || elapsed < MIN_FILL_MS || elapsed < 0) {
        sendJson(res, 400, { ok: false, error: 'Please wait a moment and review your details before submitting.' });
        return;
      }

      const fields = {
        fullName: normalizeField(body['Full name'] ?? body.fullName, 150),
        email: normalizeField(body.Email ?? body.email, 200),
        company: normalizeField(body.Company ?? body.company, 200),
        phone: normalizeField(body.Phone ?? body.phone, 80),
        product: normalizeField(body.Product ?? body.product, 300),
        quantity: normalizeField(body.Quantity ?? body.quantity, 200),
        destination: normalizeField(body.Destination ?? body.destination, 150),
        timeline: normalizeField(body.Timeline ?? body.timeline, 200),
        specifications: normalizeField(body.Specifications ?? body.specifications, 500),
        message: normalizeField(body.Message ?? body.message, 4000),
      };

      const consentRaw = body['Privacy acknowledgement'] ?? body.privacyConsent;
      const hasConsent = consentRaw === 'on' || consentRaw === 'true' || consentRaw === true;

      if (!fields.fullName || !fields.email || !fields.product || !fields.destination || !fields.message || !hasConsent) {
        sendJson(res, 400, { ok: false, error: 'Please complete all required fields and accept the Privacy Policy.' });
        return;
      }

      if (!EMAIL_RE.test(fields.email)) {
        sendJson(res, 400, { ok: false, error: 'Please enter a valid work email address.' });
        return;
      }

      const settings = getMailSettings(options.env || process.env);
      const customTransport = options.getTransport ? options.getTransport(settings) : null;

      if (!customTransport && !settings.isConfigured && !settings.testMode) {
        sendJson(res, 503, {
          ok: false,
          code: 'SMTP_NOT_CONFIGURED',
          error: `SMTP email delivery is pending official domain mail credentials. Please email ${settings.siteEmail} directly or message us on WhatsApp.`,
        });
        return;
      }

      let transporter = customTransport;
      let activeFromHeader = settings.fromHeader;
      let activeTestMode = null;

      if (!transporter && settings.isConfigured) {
        transporter = nodemailer.createTransport({
          host: settings.smtpHost,
          port: settings.smtpPort,
          secure: settings.smtpSecure,
          auth: {
            user: settings.smtpUser,
            pass: settings.smtpPass,
          },
        });
      } else if (!transporter && settings.testMode) {
        try {
          const ethereal = await getEtherealTransport();
          transporter = ethereal.transporter;
          activeFromHeader = `"Devanta Global (Test Preview)" <${ethereal.account.user}>`;
          activeTestMode = 'ethereal';
        } catch (ethErr) {
          console.error('[Devanta Enquiry] Failed to initialize Ethereal test transport:', ethErr?.message || ethErr);
          sendJson(res, 502, {
            ok: false,
            error: `Could not initialize staging preview email server. Please contact ${settings.siteEmail} directly.`,
          });
          return;
        }
      }

      const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const referenceId = `DG-${datePart}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

      const { businessMail, ackMail } = buildEnquiryEmails({
        fields,
        files,
        referenceId,
        officialEmail: settings.toEmail,
        fromHeader: activeFromHeader,
      });

      let businessInfo;
      try {
        businessInfo = await transporter.sendMail(businessMail);
      } catch (err) {
        console.error('[Devanta Enquiry] Failed to send enquiry email via SMTP:', err?.message || err);
        sendJson(res, 502, {
          ok: false,
          error: `We could not deliver your enquiry automatically at the moment. Please email ${settings.siteEmail} directly.`,
        });
        return;
      }

      let acknowledged = false;
      let ackInfo = null;
      try {
        ackInfo = await transporter.sendMail(ackMail);
        acknowledged = true;
      } catch (ackErr) {
        console.error('[Devanta Enquiry] Failed to send buyer acknowledgement email:', ackErr?.message || ackErr);
      }

      recent.push(now);
      rateHistory.set(ip, recent);
      for (const [key, timestamps] of rateHistory.entries()) {
        const active = timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
        if (active.length === 0) rateHistory.delete(key);
        else rateHistory.set(key, active);
      }

      const previewUrls = activeTestMode
        ? {
            enquiry: nodemailer.getTestMessageUrl(businessInfo) || null,
            acknowledgement: ackInfo ? nodemailer.getTestMessageUrl(ackInfo) || null : null,
          }
        : undefined;

      if (previewUrls) {
        console.log('[Devanta Enquiry] Ethereal test preview URLs:', previewUrls);
      }

      sendJson(res, 200, {
        ok: true,
        referenceId,
        email: fields.email,
        acknowledged,
        attachmentCount: files.length,
        ...(activeTestMode ? { testMode: activeTestMode, previewUrls } : {}),
        message: acknowledged
          ? `Enquiry submitted (Ref: ${referenceId}). A confirmation email has been sent to ${fields.email}.`
          : `Enquiry submitted (Ref: ${referenceId}). Our team will get back to you shortly.`,
      });
    });
  };
}
