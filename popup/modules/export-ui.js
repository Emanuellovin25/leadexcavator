/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — popup/modules/export-ui.js
   Download modal, scan-page select-all, HubSpot/CSV/Sheets export
═══════════════════════════════════════════════════════════ */

'use strict';

window.ExportUI = (() => {
  const modalDownload = document.getElementById('modal-download');
  let _exportContactsOverride = null;
  let _allSelected = false;

  function openDownloadModal() {
    _storageGet(window.Subscription.STORAGE_KEYS, data => {
      refreshExportModalUI(window.Subscription.computeAccess(data).hasAccess);
      modalDownload.classList.add('open');
      modalDownload.style.display = '';
    });
  }

  function closeDownloadModal() {
    modalDownload.classList.remove('open');
    setTimeout(() => { modalDownload.style.display = 'none'; }, 200);
    _exportContactsOverride = null;
  }

  /** Update export modal copy for Free vs Unlimited (CSV cap, Sheets lock). */
  function refreshExportModalUI(unlimited) {
    const cfg = window.Config || {};
    const csvDesc = document.querySelector('#btn-dl-csv .modal-opt-desc');
    const sheetsDesc = document.querySelector('#btn-dl-sheets .modal-opt-desc');
    const sheetsBtn = document.getElementById('btn-dl-sheets');

    if (csvDesc) {
      csvDesc.textContent = unlimited
        ? 'Save a file to your computer'
        : (cfg.COPY_EXPORT_CSV_FREE || `Export up to ${cfg.FREE_CSV_EXPORT_LIMIT ?? 25} rows — sample your first leads`);
    }
    if (sheetsDesc) {
      sheetsDesc.textContent = unlimited
        ? 'Append to existing or create new'
        : (cfg.COPY_EXPORT_SHEETS_FREE || 'Preview only — PRO unlocks real Google Sheets export');
    }
    if (sheetsBtn) {
      sheetsBtn.classList.toggle('modal-opt-locked', !unlimited);
      sheetsBtn.setAttribute('aria-description', unlimited ? '' : 'PRO — build a lead pipeline with real Sheets export');
    }
  }

  function setExportOverride(contacts) {
    _exportContactsOverride = contacts;
  }

  function clearExportOverride() {
    _exportContactsOverride = null;
  }

  function openDownloadWithContacts(emailContacts, phoneContacts, noteText) {
    _exportContactsOverride = { emailContacts, phoneContacts };
    const note = document.getElementById('modal-count-note');
    if (note) {
      if (noteText) {
        note.textContent = noteText;
      } else {
        const ec = emailContacts.length;
        const pc = phoneContacts.length;
        note.textContent = `${ec} email${ec !== 1 ? 's' : ''}, ${pc} phone${pc !== 1 ? 's' : ''} ready to export`;
      }
    }
    openDownloadModal();
  }

  function _exportCapToast(capped, exported, total) {
    if (!capped) return;
    showToast(`Exported ${exported} of ${total} rows — PRO unlocks full export for your pipeline`);
  }

  function _incrementExportCount(count) {
    const n = Math.max(1, count || 1);
    _storageGet(['le_exports_count'], d => {
      _storageSet({ le_exports_count: (d.le_exports_count || 0) + n });
    });
  }

  function _runCappedFileExport(exportFn, label) {
    const override = _exportContactsOverride;
    closeDownloadModal();
    const raw = override || _collectContactsFromDOM();
    if (!raw.emailContacts.length) { showToast('No contacts to export'); return; }

    _storageGet(window.Subscription.STORAGE_KEYS, data => {
      const unlimited = window.Subscription.computeAccess(data).hasAccess;
      const capped = window.Subscription.capExportContacts(
        raw.emailContacts,
        raw.phoneContacts,
        unlimited
      );
      exportFn(capped.emailContacts, capped.phoneContacts);
      _incrementExportCount(capped.exported);
      if (capped.capped) {
        _exportCapToast(true, capped.exported, capped.total);
      } else {
        showToast(
          `${label} ${capped.exported} contact${capped.exported !== 1 ? 's' : ''}…`
        );
      }
    });
  }

  /** Update the scan-page selection count label and delete button visibility */
  function updateSelCount() {
    const selected = document.querySelectorAll('#cards-wrap .le-card.is-checked').length;
    const label = document.getElementById('sel-count-label');
    if (label) label.textContent = selected > 0 ? `${selected} selected` : '';
    const delBtn = document.getElementById('btn-delete-selected');
    if (delBtn) delBtn.classList.toggle('vis', selected > 0);
  }

  function resetSelectAllLabel() {
    _allSelected = false;
    const btn = document.getElementById('btn-select-all');
    if (btn) btn.textContent = 'Select All';
  }

  function _bindEvents() {
    document.getElementById('btn-download')?.addEventListener('click', openDownloadModal);
    document.getElementById('modal-close')?.addEventListener('click', closeDownloadModal);
    modalDownload?.addEventListener('click', e => {
      if (e.target === modalDownload) closeDownloadModal();
    });

    document.getElementById('btn-dl-hubspot')?.addEventListener('click', () => {
      _runCappedFileExport(
        (emails, phones) => window.Exporter.exportHubspotCsv(emails, phones),
        'Exporting'
      );
    });

    document.getElementById('btn-dl-csv')?.addEventListener('click', () => {
      _runCappedFileExport(
        (emails, phones) => window.Exporter.exportCsv(emails, phones),
        'Exporting'
      );
    });

    document.getElementById('btn-dl-sheets')?.addEventListener('click', () => {
      _storageGet(window.Subscription.STORAGE_KEYS, data => {
        const unlimited = window.Subscription.computeAccess(data).hasAccess;
        const override = _exportContactsOverride;
        closeDownloadModal();
        const { emailContacts, phoneContacts } = override || _collectContactsFromDOM();
        if (!emailContacts.length) { showToast('No contacts to export'); return; }

        if (!unlimited) {
          window.Exporter.showSheetsPreviewModal(emailContacts, phoneContacts, {
            onUpgrade: openStripeCheckout,
          });
          return;
        }

        window.Exporter.exportSheets(emailContacts, phoneContacts, {
          onStatus:  msg => showToast(msg),
          onError:   msg => {
            const isAuthErr = /auth|token|401|403|permission|sign.?in/i.test(msg);
            if (isAuthErr) {
              showErrorToast('Google connection lost — reconnect in Settings');
            } else {
              showErrorToast('Export failed — check your internet connection');
            }
          },
          onSuccess: url => {
            _incrementExportCount(emailContacts.length);
            showToast('Exported to Google Sheets!');
            if (typeof chrome !== 'undefined' && chrome.tabs) {
              chrome.tabs.create({ url });
            } else {
              window.open(url, '_blank');
            }
          },
        });
      });
    });

    document.getElementById('btn-select-all')?.addEventListener('click', () => {
      const cards = document.querySelectorAll('#cards-wrap .le-card');
      const allChecked = Array.from(cards).every(c => c.classList.contains('is-checked'));
      _allSelected = !allChecked;

      cards.forEach(card => {
        const chk = card.querySelector('.le-card-chk');
        if (chk) chk.classList.toggle('on', _allSelected);
        card.classList.toggle('is-checked', _allSelected);
      });

      const btn = document.getElementById('btn-select-all');
      if (btn) btn.textContent = _allSelected ? 'Deselect All' : 'Select All';

      updateSelCount();
    });
  }

  _bindEvents();

  return {
    openDownloadModal,
    closeDownloadModal,
    refreshExportModalUI,
    setExportOverride,
    clearExportOverride,
    openDownloadWithContacts,
    updateSelCount,
    resetSelectAllLabel,
  };
})();
