import { beforeAll, describe, expect, it } from 'vitest';

describe('popup modules bundle runtime', () => {
  beforeAll(async () => {
    await import('./setup/load-popup-bundle.js');
  });

  it('exports core window modules', () => {
    expect(window.Scan).toBeDefined();
    expect(window.Gmaps).toBeDefined();
    expect(window.Account).toBeDefined();
    expect(window.QuotaUX).toBeDefined();
    expect(window.ExportUI).toBeDefined();
  });

  it('QuotaUX.init runs quota inits without throwing', () => {
    window.CsvBulk = window.CsvBulk || { initQuota: () => {}, initResumeBanner: () => {} };
    window.Scan = window.Scan || { initQuota: () => {}, init: () => {}, setIcpKeywords: () => {}, indexHistoryHosts: () => {} };
    window.OutreachUI = window.OutreachUI || { initQuota: () => {}, init: () => {} };
    window.Gmaps = window.Gmaps || { initQuota: () => {} };

    expect(() => {
      window.QuotaUX.init(() => {
        window.CsvBulk.initQuota();
        window.Scan.initQuota();
        window.OutreachUI.initQuota();
        window.Gmaps.initQuota();
      });
    }).not.toThrow();
  });
});
