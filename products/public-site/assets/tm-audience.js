/* TRADEMIND : compteur de visites anonyme (aucun cookie, aucun identifiant). Respecte « Ne pas suivre » et le choix « essentiel seulement ». */
(() => {
  'use strict';
  try { if (localStorage.getItem('tm_consent_v1') === 'essential') return; } catch (e) {}
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;
  let path = location.pathname.replace(/\/+$/, '') || '/'; if (path === '/index.html') path = '/';
  const body = JSON.stringify({ path });
  try { if (navigator.sendBeacon && navigator.sendBeacon('/api/analytics/hit', new Blob([body], { type: 'application/json' }))) return; } catch (e) {}
  try { fetch('/api/analytics/hit', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {}); } catch (e) {}
})();
