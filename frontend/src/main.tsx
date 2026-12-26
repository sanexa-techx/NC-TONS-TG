import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import { UIShowcase } from './pages/UIShowcase.js';
import { LanguageProvider } from './i18n/LanguageContext.js';
import './index.css';

// Initialize native Telegram Mini App viewport, safe areas, and theme chrome
function initTelegramMiniAppViewport() {
  const root = document.documentElement;
  const tg = (window as any).Telegram?.WebApp;

  const syncViewport = () => {
    const stableH = tg?.viewportStableHeight || tg?.viewportHeight || window.innerHeight;
    if (stableH && stableH > 0) {
      root.style.setProperty('--tma-viewport-height', `${Math.round(stableH)}px`);
    }
    const safeTop = (tg?.safeAreaInset?.top || 0) + (tg?.contentSafeAreaInset?.top || 0);
    const safeBottom = tg?.safeAreaInset?.bottom || 0;
    root.style.setProperty('--tma-safe-top', `${Math.max(0, Math.round(safeTop))}px`);
    root.style.setProperty('--tma-safe-bottom', `${Math.max(0, Math.round(safeBottom))}px`);
  };

  if (tg) {
    try { tg.ready(); } catch {}
    try { tg.expand(); } catch {}
    try { tg.disableVerticalSwipes?.(); } catch {}
    try { tg.setHeaderColor?.('#060911'); } catch {}
    try { tg.setBackgroundColor?.('#060911'); } catch {}
    try { tg.setBottomBarColor?.('#060911'); } catch {}
    try { tg.onEvent?.('viewportChanged', syncViewport); } catch {}
    try { tg.onEvent?.('safeAreaChanged', syncViewport); } catch {}
    try { tg.onEvent?.('contentSafeAreaChanged', syncViewport); } catch {}
  }

  syncViewport();
  window.addEventListener('resize', syncViewport);
}

initTelegramMiniAppViewport();
// Render UIShowcase when ?showcase=1 is in the URL (non-breaking)
const isShowcase = new URLSearchParams(window.location.search).get('showcase') === '1';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isShowcase ? <UIShowcase /> :<LanguageProvider> <App /></LanguageProvider>}
  </React.StrictMode>
);
