/* TRADEMIND Owner : bouton « Installer l'application » (le centre de mission s'installe comme une application, plein écran). */
(() => {
  'use strict'; const d = document; let ev = null;
  const fr = () => !(d.documentElement.lang || 'fr').toLowerCase().startsWith('en');
  const bar = d.querySelector('.top-actions'); if (!bar) return;
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return;
  const b = d.createElement('button'); b.type = 'button'; b.className = 'of-cmd'; b.hidden = true; b.textContent = fr() ? 'Installer l’application' : 'Install the app'; bar.prepend(b);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; b.hidden = false; });
  b.addEventListener('click', async () => { if (!ev) return; ev.prompt(); try { await ev.userChoice; } catch (e) {} ev = null; b.hidden = true; });
  addEventListener('appinstalled', () => { b.hidden = true; });
})();
