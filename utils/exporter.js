/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/exporter.js  (Step 5)

   Export system: CSV download + Google Sheets API v4.

   Exposed as window.Exporter so popup.js can call it without
   ES-module imports (same pattern as window.Verifier).

   Public API
   ──────────────────────────────────────────────────────────
   Exporter.exportCsv(emailContacts, phoneContacts, filename?)
   Exporter.exportPartialCsv(emailContacts, phoneContacts, count?)
   Exporter.exportSheets(emailContacts, phoneContacts,
                         { onSuccess, onError, onStatus })
   Exporter.showSheetsPreviewModal(emailContacts, phoneContacts, { onUpgrade })

   Exporter.showPartialExportButton(container, getContacts, onExported?)
   Exporter.removePartialExportButton()

   Exporter.buildRows(emailContacts, phoneContacts)   → string[][]
   Exporter.buildRow(emailContact, phone)             → string[]
   Exporter.formatDate(isoOrDate)                     → "DD Mon YYYY HH:MM"
   Exporter.extractCompany(url)                       → string
   Exporter.mapVerificationStatus(status)             → string
   Exporter.mapFeedbackStatus(feedbackLabel)          → string
   Exporter.parseSpreadsheetId(input)                 → string|null
═══════════════════════════════════════════════════════════ */

'use strict';

(function () {

  // ─── Constants ─────────────────────────────────────────

  const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

  // OAuth scopes declared in manifest.json → oauth2.scopes
  const OAUTH_SCOPES = [
    'https://www.googleapis.com/auth/spreadsheets',
    'https://www.googleapis.com/auth/drive.file',
  ];

  // Primary social platforms — each gets its own dedicated column.
  // Order here matches the column order in CSV / Sheets exports.
  const SOCIAL_PRIMARY = [
    { col: 'LinkedIn',  label: 'LinkedIn'  },
    { col: 'Twitter/X', label: 'Twitter/X' },
    { col: 'Instagram', label: 'Instagram' },
    { col: 'Facebook',  label: 'Facebook'  },
    { col: 'YouTube',   label: 'YouTube'   },
    { col: 'TikTok',    label: 'TikTok'    },
  ];
  const SOCIAL_PRIMARY_LABELS = new Set(SOCIAL_PRIMARY.map(p => p.label));

  const CSV_HEADERS = [
    'Extracted',
    'Business',
    'URL',
    'Email/s',
    'Verification Status',
    'Phone/s',
    'Address',
    'LinkedIn',
    'Twitter/X',
    'Instagram',
    'Facebook',
    'YouTube',
    'TikTok',
    'Other Socials',
  ];

  const MONTHS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  const PARTIAL_BTN_ID              = 'le-partial-export-btn';
  const SHEETS_MODAL_ID             = 'le-sheets-modal';
  const SHEETS_MODAL_STYLE_ID       = 'le-sheets-modal-styles';
  const SHEETS_PREVIEW_MODAL_ID     = 'le-sheets-preview-modal';
  const SHEETS_PREVIEW_STYLE_ID     = 'le-sheets-preview-styles';
  const PARTIAL_BTN_STYLE_ID        = 'le-partial-btn-styles';
  const SHEETS_PREVIEW_ROW_CAP      = 5;


  // ───────────────────────────────────────────────────────
  // DATE FORMATTING
  // ───────────────────────────────────────────────────────

  /**
   * Format an ISO string or Date as "DD Mon YYYY HH:MM".
   * Example: "05 Jan 2025 14:30"
   */
  function formatDate(isoOrDate) {
    try {
      const d = (isoOrDate instanceof Date) ? isoOrDate : new Date(isoOrDate);
      if (isNaN(d.getTime())) return '';
      const dd  = String(d.getDate()).padStart(2, '0');
      const mon = MONTHS[d.getMonth()];
      const yr  = d.getFullYear();
      const hh  = String(d.getHours()).padStart(2, '0');
      const mm  = String(d.getMinutes()).padStart(2, '0');
      return `${dd} ${mon} ${yr} ${hh}:${mm}`;
    } catch (_) {
      return '';
    }
  }


  // ───────────────────────────────────────────────────────
  // COMPANY NAME FROM URL
  // ───────────────────────────────────────────────────────

  /**
   * Derive a human-readable company name from a URL.
   *   https://www.acme-corp.com/contact  →  "Acme Corp"
   *   https://openai.com/about           →  "Openai"
   *
   * Algorithm: strip www., take first hostname segment,
   * replace hyphens/underscores with spaces, Title-Case each word.
   */
  function extractCompany(url) {
    if (!url) return '';
    try {
      const segment = new URL(url).hostname
        .replace(/^www\./i, '')   // remove www.
        .split('.')[0]            // first label only
        .replace(/[-_]/g, ' ');  // hyphens/underscores → spaces

      return segment
        .split(' ')
        .filter(Boolean)
        .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(' ');
    } catch (_) {
      return '';
    }
  }


  // ───────────────────────────────────────────────────────
  // STATUS MAPPINGS
  // ───────────────────────────────────────────────────────

  /** Prefer the most informative status when merging duplicate emails on one row. */
  function _mergeVerificationStatus(existing, incoming) {
    const rank = {
      valid: 6, invalid: 6, bounce: 6,
      basic_valid: 4, basic_invalid: 4,
      unknown: 2,
      unverified: 1,
    };
    const a = (existing || 'unverified').toLowerCase();
    const b = (incoming || 'unverified').toLowerCase();
    return (rank[b] || 0) >= (rank[a] || 0) ? b : a;
  }

  /** Map internal verificationStatus to export label. */
  function mapVerificationStatus(status) {
    const map = {
      valid:          'Valid (ZeroBounce)',
      invalid:        'Invalid (ZeroBounce)',
      bounce:         'Bounce (ZeroBounce)',
      unknown:        'Unknown',
      unverified:     'Unverified',
      basic_valid:    'Basic Valid',
      basic_invalid:  'Basic Invalid',
    };
    return map[(status || '').toLowerCase()] || 'Unverified';
  }

  /**
   * Map the feedback label stored in row.dataset.feedback (popup.js)
   * to the canonical export value.
   *
   *   "Sent — got reply"  →  Sent-Replied
   *   "Sent — no reply"   →  Sent-NoReply
   *   "Real bounce"       →  RealBounce
   *   "Did not send"      →  DidNotSend
   *   null / ""           →  None
   */
  function mapFeedbackStatus(feedbackLabel) {
    if (!feedbackLabel) return 'None';
    const map = {
      'sent — got reply': 'Sent-Replied',
      'sent — no reply':  'Sent-NoReply',
      'real bounce':           'RealBounce',
      'did not send':          'DidNotSend',
    };
    return map[(feedbackLabel || '').toLowerCase()] || 'None';
  }


  // ───────────────────────────────────────────────────────
  // ROW BUILDER
  // ───────────────────────────────────────────────────────

  /**
   * Build one CSV / Sheets row from an email contact + optional phone.
   * Column order matches CSV_HEADERS exactly.
   *
   * @param {object} ec    – email contact object from extractor
   * @param {string} phone – E.164-normalised phone (may be '')
   * @returns {string[]}
   */
  function buildRow(ec, phone) {
    const slMap = new Map();
    (ec.socialLinks || []).forEach(sl => {
      if (!slMap.has(sl.platform)) slMap.set(sl.platform, sl.url);
    });
    const primaryCols = SOCIAL_PRIMARY.map(p => slMap.get(p.label) || '');
    const otherSocials = [...slMap.entries()]
      .filter(([label]) => !SOCIAL_PRIMARY_LABELS.has(label))
      .map(([label, url]) => `${label}: ${url}`)
      .join('; ');
    return [
      formatDate(ec.dateExtracted),
      ec.businessName || extractCompany(ec.sourceUrl),
      ec.sourceUrl    || '',
      ec.email        || '',
      mapVerificationStatus(ec.verificationStatus),
      phone           || '',
      ec.address      || '',
      ...primaryCols,
      otherSocials,
    ];
  }

  /**
   * Group contacts by sourceUrl — one row per site.
   * Column D = all emails comma-separated, Column E = all phones comma-separated.
   *
   * @param {object[]} emailContacts
   * @param {object[]} phoneContacts
   * @returns {string[][]}
   */
  function buildRows(emailContacts, phoneContacts) {
    // Map keyed by sourceUrl to preserve insertion order
    const rowMap = new Map();

    (emailContacts || []).forEach(ec => {
      const key = ec.sourceUrl || '';
      if (!rowMap.has(key)) {
        rowMap.set(key, {
          date:        ec.dateExtracted,
          business:    ec.businessName || extractCompany(ec.sourceUrl),
          url:         ec.sourceUrl || '',
          emailRows:   [],
          phones:      [],
          address:     '',
          socialLinks: new Map(),
        });
      }
      const entry = rowMap.get(key);
      if (ec.email) {
        const existing = entry.emailRows.find(r => r.email === ec.email);
        if (existing) {
          existing.status = _mergeVerificationStatus(existing.status, ec.verificationStatus);
        } else {
          entry.emailRows.push({
            email:  ec.email,
            status: ec.verificationStatus || 'unverified',
          });
        }
      }
      if (ec.address && !entry.address) entry.address = ec.address;
      (ec.socialLinks || []).forEach(sl => {
        if (sl.platform && sl.url && !entry.socialLinks.has(sl.platform)) {
          entry.socialLinks.set(sl.platform, sl.url);
        }
      });
    });

    (phoneContacts || []).forEach(p => {
      const key = p.sourceUrl || '';
      if (!rowMap.has(key)) {
        rowMap.set(key, {
          date:        p.dateExtracted || new Date().toISOString(),
          business:    extractCompany(p.sourceUrl),
          url:         p.sourceUrl || '',
          emailRows:   [],
          phones:      [],
          address:     '',
          socialLinks: new Map(),
        });
      }
      const entry = rowMap.get(key);
      if (p.phone && !entry.phones.includes(p.phone)) {
        entry.phones.push(p.phone);
      }
      if (p.address && !entry.address) entry.address = p.address;
      (p.socialLinks || []).forEach(sl => {
        if (sl.platform && sl.url && !entry.socialLinks.has(sl.platform)) {
          entry.socialLinks.set(sl.platform, sl.url);
        }
      });
    });

    return [...rowMap.values()].map(entry => {
      const slMap       = entry.socialLinks;
      const primaryCols = SOCIAL_PRIMARY.map(p => slMap.get(p.label) || '');
      const otherSocials = [...slMap.entries()]
        .filter(([label]) => !SOCIAL_PRIMARY_LABELS.has(label))
        .map(([label, url]) => `${label}: ${url}`)
        .join('; ');
      return [
        formatDate(entry.date),
        entry.business,
        entry.url,
        entry.emailRows.map(r => r.email).join(', '),
        entry.emailRows.map(r => mapVerificationStatus(r.status)).join(', '),
        entry.phones.join(', '),
        entry.address || '',
        ...primaryCols,
        otherSocials,
      ];
    });
  }


  // ───────────────────────────────────────────────────────
  // CSV HELPERS
  // ───────────────────────────────────────────────────────

  /** CSV cell escaping — forces text mode in Excel/Sheets for numeric-looking values. */
  function csvEscape(value) {
    let str = (value == null) ? '' : String(value);
    // URL-decode first (phones scraped from href tel: attributes may be %20-encoded)
    try { str = decodeURIComponent(str); } catch (_) {}
    str = str.trim();
    if (!str) return '';
    // Use ="value" formula notation so Excel/Sheets/LibreOffice treats numeric strings as text.
    // Plain quoting ("value") is NOT enough — Excel ignores quotes for numbers.
    const looksNumeric = /^[+\-]?[\d\s().,-]+$/.test(str) && /\d/.test(str);
    if (looksNumeric) return '="' + str.replace(/"/g, '""') + '"';
    // Force date-like strings to text to prevent Excel auto-converting them
    // (auto-converted dates show as ##### when column is too narrow)
    const looksLikeDate = /\d{1,2}\s+[A-Za-z]{3}\s+\d{4}/.test(str) || /\d{4}[-\/]\d{2}[-\/]\d{2}/.test(str);
    if (looksLikeDate) return '="' + str.replace(/"/g, '""') + '"';
    // Prevent CSV formula injection — values starting with = @ + - are treated as
    // formulas by Excel/Sheets/LibreOffice. Wrap in ="..." to force text interpretation.
    // + and - that look numeric are already handled above; this catches = and @ only.
    if (str.charAt(0) === '=' || str.charAt(0) === '@') {
      return '="' + str.replace(/"/g, '""') + '"';
    }
    if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
      return '"' + str.replace(/"/g, '""') + '"';
    }
    return str;
  }

  function _getCsvDelimiter() {
    // Read from storage synchronously via a cached value updated on init.
    // Default: ';' (European locale). Can be overridden to ',' via Settings.
    return (typeof window !== 'undefined' && window._csvDelimiter) ? window._csvDelimiter : ';';
  }

  function rowToCsvLine(row) {
    return row.map(csvEscape).join(_getCsvDelimiter());
  }

  /** Trigger a browser file download from a Blob.
   *  Uses chrome.downloads.download() in extension context (side panel),
   *  falls back to anchor-click for non-extension environments.
   */
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);

    if (typeof chrome !== 'undefined' && chrome.downloads?.download) {
      // Extension context — chrome.downloads is reliable in side panels
      chrome.downloads.download({ url, filename, saveAs: false }, () => {
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      });
    } else {
      // Fallback for non-extension or dev environments
      const a = document.createElement('a');
      a.href          = url;
      a.download      = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    }
  }

  /** Today formatted as YYYY-MM-DD for use in default filenames. */
  function todaySlug() {
    const d = new Date();
    return [
      d.getFullYear(),
      String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0'),
    ].join('-');
  }


  // ───────────────────────────────────────────────────────
  // CSV EXPORT  (public)
  // ───────────────────────────────────────────────────────

  /**
   * Build a CSV from contacts and trigger a file download.
   *
   * @param {object[]} emailContacts  – email contact objects from extractor
   * @param {object[]} phoneContacts  – phone contact objects from extractor
   * @param {string}   [filename]     – override default filename
   */
  function exportCsv(emailContacts, phoneContacts, filename) {
    const dataRows = buildRows(emailContacts, phoneContacts);
    const lines    = [
      rowToCsvLine(CSV_HEADERS),
      ...dataRows.map(rowToCsvLine),
    ];
    // UTF-8 BOM + sep hint — ensures Excel (orice locale) deschide corect
    const blob = new Blob(['﻿sep=;\r\n' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    triggerDownload(blob, filename || `leads_${todaySlug()}.csv`);
  }


  // ───────────────────────────────────────────────────────
  // PARTIAL CSV EXPORT  (public)
  // ───────────────────────────────────────────────────────

  /**
   * Export only the first `count` email contacts (or all if count omitted).
   * Used by the "Export progress so far" button during bulk processing.
   *
   * @param {object[]} emailContacts
   * @param {object[]} phoneContacts
   * @param {number}   [count]
   */
  function exportPartialCsv(emailContacts, phoneContacts, count) {
    const emailSlice = (count != null) ? emailContacts.slice(0, count) : emailContacts;
    const urlSet     = new Set(emailSlice.map(e => e.sourceUrl));
    const phoneSlice = (phoneContacts || []).filter(p => urlSet.has(p.sourceUrl));
    exportCsv(emailSlice, phoneSlice, `leads_partial_${todaySlug()}.csv`);
  }


  // ───────────────────────────────────────────────────────
  // GOOGLE OAUTH
  // ───────────────────────────────────────────────────────

  /**
   * Obtain a Google OAuth2 token via chrome.identity.
   * Resolves with the access token string or throws on failure.
   */
  function getOAuthToken(interactive) {
    return new Promise((resolve, reject) => {
      chrome.identity.getAuthToken(
        { interactive: interactive !== false, scopes: OAUTH_SCOPES },
        token => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve(token);
          }
        }
      );
    });
  }

  /**
   * Remove a stale/expired cached token then request a fresh one.
   * Called automatically when a Sheets request returns HTTP 401.
   */
  async function refreshToken(staleToken) {
    await new Promise(resolve =>
      chrome.identity.removeCachedAuthToken({ token: staleToken || '' }, resolve)
    );
    return getOAuthToken(true);
  }


  // ───────────────────────────────────────────────────────
  // GOOGLE SHEETS API v4 HELPERS
  // ───────────────────────────────────────────────────────

  /**
   * Thin fetch wrapper around the Sheets REST API.
   * Throws on HTTP errors; attaches .status for 401 detection upstream.
   */
  async function sheetsRequest(method, path, token, body) {
    const resp = await fetch(`${SHEETS_API}${path}`, {
      method,
      headers: {
        Authorization:  `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      const err     = new Error(`Sheets API ${resp.status}: ${errText}`);
      err.status    = resp.status;
      throw err;
    }
    return resp.json();
  }

  /**
   * Append rows to an existing spreadsheet.
   * Writes header row automatically if the sheet is currently empty.
   * NEVER overwrites existing data.
   *
   * @param {string}     token
   * @param {string}     spreadsheetId
   * @param {string[][]} allRows  – [headerRow, ...dataRows]
   */
  async function appendToSheet(token, spreadsheetId, allRows) {
    // Resolve the first sheet's display title
    const meta = await sheetsRequest(
      'GET',
      `/${spreadsheetId}?fields=sheets.properties`,
      token
    );
    const sheetTitle = meta.sheets?.[0]?.properties?.title || 'Sheet1';

    // Check if A1 already contains data
    const probe = await sheetsRequest(
      'GET',
      `/${spreadsheetId}/values/${encodeURIComponent(sheetTitle + '!A1:A1')}`,
      token
    );
    const sheetIsEmpty = !probe.values?.length;

    // Include header row only when appending to an empty sheet
    const rowsToWrite = sheetIsEmpty ? allRows : allRows.slice(1);
    if (!rowsToWrite.length) return;

    await sheetsRequest(
      'POST',
      `/${spreadsheetId}/values/${encodeURIComponent(sheetTitle)}:append` +
        '?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS',
      token,
      { values: rowsToWrite }
    );
  }

  /**
   * Create a new spreadsheet named "Leads — D Mon YYYY",
   * write all rows, bold the header, auto-resize columns.
   *
   * @param {string}     token
   * @param {string[][]} allRows – [headerRow, ...dataRows]
   * @returns {Promise<string>}  The new spreadsheet's URL
   */
  async function createNewSheet(token, allRows) {
    const d     = new Date();
    const title = `Leads — ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

    // 1. Create the spreadsheet
    const created = await sheetsRequest('POST', '', token, {
      properties: { title },
      sheets: [{ properties: { title: 'Leads' } }],
    });

    const spreadsheetId  = created.spreadsheetId;
    const spreadsheetUrl =
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

    // 2. Write all rows
    await sheetsRequest(
      'PUT',
      `/${spreadsheetId}/values/${encodeURIComponent('Leads!A1')}` +
        '?valueInputOption=USER_ENTERED',
      token,
      { values: allRows }
    );

    // 3. Bold header row + auto-resize all data columns
    await sheetsRequest('POST', `/${spreadsheetId}:batchUpdate`, token, {
      requests: [
        {
          repeatCell: {
            range:  { sheetId: 0, startRowIndex: 0, endRowIndex: 1 },
            cell:   { userEnteredFormat: { textFormat: { bold: true } } },
            fields: 'userEnteredFormat.textFormat.bold',
          },
        },
        {
          autoResizeDimensions: {
            dimensions: {
              sheetId:    0,
              dimension:  'COLUMNS',
              startIndex: 0,
              endIndex:   CSV_HEADERS.length,
            },
          },
        },
      ],
    });

    return spreadsheetUrl;
  }

  /**
   * Extract a spreadsheet ID from a Google Sheets URL or bare ID string.
   * Returns null if nothing recognisable is found.
   *
   * Handles:
   *   https://docs.google.com/spreadsheets/d/SHEET_ID/edit#gid=0
   *   SHEET_ID   (bare alphanumeric string ≥ 20 chars)
   */
  function parseSpreadsheetId(input) {
    if (!input) return null;
    const m = (input || '').match(/\/spreadsheets\/d\/([\w-]+)/);
    if (m) return m[1];
    const trimmed = (input || '').trim();
    if (/^[\w-]{20,}$/.test(trimmed)) return trimmed;
    return null;
  }


  // ───────────────────────────────────────────────────────
  // SHEETS CHOICE MODAL
  // ───────────────────────────────────────────────────────

  /**
   * Inject a modal into the popup DOM.
   * User chooses: "Create a new spreadsheet" OR "Add to existing".
   *
   * Resolves → { choice: 'new' | 'existing', spreadsheetId? }
   * Rejects  → Error('cancelled') when dismissed without choosing.
   */
  function showSheetsChoiceModal() {
    return new Promise((resolve, reject) => {
      document.getElementById(SHEETS_MODAL_ID)?.remove();

      const modal = document.createElement('div');
      modal.id    = SHEETS_MODAL_ID;
      modal.innerHTML = `
        <div class="le-sm-backdrop"></div>
        <div class="le-sm-box" role="dialog" aria-modal="true"
             aria-label="Export to Google Sheets" tabindex="-1">

          <div class="le-sm-title">Export to Google Sheets</div>

          <div class="le-sm-opts">
            <label class="le-sm-opt">
              <input type="radio" name="le-sh-choice" value="new" checked>
              <span>Create a new spreadsheet</span>
            </label>
            <label class="le-sm-opt">
              <input type="radio" name="le-sh-choice" value="existing">
              <span>Add to an existing spreadsheet</span>
            </label>
          </div>

          <div class="le-sm-url-wrap" id="le-sm-url-wrap" style="display:none">
            <input
              type="text"
              id="le-sm-url-input"
              class="le-sm-url-input"
              placeholder="Paste Google Sheets URL or ID…"
              autocomplete="off"
              spellcheck="false"
            >
            <div class="le-sm-hint">
              Rows are appended at the bottom — existing data is never overwritten.
            </div>
          </div>

          <div class="le-sm-error" id="le-sm-error" style="display:none"></div>

          <div class="le-sm-actions">
            <button class="le-sm-btn le-sm-cancel"  type="button">Cancel</button>
            <button class="le-sm-btn le-sm-confirm" type="button">Export</button>
          </div>

        </div>
      `;

      _injectSheetsModalStyles();
      document.body.appendChild(modal);

      const urlWrap = modal.querySelector('#le-sm-url-wrap');
      const errEl   = modal.querySelector('#le-sm-error');
      const box     = modal.querySelector('.le-sm-box');
      box.focus();

      // Show / hide URL input based on radio choice
      modal.querySelectorAll('input[name="le-sh-choice"]').forEach(radio => {
        radio.addEventListener('change', () => {
          urlWrap.style.display = (radio.value === 'existing') ? '' : 'none';
          errEl.style.display   = 'none';
        });
      });

      function dismiss(err) { modal.remove(); reject(err); }

      modal.querySelector('.le-sm-backdrop').addEventListener('click', () =>
        dismiss(new Error('cancelled'))
      );
      modal.querySelector('.le-sm-cancel').addEventListener('click', () =>
        dismiss(new Error('cancelled'))
      );

      modal.querySelector('.le-sm-confirm').addEventListener('click', () => {
        const choice = modal.querySelector('input[name="le-sh-choice"]:checked')?.value;
        if (choice === 'existing') {
          const raw = (modal.querySelector('#le-sm-url-input')?.value || '').trim();
          const id  = parseSpreadsheetId(raw);
          if (!id) {
            errEl.textContent   = 'Please enter a valid Google Sheets URL or spreadsheet ID.';
            errEl.style.display = '';
            return;
          }
          modal.remove();
          resolve({ choice: 'existing', spreadsheetId: id });
        } else {
          modal.remove();
          resolve({ choice: 'new' });
        }
      });

      // Keyboard shortcuts: Enter = confirm, Escape = cancel
      modal.addEventListener('keydown', e => {
        if (e.key === 'Enter')  modal.querySelector('.le-sm-confirm').click();
        if (e.key === 'Escape') dismiss(new Error('cancelled'));
      });
    });
  }

  function _injectSheetsModalStyles() {
    if (document.getElementById(SHEETS_MODAL_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id    = SHEETS_MODAL_STYLE_ID;
    style.textContent = `
      #${SHEETS_MODAL_ID} {
        position: fixed; inset: 0; z-index: 9999;
        display: flex; align-items: center; justify-content: center;
      }
      .le-sm-backdrop {
        position: absolute; inset: 0;
        background: rgba(0,0,0,.55);
        backdrop-filter: blur(2px);
        -webkit-backdrop-filter: blur(2px);
      }
      .le-sm-box {
        position: relative; z-index: 1;
        background: var(--surface, #1e1e2e);
        border: 1px solid var(--border, #3a3a4a);
        border-radius: 10px;
        padding: 20px 20px 16px;
        width: 312px; max-width: calc(100vw - 32px);
        box-shadow: 0 8px 32px rgba(0,0,0,.45);
        color: var(--text, #e0e0e0);
        font-family: inherit;
        outline: none;
      }
      .le-sm-title {
        font-size: 13px; font-weight: 600; letter-spacing: .01em;
        margin-bottom: 14px;
      }
      .le-sm-opts {
        display: flex; flex-direction: column; gap: 9px;
        margin-bottom: 14px;
      }
      .le-sm-opt {
        display: flex; align-items: center; gap: 8px;
        font-size: 12.5px; cursor: pointer;
        color: var(--text-dim, #9a9aaa);
      }
      .le-sm-opt input[type="radio"] {
        accent-color: var(--accent, #7c6af7);
        cursor: pointer; flex-shrink: 0;
      }
      .le-sm-url-wrap { margin-bottom: 10px; }
      .le-sm-url-input {
        width: 100%; box-sizing: border-box;
        background: var(--input-bg, #161622);
        border: 1px solid var(--border, #3a3a4a);
        border-radius: 6px;
        color: var(--text, #e0e0e0);
        font-size: 11.5px; padding: 7px 10px;
        outline: none; transition: border-color .15s;
      }
      .le-sm-url-input:focus { border-color: var(--accent, #7c6af7); }
      .le-sm-hint {
        font-size: 10.5px; color: var(--text-dim, #9a9aaa);
        margin-top: 5px; line-height: 1.4;
      }
      .le-sm-error {
        font-size: 11px; color: #f07070;
        background: rgba(240,80,80,.1);
        border-radius: 5px; padding: 5px 8px; margin-bottom: 10px;
      }
      .le-sm-actions {
        display: flex; gap: 8px; justify-content: flex-end; margin-top: 14px;
      }
      .le-sm-btn {
        padding: 6px 16px; border-radius: 6px;
        font-size: 12px; font-weight: 500; cursor: pointer;
        border: none; transition: opacity .15s; font-family: inherit;
      }
      .le-sm-btn:hover { opacity: .82; }
      .le-sm-cancel  {
        background: var(--btn-secondary, #2a2a3a);
        color: var(--text-dim, #9a9aaa);
      }
      .le-sm-confirm {
        background: var(--accent, #7c6af7); color: #fff;
      }
    `;
    document.head.appendChild(style);
  }


  // ───────────────────────────────────────────────────────
  // GOOGLE SHEETS PREVIEW  (Free — no OAuth)
  // ───────────────────────────────────────────────────────

  /**
   * Show a read-only preview of how a Sheets export would look.
   * Does not call Google APIs — upgrade CTA only.
   *
   * @param {object[]} emailContacts
   * @param {object[]} phoneContacts
   * @param {object}   callbacks
   * @param {Function} [callbacks.onUpgrade]  User tapped Upgrade
   */
  function showSheetsPreviewModal(emailContacts, phoneContacts, { onUpgrade } = {}) {
    document.getElementById(SHEETS_PREVIEW_MODAL_ID)?.remove();

    const dataRows   = buildRows(emailContacts, phoneContacts);
    const preview    = dataRows.slice(0, SHEETS_PREVIEW_ROW_CAP);
    const total      = dataRows.length;
    const previewCols = ['Business', 'Email/s', 'Phone/s'];

    const headerCells = previewCols.map(h =>
      `<th>${h}</th>`
    ).join('');

    const bodyRows = preview.length
      ? preview.map(row => {
          const cells = [
            row[1] || extractCompany(row[2]) || '—',
            row[3] || '—',
            row[5] || '—',
          ];
          return `<tr>${cells.map(c =>
            `<td>${String(c).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</td>`
          ).join('')}</tr>`;
        }).join('')
      : `<tr><td colspan="3" class="le-sp-empty">No contacts to preview</td></tr>`;

    const modal = document.createElement('div');
    modal.id    = SHEETS_PREVIEW_MODAL_ID;
    modal.innerHTML = `
      <div class="le-sp-backdrop"></div>
      <div class="le-sp-box" role="dialog" aria-modal="true"
           aria-label="Google Sheets preview" tabindex="-1">
        <div class="le-sp-title">Google Sheets export</div>
        <p class="le-sp-sub">
          Preview only on the Free plan. Upgrade to push contacts to Google Sheets with one click.
        </p>
        <div class="le-sp-table-wrap">
          <table class="le-sp-table">
            <thead><tr>${headerCells}</tr></thead>
            <tbody>${bodyRows}</tbody>
          </table>
          <div class="le-sp-lock">
            <div class="le-sp-lock-icon" aria-hidden="true">🔒</div>
            <div class="le-sp-lock-title">PRO feature</div>
            <div class="le-sp-lock-desc">
              ${total > 0
                ? `${total.toLocaleString()} contact${total !== 1 ? 's' : ''} ready — unlock real export`
                : 'Upgrade to export to Sheets'}
            </div>
          </div>
        </div>
        <div class="le-sp-actions">
          <button class="le-sp-btn le-sp-close" type="button">Close</button>
          <button class="le-sp-btn le-sp-upgrade" type="button">Upgrade to PRO</button>
        </div>
      </div>
    `;

    _injectSheetsPreviewStyles();
    document.body.appendChild(modal);
    modal.querySelector('.le-sp-box').focus();

    function dismiss() { modal.remove(); }

    modal.querySelector('.le-sp-backdrop').addEventListener('click', dismiss);
    modal.querySelector('.le-sp-close').addEventListener('click', dismiss);
    modal.querySelector('.le-sp-upgrade').addEventListener('click', () => {
      dismiss();
      onUpgrade?.();
    });

    modal.addEventListener('keydown', e => {
      if (e.key === 'Escape') dismiss();
    });
  }

  function _injectSheetsPreviewStyles() {
    if (document.getElementById(SHEETS_PREVIEW_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id    = SHEETS_PREVIEW_STYLE_ID;
    style.textContent = `
      #${SHEETS_PREVIEW_MODAL_ID} {
        position: fixed; inset: 0; z-index: 10000;
        display: flex; align-items: center; justify-content: center;
      }
      .le-sp-backdrop {
        position: absolute; inset: 0;
        background: rgba(0,0,0,.55);
        backdrop-filter: blur(2px);
        -webkit-backdrop-filter: blur(2px);
      }
      .le-sp-box {
        position: relative; z-index: 1;
        background: var(--surface, #1e1e2e);
        border: 1px solid var(--border, #3a3a4a);
        border-radius: 10px;
        padding: 18px 18px 14px;
        width: 340px; max-width: calc(100vw - 32px);
        box-shadow: 0 8px 32px rgba(0,0,0,.45);
        color: var(--text, #e0e0e0);
        font-family: inherit;
        outline: none;
      }
      .le-sp-title { font-size: 13px; font-weight: 600; margin-bottom: 6px; }
      .le-sp-sub {
        font-size: 11.5px; color: var(--text-dim, #9a9aaa);
        line-height: 1.45; margin-bottom: 12px;
      }
      .le-sp-table-wrap {
        position: relative; border-radius: 8px; overflow: hidden;
        border: 1px solid var(--border, #3a3a4a);
        margin-bottom: 14px;
      }
      .le-sp-table {
        width: 100%; border-collapse: collapse;
        font-size: 10.5px;
        filter: blur(3px);
        user-select: none; pointer-events: none;
      }
      .le-sp-table th, .le-sp-table td {
        padding: 6px 8px; text-align: left;
        border-bottom: 1px solid var(--border, #3a3a4a);
        max-width: 100px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      }
      .le-sp-table th {
        background: var(--surface2, #252535);
        color: var(--text-dim, #9a9aaa); font-weight: 600;
      }
      .le-sp-empty { text-align: center; color: var(--text-dim, #9a9aaa); padding: 16px; }
      .le-sp-lock {
        position: absolute; inset: 0;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        background: rgba(0,0,0,.35);
        text-align: center; padding: 12px;
      }
      .le-sp-lock-icon { font-size: 22px; margin-bottom: 6px; }
      .le-sp-lock-title { font-size: 12px; font-weight: 600; }
      .le-sp-lock-desc { font-size: 10.5px; color: var(--text-dim, #9a9aaa); margin-top: 4px; max-width: 220px; }
      .le-sp-actions { display: flex; gap: 8px; justify-content: flex-end; }
      .le-sp-btn {
        padding: 6px 14px; border-radius: 6px;
        font-size: 12px; font-weight: 500; cursor: pointer;
        border: none; font-family: inherit;
      }
      .le-sp-close {
        background: var(--btn-secondary, #2a2a3a);
        color: var(--text-dim, #9a9aaa);
      }
      .le-sp-upgrade { background: var(--accent, #7c6af7); color: #fff; }
    `;
    document.head.appendChild(style);
  }


  // ───────────────────────────────────────────────────────
  // GOOGLE SHEETS EXPORT  (public)
  // ───────────────────────────────────────────────────────

  /**
   * Full Google Sheets export flow:
   *   1. Show choice modal (new sheet / existing sheet)
   *   2. Acquire OAuth token via chrome.identity (one-time login)
   *   3. Create spreadsheet  OR  append to existing spreadsheet
   *   4. Call onSuccess(sheetUrl)
   *
   * @param {object[]} emailContacts
   * @param {object[]} phoneContacts
   * @param {object}   callbacks
   * @param {Function} callbacks.onSuccess   (sheetUrl: string) => void
   * @param {Function} callbacks.onError     (message: string)  => void
   * @param {Function} [callbacks.onStatus]  (message: string)  => void  (progress)
   */
  async function exportSheets(emailContacts, phoneContacts, { onSuccess, onError, onStatus } = {}) {

    // ── 1. Let user choose destination ───────────────────
    let choice, spreadsheetId;
    try {
      const result = await showSheetsChoiceModal();
      choice        = result.choice;
      spreadsheetId = result.spreadsheetId;
    } catch (err) {
      if (err.message === 'cancelled') return; // silent dismiss
      onError?.(err.message);
      return;
    }

    // ── 2. OAuth ─────────────────────────────────────────
    onStatus?.('Signing in to Google…');
    let token;
    try {
      token = await getOAuthToken(true);
    } catch (err) {
      onError?.('Google sign-in failed. ' + err.message);
      return;
    }

    // ── 3. Build rows ────────────────────────────────────
    const dataRows = buildRows(emailContacts, phoneContacts);
    if (!dataRows.length) {
      onError?.('No contacts to export.');
      return;
    }
    const allRows = [CSV_HEADERS, ...dataRows];

    // ── 4. Create or append ──────────────────────────────
    let sheetUrl;
    try {
      if (choice === 'new') {
        onStatus?.('Creating spreadsheet…');
        sheetUrl = await createNewSheet(token, allRows);
      } else {
        onStatus?.('Appending to spreadsheet…');
        await appendToSheet(token, spreadsheetId, allRows);
        sheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
      }
    } catch (err) {
      if (err.status === 401) {
        // Expire the stale token so next attempt prompts re-auth
        await refreshToken(token).catch(() => {});
        onError?.('Session expired — please try exporting again.');
      } else {
        onError?.(err.message || 'Google Sheets export failed.');
      }
      return;
    }

    onSuccess?.(sheetUrl);
  }


  // ───────────────────────────────────────────────────────
  // PARTIAL EXPORT BUTTON MANAGER  (public)
  // ───────────────────────────────────────────────────────

  /**
   * Inject an "Export progress so far" button into `container`.
   *
   * Clicking the button calls exportPartialCsv() using whatever
   * contacts getContacts() returns at that moment, so it always
   * exports the current in-progress snapshot.
   *
   * Call removePartialExportButton() when bulk processing completes —
   * the button automatically disappears.
   *
   * @param {HTMLElement} container     Where to append the button
   * @param {Function}    getContacts   () → { emailContacts, phoneContacts }
   * @param {Function}    [onExported]  Optional: called with count after export fires
   */
  function showPartialExportButton(container, getContacts, onExported) {
    removePartialExportButton(); // prevent duplicates

    const btn       = document.createElement('button');
    btn.id          = PARTIAL_BTN_ID;
    btn.className   = 'le-partial-btn';
    btn.textContent = 'Export progress so far';
    btn.type        = 'button';

    _injectPartialBtnStyles();
    container.appendChild(btn);

    btn.addEventListener('click', () => {
      const { emailContacts = [], phoneContacts = [] } = getContacts();
      if (!emailContacts.length) return;
      exportPartialCsv(emailContacts, phoneContacts);
      onExported?.(emailContacts.length);
    });
  }

  /** Remove the partial-export button (safe to call even if it was never added). */
  function removePartialExportButton() {
    document.getElementById(PARTIAL_BTN_ID)?.remove();
  }

  function _injectPartialBtnStyles() {
    if (document.getElementById(PARTIAL_BTN_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id    = PARTIAL_BTN_STYLE_ID;
    style.textContent = `
      #${PARTIAL_BTN_ID} {
        display: inline-flex; align-items: center; gap: 6px;
        padding: 5px 12px;
        background: var(--btn-secondary, #2a2a3a);
        border: 1px solid var(--border, #3a3a4a);
        border-radius: 6px;
        color: var(--text-dim, #9a9aaa);
        font-size: 11px; font-weight: 500; font-family: inherit;
        cursor: pointer;
        transition: background .15s, color .15s, border-color .15s;
        margin-top: 8px;
      }
      #${PARTIAL_BTN_ID}:hover {
        background: var(--accent, #7c6af7);
        border-color: var(--accent, #7c6af7);
        color: #fff;
      }
      #${PARTIAL_BTN_ID}::before {
        /* Download arrow icon (inline SVG as data URI) */
        content: '';
        display: inline-block; flex-shrink: 0;
        width: 10px; height: 10px;
        background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%239a9aaa' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4'/%3E%3Cpolyline points='7 10 12 15 17 10'/%3E%3Cline x1='12' y1='15' x2='12' y2='3'/%3E%3C/svg%3E")
          no-repeat center / contain;
      }
    `;
    document.head.appendChild(style);
  }


  // ───────────────────────────────────────────────────────
  // HUBSPOT CRM CSV EXPORT  (item 9)
  // Columns match HubSpot's default contact import format.
  // ───────────────────────────────────────────────────────

  const HUBSPOT_HEADERS = [
    'First Name', 'Last Name', 'Email Address', 'Phone Number',
    'Company Name', 'Website URL', 'LinkedIn URL', 'Twitter URL',
    'Lead Source', 'Notes',
  ];

  function _hostnameForMap(url) {
    try { return new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch (_) { return url || ''; }
  }

  function exportHubspotCsv(emailContacts, phoneContacts, filename) {
    // Build phone lookup keyed by hostname
    const phoneMap = new Map();
    (phoneContacts || []).forEach(p => {
      const h = _hostnameForMap(p.sourceUrl);
      if (h && !phoneMap.has(h)) phoneMap.set(h, p.phone);
    });

    const rows = (emailContacts || []).map(c => {
      const nameParts = (c.personName || '').trim().split(/\s+/);
      const firstName = nameParts[0] || '';
      const lastName  = nameParts.slice(1).join(' ') || '';
      const phone     = phoneMap.get(_hostnameForMap(c.sourceUrl)) || '';
      const socials   = c.socialLinks || [];
      const linkedin  = socials.find(s => s.platform === 'LinkedIn')?.url  || '';
      const twitter   = socials.find(s => /twitter|x\.com/i.test(s.platform))?.url || '';

      return [
        firstName,
        lastName,
        c.email,
        phone,
        c.businessName || extractCompany(c.sourceUrl),
        c.sourceUrl || '',
        linkedin,
        twitter,
        'Lead Excavator',
        '',
      ];
    });

    const csv = [HUBSPOT_HEADERS, ...rows]
      .map(row => row.map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(','))
      .join('\r\n');

    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = filename || `leads_hubspot_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }


  // ───────────────────────────────────────────────────────
  // PUBLIC API
  // ───────────────────────────────────────────────────────

  window.Exporter = {
    // ── Core exports ──────────────────────────────────────
    exportCsv,
    exportPartialCsv,
    exportSheets,
    showSheetsPreviewModal,
    exportHubspotCsv,

    // ── Partial bulk button lifecycle ─────────────────────
    showPartialExportButton,
    removePartialExportButton,

    // ── Utilities (exposed for testing / re-use) ──────────
    buildRows,
    buildRow,
    formatDate,
    extractCompany,
    mapVerificationStatus,
    mapFeedbackStatus,
    parseSpreadsheetId,
  };

})();

/* ═══════════════════════════════════════════════════════════
   SOCIAL PLATFORM ICONS  (shared by popup.js + history.js)
   getSocialPlatformIcon(platform, size?)
   → SVG string with brand color, or null for unknown platform
═══════════════════════════════════════════════════════════ */

window.getSocialPlatformIcon = function getSocialPlatformIcon(platform, size = 14) {
  const p = (platform || '').toLowerCase().replace(/[\s\-_.]/g, '');

  const ICONS = {
    facebook: {
      color: '#1877F2',
      svg: `<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" fill="#1877F2" stroke="none"/>`,
    },
    instagram: {
      color: '#E1306C',
      svg: `<rect x="2" y="2" width="20" height="20" rx="5" fill="none" stroke="#E1306C" stroke-width="2"/>
            <circle cx="12" cy="12" r="4" fill="none" stroke="#E1306C" stroke-width="2"/>
            <circle cx="17.5" cy="6.5" r="1.2" fill="#E1306C"/>`,
    },
    twitter: {
      color: '#1DA1F2',
      svg: `<path d="M23 3a10.9 10.9 0 0 1-3.14 1.53A4.48 4.48 0 0 0 12 8v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z" fill="#1DA1F2" stroke="none"/>`,
    },
    x: {
      color: '#000000',
      svg: `<path d="M17.75 3h3.5L13.5 10.64 22.5 21h-6.88l-5.37-6.83L4.25 21H.75l8.25-9.07L.5 3h7.06l4.84 6.19L17.75 3zm-1.22 16.15h1.94L7.56 4.97H5.49l11.04 14.18z" fill="#000000" stroke="none"/>`,
    },
    tiktok: {
      color: '#EE1D52',
      svg: `<path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V9.01a8.16 8.16 0 0 0 4.77 1.52V7.1a4.85 4.85 0 0 1-1.01-.41z" fill="#EE1D52" stroke="none"/>`,
    },
    whatsapp: {
      color: '#25D366',
      svg: `<path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z" fill="#25D366" stroke="none"/><path d="M12 2C6.48 2 2 6.48 2 12c0 1.85.5 3.58 1.37 5.07L2 22l5.07-1.35C8.45 21.51 10.17 22 12 22c5.52 0 10-4.48 10-10S17.52 2 12 2zm0 18c-1.7 0-3.29-.46-4.65-1.27l-.33-.2-3.02.8.82-2.96-.22-.35A7.93 7.93 0 0 1 4 12c0-4.41 3.59-8 8-8s8 3.59 8 8-3.59 8-8 8z" fill="#25D366" stroke="none"/>`,
    },
    linkedin: {
      color: '#0A66C2',
      svg: `<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" fill="#0A66C2" stroke="none"/><rect x="2" y="9" width="4" height="12" fill="#0A66C2"/><circle cx="4" cy="4" r="2" fill="#0A66C2"/>`,
    },
    youtube: {
      color: '#FF0000',
      svg: `<path d="M22.54 6.42a2.78 2.78 0 0 0-1.95-1.96C18.88 4 12 4 12 4s-6.88 0-8.59.46a2.78 2.78 0 0 0-1.95 1.96A29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58A2.78 2.78 0 0 0 3.41 19.6C5.12 20 12 20 12 20s6.88 0 8.59-.46a2.78 2.78 0 0 0 1.95-1.95A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58z" fill="#FF0000" stroke="none"/><polygon points="9.75 15.02 15.5 12 9.75 8.98 9.75 15.02" fill="#fff"/>`,
    },
    pinterest: {
      color: '#E60023',
      svg: `<path d="M12 2C6.48 2 2 6.48 2 12c0 4.24 2.65 7.86 6.39 9.29-.09-.78-.17-1.98.04-2.83.19-.77 1.28-5.43 1.28-5.43s-.33-.65-.33-1.62c0-1.52.88-2.65 1.97-2.65.93 0 1.38.7 1.38 1.54 0 .94-.6 2.34-.91 3.64-.26 1.09.54 1.97 1.6 1.97 1.92 0 3.4-2.02 3.4-4.94 0-2.58-1.86-4.39-4.51-4.39-3.07 0-4.87 2.3-4.87 4.68 0 .93.36 1.92.8 2.46.09.11.1.2.07.31-.08.33-.26 1.09-.3 1.24-.05.2-.16.24-.37.14-1.39-.65-2.26-2.68-2.26-4.32 0-3.51 2.55-6.74 7.36-6.74 3.86 0 6.86 2.75 6.86 6.42 0 3.83-2.41 6.9-5.76 6.9-1.13 0-2.19-.59-2.55-1.28l-.69 2.59c-.25.97-.93 2.18-1.39 2.92.05.01.1.02.15.03A10 10 0 0 0 22 12c0-5.52-4.48-10-10-10z" fill="#E60023" stroke="none"/>`,
    },
    snapchat: {
      color: '#FFFC00',
      svg: `<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.69 13.28c-.14.23-.68.39-1.61.49-.05.11-.1.23-.16.37-.2.47-.54.71-.94.71-.19 0-.39-.05-.62-.14-.31-.13-.63-.19-.95-.19-.33 0-.64.07-.95.19-.23.09-.43.14-.62.14-.4 0-.74-.24-.94-.71-.06-.14-.11-.26-.16-.37-.93-.1-1.47-.26-1.61-.49a.32.32 0 0 1 .02-.36c.48-.48 1.03-1.26 1.25-2.02.02-.07.03-.14.02-.2-.06-.28-.18-.5-.3-.71-.13-.22-.24-.44-.24-.69 0-.39.26-.66.62-.66.08 0 .16.01.24.04V9.3c0-1.53 1.24-2.77 2.77-2.77s2.77 1.24 2.77 2.77v1.37c.08-.03.16-.04.24-.04.36 0 .62.27.62.66 0 .25-.11.47-.24.69-.12.21-.24.43-.3.71-.01.07 0 .13.02.2.22.76.77 1.54 1.25 2.02a.32.32 0 0 1 .02.36z" fill="#FFFC00" stroke="#ccc" stroke-width="0.5"/>`,
    },
    telegram: {
      color: '#2AABEE',
      svg: `<path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8l-1.68 7.93c-.12.57-.46.71-.93.44l-2.59-1.91-1.25 1.2c-.14.14-.26.26-.52.26l.18-2.62 4.72-4.27c.21-.18-.04-.28-.32-.1L7.87 14.3l-2.56-.8c-.56-.17-.57-.56.12-.83l10-3.86c.46-.17.87.11.71.99z" fill="#2AABEE" stroke="none"/>`,
    },
    github: {
      color: '#24292e',
      svg: `<path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" fill="#24292e" stroke="none"/>`,
    },
  };

  // Match key: check if platform string contains the keyword
  const matchedKey = Object.keys(ICONS).find(k => p.includes(k));
  if (!matchedKey) return null;

  const icon = ICONS[matchedKey];
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" style="flex-shrink:0;display:inline-block;vertical-align:middle">${icon.svg}</svg>`;
};
