/* TRADEMIND : bandeau d'information sur les cookies. Seuls des cookies essentiels sont utilisés (session sécurisée) ;
   le choix « essentiel seulement » désactive aussi le compteur d'audience anonyme. */
(() => {
  'use strict'; const KEY = 'tm_consent_v1', d = document;
  try { if (localStorage.getItem(KEY)) return; } catch (e) {}
  const fr = () => !(d.documentElement.lang || 'fr').toLowerCase().startsWith('en');
  const T = (a, b) => (fr() ? a : b);
  const css = d.createElement('style'); css.textContent = '.tm-consent{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:9998;max-width:680px;margin:0 auto;display:flex;flex-wrap:wrap;gap:12px 16px;align-items:center;padding:14px 16px;border-radius:14px;background:#0A1338;color:#F4F6FF;border:1px solid #2E428A;font:500 13.5px/1.5 "Figtree","Inter",system-ui,sans-serif}.tm-consent p{margin:0;flex:1 1 280px}.tm-consent a{color:#3DDC97;text-decoration:underline}.tm-consent .row{display:flex;gap:8px;flex-wrap:wrap}.tm-consent button{font:700 12.5px system-ui,sans-serif;border-radius:10px;padding:9px 14px;cursor:pointer;border:1px solid #2E428A;background:transparent;color:#F4F6FF}.tm-consent button.ok{background:#3DDC97;border-color:#3DDC97;color:#0B1640}.tm-consent button:focus-visible{outline:2px solid #3DDC97;outline-offset:2px}';
  const box = d.createElement('div'); box.className = 'tm-consent'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', T('Information sur les cookies', 'Cookie information'));
  box.innerHTML = '<p></p><div class="row"><button type="button" data-v="essential"></button><button type="button" class="ok" data-v="all"></button></div>';
  const p = box.querySelector('p'); p.innerHTML = T('TradeMind utilise uniquement des cookies essentiels (session sécurisée) et un compteur de visites anonyme, sans cookie de suivi. ', 'TradeMind only uses essential cookies (secure session) and an anonymous visit counter with no tracking cookie. ') + '<a href="/legal.html#cookies"></a>'; p.querySelector('a').textContent = T('En savoir plus', 'Learn more');
  box.querySelector('[data-v=essential]').textContent = T('Essentiel seulement', 'Essential only'); box.querySelector('[data-v=all]').textContent = T('Compris', 'Got it');
  box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; try { localStorage.setItem(KEY, b.dataset.v); } catch (x) {} box.remove(); });
  const show = () => { d.head.appendChild(css); d.body.appendChild(box); };
  d.readyState === 'loading' ? d.addEventListener('DOMContentLoaded', () => setTimeout(show, 600)) : setTimeout(show, 600);
})();
