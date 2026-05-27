/* eslint-env node */
'use strict';

module.exports = {
  root: true,
  env: {
    browser: true,
    es2021: true,
    webextensions: true,
  },
  globals: {
    chrome: 'readonly',
    Config: 'readonly',
    LeadExporter: 'readonly',
    LeadStorage: 'readonly',
    LeadVerifier: 'readonly',
    Subscription: 'readonly',
    Deduplicator: 'readonly',
    DetectorEngine: 'readonly',
    OutreachBuilder: 'readonly',
    ContextualMessageBuilder: 'readonly',
    getSocialPlatformIcon: 'readonly',
    d3: 'readonly',
    Tesseract: 'readonly',
    supabase: 'readonly',
  },
  parserOptions: {
    ecmaVersion: 2021,
    sourceType: 'script',
  },
  ignorePatterns: [
    'node_modules/',
    'libs/',
    'graphify-out/',
    '**/*.min.js',
    '**/*.wasm.js',
  ],
  rules: {
    // Light baseline — no style wars on legacy code
    'no-undef': 'error',
    'no-unused-vars': [
      'warn',
      {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
      },
    ],
    'no-redeclare': 'warn',
    'no-unreachable': 'warn',
    'no-constant-condition': ['warn', { checkLoops: false }],
    eqeqeq: ['warn', 'smart'],
    'no-var': 'off',
    'prefer-const': ['warn', { destructuring: 'all' }],
    'no-console': 'off',
    'no-empty': ['warn', { allowEmptyCatch: true }],
    'no-prototype-builtins': 'off',
  },
  overrides: [
    {
      files: ['netlify/functions/**/*.js'],
      env: { node: true },
    },
  ],
};
