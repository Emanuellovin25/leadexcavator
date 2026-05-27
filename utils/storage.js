/* ═══════════════════════════════════════════════════════════
   LEAD EXCAVATOR — utils/storage.js
   Thin wrapper around chrome.storage.local with Promise API.
═══════════════════════════════════════════════════════════ */

'use strict';

window.Storage = (() => {

  function get(keys) {
    return new Promise(resolve => {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.get(keys, resolve);
      } else {
        const result = {};
        (Array.isArray(keys) ? keys : [keys]).forEach(k => {
          const v = localStorage.getItem(k);
          if (v !== null) {
            try { result[k] = JSON.parse(v); } catch (e) { localStorage.removeItem(k); }
          }
        });
        resolve(result);
      }
    });
  }

  function set(obj) {
    return new Promise((resolve, reject) => {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.set(obj, () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
          } else {
            resolve();
          }
        });
      } else {
        try {
          Object.entries(obj).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v)));
          resolve();
        } catch (e) {
          reject(e);
        }
      }
    });
  }

  function remove(keys) {
    return new Promise(resolve => {
      if (typeof chrome !== 'undefined' && chrome.storage?.local) {
        chrome.storage.local.remove(keys, resolve);
      } else {
        (Array.isArray(keys) ? keys : [keys]).forEach(k => localStorage.removeItem(k));
        resolve();
      }
    });
  }

  return { get, set, remove };
})();
