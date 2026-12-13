// ===== AGY_4IN1_PET_HUD_BEGIN =====
(function () {
  try {
    if (typeof window === 'undefined' || window !== window.top) return;
    if (window.__AGY_4IN1_PET_HUD_MOUNTED__) return;
    const electron = require('electron');
    const ipcRenderer = electron && electron.ipcRenderer;
    if (!ipcRenderer) return;
    window.__AGY_4IN1_PET_HUD_MOUNTED__ = true;

    async function injectPetWidget(attempt) {
      if (document.getElementById('agy-4in1-pet-widget-script')) return;
      try {
        const res = await ipcRenderer.invoke('agy-4in1-pet:get-server-url');
        if (!res || !res.ok || !res.baseUrl) {
          if (attempt < 10) setTimeout(() => injectPetWidget(attempt + 1), 800);
          return;
        }
        const script = document.createElement('script');
        script.id = 'agy-4in1-pet-widget-script';
        script.src = `${res.baseUrl}/dsh-xiaoke/widget.js`;
        script.async = true;
        (document.head || document.documentElement).appendChild(script);
      } catch {
        if (attempt < 10) setTimeout(() => injectPetWidget(attempt + 1), 1000);
      }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => setTimeout(() => injectPetWidget(0), 600), { once: true });
    } else {
      setTimeout(() => injectPetWidget(0), 600);
    }
  } catch (err) {
    try { console.error('[antigravity-4in1-pet] preload error:', err); } catch {}
  }
})();
// ===== AGY_4IN1_PET_HUD_END =====
