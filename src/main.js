import './styles.css';

const menuButton = document.querySelector('.menu-toggle');
const primaryNav = document.querySelector('.primary-nav');

function setMenuOpen(isOpen) {
  if (!menuButton || !primaryNav) return;
  menuButton.setAttribute('aria-expanded', String(isOpen));
  menuButton.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
  primaryNav.classList.toggle('is-open', isOpen);
  document.body.classList.toggle('menu-open', isOpen);
}

menuButton?.addEventListener('click', () => {
  setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true');
});

primaryNav?.querySelectorAll('a').forEach((link) => {
  link.addEventListener('click', () => setMenuOpen(false));
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') setMenuOpen(false);
});

const desktopMedia = window.matchMedia ? window.matchMedia('(min-width: 901px)') : null;
const closeMenuOnDesktop = () => {
  if (!desktopMedia || desktopMedia.matches) {
    setMenuOpen(false);
  }
};
if (desktopMedia) {
  if (typeof desktopMedia.addEventListener === 'function') {
    desktopMedia.addEventListener('change', closeMenuOnDesktop);
  } else if (typeof desktopMedia.addListener === 'function') {
    desktopMedia.addListener(closeMenuOnDesktop);
  }
}

window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    setMenuOpen(false);
    const submitBtn = document.querySelector('#enquiry-form button[type="submit"]');
    if (submitBtn) {
      submitBtn.disabled = false;
    }
  }
});

const header = document.querySelector('.site-header');
const getScrollY = () => window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
const updateHeader = () => header?.classList.toggle('has-scrolled', getScrollY() > 12);
updateHeader();
window.addEventListener('scroll', updateHeader, { passive: true });

const year = document.querySelector('[data-year]');
if (year) year.textContent = String(new Date().getFullYear());

const form = document.querySelector('.enquiry-form');
if (form) {
  const formBody = form.querySelector('.form-body');
  const formConfirmation = form.querySelector('.form-confirmation');
  const confirmSummary = form.querySelector('.confirmation-summary');
  const confirmRef = form.querySelector('.confirmation-ref');
  const resetBtn = form.querySelector('.form-reset');
  const submitBtn = form.querySelector('.form-submit');
  const status = form.querySelector('.form-status');
  const fileInput = form.querySelector('#enquiry-files');
  const dropzone = form.querySelector('[data-dropzone]');
  const fileList = form.querySelector('.file-list');
  const startedAtInput = form.querySelector('input[name="formStartedAt"]');
  const productInput = form.querySelector('input[name="Product"]');

  const preselectedProduct = new URLSearchParams(window.location.search).get('product');
  if (preselectedProduct && productInput && !productInput.value) {
    productInput.value = preselectedProduct.slice(0, 120);
  }

  const MAX_FILES = 5;
  const MAX_FILE_BYTES = 5 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 10 * 1024 * 1024;
  const ALLOWED_EXT = new Set(['jpg', 'jpeg', 'png', 'webp']);
  let selectedFiles = [];

  const setStartTimestamp = () => {
    if (startedAtInput) startedAtInput.value = String(Date.now());
  };
  setStartTimestamp();

  const setStatus = (message, isError = false) => {
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  };

  const renderFileList = () => {
    if (!fileList) return;
    fileList.innerHTML = '';
    if (!selectedFiles.length) {
      fileList.hidden = true;
      return;
    }
    fileList.hidden = false;
    selectedFiles.forEach((file, index) => {
      const li = document.createElement('li');
      const info = document.createElement('span');
      const nameNode = document.createTextNode(file.name);
      const meta = document.createElement('span');
      meta.className = 'file-item-meta';
      const kb = Math.max(1, Math.round(file.size / 1024));
      meta.textContent = kb >= 1024 ? `(${(kb / 1024).toFixed(1)} MB)` : `(${kb} KB)`;
      info.append(nameNode, meta);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'file-remove';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', () => {
        selectedFiles = selectedFiles.filter((_, idx) => idx !== index);
        renderFileList();
        setStatus('');
      });

      li.append(info, removeBtn);
      fileList.appendChild(li);
    });
  };

  const addFiles = (incoming) => {
    const candidates = Array.from(incoming || []);
    for (const file of candidates) {
      if (selectedFiles.length >= MAX_FILES) {
        setStatus(`Maximum ${MAX_FILES} product images allowed per enquiry.`, true);
        break;
      }
      const ext = file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '';
      if (!ALLOWED_EXT.has(ext)) {
        setStatus(`Unsupported format for "${file.name}". Please upload JPG, PNG, or WebP product images only.`, true);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setStatus(`"${file.name}" exceeds the 5 MB per-image limit.`, true);
        continue;
      }
      const nextTotal = selectedFiles.reduce((sum, f) => sum + f.size, 0) + file.size;
      if (nextTotal > MAX_TOTAL_BYTES) {
        setStatus('Total uploaded images cannot exceed 10 MB.', true);
        break;
      }
      const duplicate = selectedFiles.some((f) => f.name === file.name && f.size === file.size);
      if (!duplicate) {
        selectedFiles.push(file);
        setStatus('');
      }
    }
    renderFileList();
  };

  fileInput?.addEventListener('change', () => {
    if (fileInput.files?.length) addFiles(fileInput.files);
    fileInput.value = '';
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    dropzone?.addEventListener(evt, (event) => {
      event.preventDefault();
      dropzone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    dropzone?.addEventListener(evt, (event) => {
      event.preventDefault();
      dropzone.classList.remove('is-dragover');
    });
  });

  dropzone?.addEventListener('drop', (event) => {
    if (event.dataTransfer?.files?.length) {
      addFiles(event.dataTransfer.files);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    setStatus('Sending your enquiry…');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.dataset.originalText = submitBtn.innerHTML;
      submitBtn.textContent = 'Submitting enquiry…';
    }

    const payload = new FormData(form);
    payload.delete('attachments');
    selectedFiles.forEach((file) => payload.append('attachments', file));

    try {
      const response = await fetch(form.getAttribute('action') || '/api/enquiry', {
        method: 'POST',
        body: payload,
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result.ok) {
        const fallbackEmail = form.dataset.fallbackEmail || 'founder.devantaglobal@gmail.com';
        const errorMsg = result.error || `Could not submit the enquiry automatically. Please email ${fallbackEmail}.`;
        setStatus(errorMsg, true);
        return;
      }

      if (confirmSummary) {
        if (result.testMode === 'ethereal') {
          confirmSummary.textContent = `Sandbox Preview Mode: Your test enquiry and ${result.attachmentCount || 0} product image(s) were processed without delivering to a live inbox. Review the generated test emails below:`;
        } else {
          confirmSummary.textContent = result.acknowledged
            ? `Thank you. Your sourcing enquiry and ${result.attachmentCount || 0 ? `${result.attachmentCount} product image(s) ` : ''}have been sent to our team, and an acknowledgement email has been delivered to ${result.email}.`
            : `Thank you. Your sourcing enquiry has been received by our team and we will respond to ${result.email} shortly.`;
        }
      }
      if (confirmRef) {
        confirmRef.textContent = `Reference ID: ${result.referenceId}`;
        if (result.previewUrls?.enquiry || result.previewUrls?.acknowledgement) {
          const linksWrap = document.createElement('span');
          linksWrap.className = 'preview-links';
          if (result.previewUrls.enquiry) {
            const a1 = document.createElement('a');
            a1.href = result.previewUrls.enquiry;
            a1.target = '_blank';
            a1.rel = 'noopener noreferrer';
            a1.textContent = 'Preview Enquiry Email ↗';
            linksWrap.appendChild(a1);
          }
          if (result.previewUrls.acknowledgement) {
            const a2 = document.createElement('a');
            a2.href = result.previewUrls.acknowledgement;
            a2.target = '_blank';
            a2.rel = 'noopener noreferrer';
            a2.textContent = 'Preview Buyer Auto-Reply ↗';
            linksWrap.appendChild(a2);
          }
          confirmRef.appendChild(linksWrap);
        }
      }
      if (formBody) formBody.hidden = true;
      if (formConfirmation) formConfirmation.hidden = false;
      setStatus('');
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'generate_lead', {
          event_category: 'enquiry',
          event_label: result.referenceId || 'sourcing_quote',
          attachment_count: Number(result.attachmentCount || 0),
        });
      }
      form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch {
      const fallbackEmail = form.dataset.fallbackEmail || 'founder.devantaglobal@gmail.com';
      setStatus(`Network error while sending your enquiry. Please try again or email ${fallbackEmail} directly.`, true);
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        if (submitBtn.dataset.originalText) {
          submitBtn.innerHTML = submitBtn.dataset.originalText;
        }
      }
    }
  });

  resetBtn?.addEventListener('click', () => {
    form.reset();
    selectedFiles = [];
    renderFileList();
    setStartTimestamp();
    setStatus('');
    if (formConfirmation) formConfirmation.hidden = true;
    if (formBody) formBody.hidden = false;
  });
}

function handleLegalHash() {
  const hash = window.location.hash;
  if (!hash) return;
  try {
    const target = document.querySelector(hash);
    if (target && target.tagName === 'DETAILS') {
      target.open = true;
    }
  } catch (e) {}
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', handleLegalHash);
} else {
  handleLegalHash();
}
window.addEventListener('hashchange', handleLegalHash);

document.querySelectorAll('a[href*="#"]').forEach((link) => {
  link.addEventListener('click', (event) => {
    const href = link.getAttribute('href');
    if (!href) return;
    const hashIndex = href.indexOf('#');
    if (hashIndex !== -1) {
      const hash = href.slice(hashIndex);
      const isInternal = href.startsWith('#') || href.startsWith(window.location.pathname);
      if (isInternal && hash.length > 1) {
        try {
          const target = document.querySelector(hash);
          if (target) {
            if (target.tagName === 'DETAILS') {
              target.open = true;
            }
            event.preventDefault();
            try {
              const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
              target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });
            } catch (_) {
              target.scrollIntoView(true);
            }
            history.pushState(null, '', hash);
          }
        } catch (e) {}
      }
    }
  });
});

document.querySelectorAll('.category-list article').forEach((card) => {
  card.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const arrow = card.querySelector('.category-arrow');
    window.location.href = arrow?.getAttribute('href') || '/contact/#enquiry';
  });
});

// Instant page navigation: prefetch other pages and images in the background
const prefetchImagesList = [
  '/images/freight-truck-hero.webp',
  '/images/file_0000000023d0821083006189c5d20287.webp',
  '/images/file_00000000b4fc821098d0a1790060cc26.webp',
  '/images/file_000000007b448210ae7a1757db77d6fa.webp',
  '/images/file_00000000aa488210a4009f27b1cf6e3f.webp',
  '/images/devanta-logo-mark.webp',
  '/images/devanta-logo-full.webp',
];

function preloadSiteImages() {
  prefetchImagesList.forEach((src) => {
    const img = new Image();
    img.src = src;
  });
}

if (document.readyState === 'complete') {
  setTimeout(preloadSiteImages, 150);
} else {
  window.addEventListener('load', () => setTimeout(preloadSiteImages, 150));
}

// Prefetch HTML page on hover/touch of navigation links for instant page switching
document.querySelectorAll('a[href^="/"]').forEach((link) => {
  const prefetchTarget = () => {
    const href = link.getAttribute('href');
    if (!href || href.startsWith('#')) return;
    const prefetchLink = document.createElement('link');
    prefetchLink.rel = 'prefetch';
    prefetchLink.href = href;
    document.head.appendChild(prefetchLink);
  };
  link.addEventListener('mouseenter', prefetchTarget, { once: true, passive: true });
  link.addEventListener('touchstart', prefetchTarget, { once: true, passive: true });
});

document.addEventListener('click', (event) => {
  if (typeof window.gtag !== 'function') return;
  const link = event.target.closest('a[href]');
  if (!link) return;
  const href = link.getAttribute('href') || '';
  if (href.startsWith('mailto:')) {
    window.gtag('event', 'contact_click', { method: 'email' });
  } else if (href.includes('wa.me/')) {
    window.gtag('event', 'contact_click', { method: 'whatsapp' });
  }
});
