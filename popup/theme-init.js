'use strict';
try {
  var t = localStorage.getItem('le_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', t);
} catch(e) {}
