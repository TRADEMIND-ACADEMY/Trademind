/* TRADEMIND Owner : centre de mission. Lit uniquement les routes Owner existantes (aucune écriture, aucune donnée inventée).
   Si une lecture échoue, l'ancienne vue d'ensemble reste affichée. Ctrl/⌘ + K : palette de navigation. */
(() => {
  'use strict';
  const d = document, view = d.getElementById('view-overview'); if (!view) return;
  const fr = () => !(d.documentElement.lang || 'fr').startsWith('en');
  const t = (a, b) => (fr() ? a : b);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const get = async p => { const r = await fetch(p, { credentials: 'same-origin', headers: { accept: 'application/json' } }); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
  const num = n => Number(n || 0).toLocaleString(fr() ? 'fr-FR' : 'en-US');
  const usd = n => (fr() ? '' : '$') + Number(n || 0).toLocaleString(fr() ? 'fr-FR' : 'en-US', { maximumFractionDigits: 0 }) + (fr() ? ' $' : '');
  const DAYS = 14, DAY = 86400000;
  const dayKey = ts => { const x = new Date(ts); return isNaN(x) ? null : new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
  const lastDays = () => { const o = new Date(); const b = new Date(o.getFullYear(), o.getMonth(), o.getDate()).getTime(); return Array.from({ length: DAYS }, (_, i) => b - (DAYS - 1 - i) * DAY); };
  const ago = ts => { const s = Math.max(0, (Date.now() - new Date(ts).getTime()) / 1000); if (isNaN(s)) return '';
    if (s < 60) return t('à l’instant', 'just now'); if (s < 3600) return Math.floor(s / 60) + ' min'; if (s < 86400) return Math.floor(s / 3600) + ' h'; return Math.floor(s / 86400) + (fr() ? ' j' : ' d'); };

  /* ---------- graphiques ---------- */
  const spark = (vals, w = 160, h = 44) => {
    const mx = Math.max(1, ...vals), st = vals.length > 1 ? w / (vals.length - 1) : w;
    const pts = vals.map((v, i) => [i * st, h - 4 - (v / mx) * (h - 10)]);
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="M${pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L')}" class="tm-draw of-spark" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
  };
  const bars = (days, a, b) => {
    const mx = Math.max(1, ...a, ...b), W = 640, H = 190, bw = W / days.length;
    return `<svg viewBox="0 0 ${W} ${H + 22}" class="of-bars" role="img" aria-label="${esc(t('Activité sur 14 jours', 'Activity over 14 days'))}">
      ${[0.25, 0.5, 0.75, 1].map(f => `<line x1="0" x2="${W}" y1="${H - f * (H - 14)}" y2="${H - f * (H - 14)}" class="of-gl"/>`).join('')}
      ${days.map((dk, i) => { const x = i * bw, ha = (a[i] / mx) * (H - 14), hb = (b[i] / mx) * (H - 14); const lbl = new Date(dk).toLocaleDateString(fr() ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'short' });
        return `<g style="--i:${i}"><title>${esc(lbl)}: ${a[i]} ${esc(t('connexions', 'logins'))}, ${b[i]} ${esc(t('inscriptions', 'signups'))}</title>
        <rect class="of-b1" x="${x + bw * .14}" y="${H - ha}" width="${bw * .34}" height="${Math.max(ha, 1.5)}" rx="3"/><rect class="of-b2" x="${x + bw * .52}" y="${H - hb}" width="${bw * .34}" height="${Math.max(hb, 1.5)}" rx="3"/>
        ${i % 2 === 0 ? `<text x="${x + bw / 2}" y="${H + 16}" text-anchor="middle">${new Date(dk).getDate()}</text>` : ''}</g>`; }).join('')}</svg>`;
  };
  const PCOL = { FOUNDATION: '#8591BC', ASCEND: '#2FBF82', APEX: '#3DDC97', SOVEREIGN: '#F2B04A' };
  const donut = plans => {
    const ent = Object.entries(plans).filter(([, v]) => v > 0), tot = ent.reduce((s, [, v]) => s + v, 0), R = 54, C = 2 * Math.PI * R; let off = 0;
    const segs = tot ? ent.map(([k, v]) => { const len = (v / tot) * C, s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${PCOL[k] || '#8591BC'}" stroke-width="14" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)" class="of-seg"/>`; off += len; return s; }).join('')
      : `<circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--tm-line-strong)" stroke-width="14" stroke-dasharray="3 9"/>`;
    return `<svg viewBox="0 0 140 140" class="of-donut" role="img" aria-label="${esc(t('Répartition des plans', 'Plan distribution'))}"><circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--tm-line)" stroke-width="14"/>${segs}
      <text x="70" y="68" text-anchor="middle" class="of-dn">${tot}</text><text x="70" y="86" text-anchor="middle" class="of-dl">${esc(t('COMPTES', 'ACCOUNTS'))}</text></svg>`;
  };

  /* ---------- libellés ---------- */
  const EV = { signup: [t('Nouvelle inscription', 'New signup'), 'ok'], login_success: [t('Connexion', 'Sign-in'), 'n'], owner_login: [t('Connexion Owner', 'Owner sign-in'), 'a'], logout: [t('Déconnexion', 'Sign-out'), 'n'] };
  const evInfo = e => { const k = String(e.event || ''); if (EV[k]) return EV[k]; const bad = /denied|failed|locked|invalid|refus/i.test(k + ' ' + (e.result || '')); const pay = /payment|order|membership|plan/i.test(k);
    return [k.replace(/_/g, ' ').toLowerCase().replace(/^./, c => c.toUpperCase()), bad ? 'bad' : pay ? 'a' : 'n']; };
  const lvl = s => /^(OPERATIONAL|OK|READY|ACTIVE|INITIALIZED|CONFIGURED)/i.test(s) ? 'ok' : /FAIL|ERROR|DOWN|DEGRADED|UNAVAILABLE|OUTAGE/i.test(s) ? 'bad' : 'idle';
  const SVC = { api: 'API', authentication: t('Authentification', 'Authentication'), data: t('Données', 'Data'), payments: t('Paiements', 'Payments'), email: t('E-mail', 'Email'), dan: 'DAN', danAI: t('DAN (IA)', 'DAN (AI)'), notifications: 'Notifications', adminSecret: t('Secret admin', 'Admin secret'), ownerEmail: t('E-mail Owner', 'Owner email'), paymentWebhook: t('Webhook de paiement', 'Payment webhook'), ownerSetup: t('Initialisation Owner', 'Owner setup') };

  /* ---------- rendu ---------- */
  const render = ({ ov, hl, ac, pay, ses }) => {
    const days = lastDays(), ev = (ac.events || []).slice().sort((x, y) => new Date(y.timestamp) - new Date(x.timestamp));
    const logins = days.map(k => ev.filter(e => /login_success|owner_login/.test(e.event) && dayKey(e.timestamp) === k).length);
    const signups = days.map(k => ev.filter(e => e.event === 'signup' && dayKey(e.timestamp) === k).length);
    const s = ov.summary || {}, rev = pay.revenue || ov.revenue || {}, cnt = pay.counts || {}, plans = ov.plans || {};
    const tx = (pay.transactions || []).filter(x => /confirm/i.test(x.status || ''));
    const revDays = days.map(k => tx.filter(x => dayKey(x.confirmedAt || x.updatedAt || x.createdAt) === k).reduce((a, x) => a + Number(x.amountUsd ?? x.amount ?? x.usd ?? 0), 0));
    const svcs = Object.entries(hl.services || {}).map(([k, v]) => ({ k, label: SVC[k] || k, status: v.status || '', detail: v.detail || '', lv: lvl(v.status || '') }));
    const bad = svcs.filter(x => x.lv === 'bad').length, idle = svcs.filter(x => x.lv === 'idle').length;
    const state = bad ? ['bad', t('ATTENTION REQUISE', 'ATTENTION REQUIRED')] : idle ? ['idle', t('NOMINAL · ' + idle + ' À CONFIGURER', 'NOMINAL · ' + idle + ' TO CONFIGURE')] : ['ok', t('TOUS SYSTÈMES NOMINAUX', 'ALL SYSTEMS NOMINAL')];
    const tile = (n, lab, val, sub, series, extra = '') => `<article class="of-tile of-hud" style="--n:${n}"><small>${lab}</small><strong data-count>${val}</strong><span class="of-sub">${sub}</span>${series ? `<div class="of-sp">${spark(series)}</div>` : ''}${extra}</article>`;
    const pipe = ['pending', 'confirmed', 'failed', 'refunded'], ptot = pipe.reduce((a, k) => a + (cnt[k] || 0), 0);
    const plabel = { pending: t('En attente', 'Pending'), confirmed: t('Confirmés', 'Confirmed'), failed: t('Échoués', 'Failed'), refunded: t('Remboursés', 'Refunded') };
    const legend = Object.entries(plans).map(([k, v]) => `<li><i style="background:${PCOL[k] || '#8591BC'}"></i><span>${esc(k)}</span><b>${v}</b></li>`).join('') || `<li class="of-empty">${esc(t('Aucun compte client pour l’instant', 'No customer accounts yet'))}</li>`;
    return `
    <header class="of-head"><div><p class="of-title">${esc(t('CENTRE DE MISSION', 'MISSION CONTROL'))}</p><h2>${esc(t('Vue d’ensemble en direct', 'Live overview'))}</h2></div>
      <div class="of-meta"><span class="of-clock" id="ofClock">--:--:-- UTC</span><span class="of-state of-${state[0]}"><i></i>${esc(state[1])}</span><button type="button" class="of-refresh" id="ofRefresh" aria-label="${esc(t('Actualiser', 'Refresh'))}"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg></button></div></header>
    <div class="of-scan" aria-hidden="true"></div>
    <section class="of-tiles">
      ${tile(1, esc(t('UTILISATEURS', 'USERS')), s.totalUsers ?? 0, esc((s.newUsers ?? 0) + ' ' + t('sur 30 jours', 'in 30 days')), ov.signupBars?.length ? ov.signupBars : signups)}
      ${tile(2, esc(t('SESSIONS ACTIVES', 'ACTIVE SESSIONS')), s.activeSessions ?? (ses.sessions || []).length, esc((s.logins ?? 0) + ' ' + t('connexions', 'sign-ins')), logins)}
      ${tile(3, esc(t('ABONNEMENTS', 'SUBSCRIPTIONS')), s.activeSubscriptions ?? 0, esc((s.expiringSubscriptions ?? 0) + ' ' + t('bientôt expirés', 'expiring soon')), null, `<div class="of-meter" aria-hidden="true"><i style="--w:${(s.activeSubscriptions || 0) + (s.expiredSubscriptions || 0) ? Math.round(100 * (s.activeSubscriptions || 0) / ((s.activeSubscriptions || 0) + (s.expiredSubscriptions || 0))) : 0}%"></i></div>`)}
      ${tile(4, esc(t('REVENUS CONFIRMÉS', 'CONFIRMED REVENUE')), esc(usd(rev.confirmedUsd)), esc((rev.confirmedCount ?? 0) + ' ' + t('paiements', 'payments') + ' · ' + (rev.pendingCount ?? 0) + ' ' + t('en attente', 'pending')), revDays)}
    </section>
    <section class="of-grid">
      <article class="of-panel of-hud of-w8"><header><span>01 · ${esc(t('ACTIVITÉ SUR 14 JOURS', 'ACTIVITY OVER 14 DAYS'))}</span><div class="of-key"><i class="k1"></i>${esc(t('Connexions', 'Sign-ins'))}<i class="k2"></i>${esc(t('Inscriptions', 'Signups'))}</div></header>${bars(days, logins, signups)}<p class="of-foot">${esc(t('D’après le journal d’activité du serveur.', 'From the server activity log.'))}</p></article>
      <article class="of-panel of-hud of-w4"><header><span>02 · ${esc(t('PLANS', 'PLANS'))}</span></header><div class="of-dwrap">${donut(plans)}<ul class="of-legend">${legend}</ul></div></article>
      <article class="of-panel of-hud of-w5"><header><span>03 · ${esc(t('SYSTÈMES', 'SYSTEMS'))}</span><b class="of-count">${svcs.length}</b></header>
        <ul class="of-svc">${svcs.map(x => `<li class="of-${x.lv}"><i></i><div><b>${esc(x.label)}</b><small>${esc(x.detail)}</small></div><em>${esc(x.status.replace(/_/g, ' '))}</em></li>`).join('') || `<li class="of-empty">${esc(t('Aucune donnée système', 'No system data'))}</li>`}</ul></article>
      <article class="of-panel of-hud of-w7"><header><span>04 · ${esc(t('FLUX EN DIRECT', 'LIVE FEED'))}</span><b class="of-count">${ev.length}</b></header>
        <ol class="of-feed">${ev.slice(0, 9).map(e => { const [lab, k] = evInfo(e); return `<li class="of-${k}"><i></i><div><b>${esc(lab)}</b><small>${esc(String(e.context || '').slice(0, 70))}</small></div><time>${esc(ago(e.timestamp))}</time></li>`; }).join('') || `<li class="of-empty">${esc(t('Aucun événement', 'No events'))}</li>`}</ol></article>
      <article class="of-panel of-hud of-w12"><header><span>05 · ${esc(t('FLUX DE PAIEMENT', 'PAYMENT FLOW'))}</span><b class="of-count">${ptot}</b></header>
        <div class="of-pipe">${pipe.map(k => `<div class="of-step of-p-${k}" style="--w:${ptot ? Math.max(8, (cnt[k] || 0) / ptot * 100) : 25}%"><span>${esc(plabel[k])}</span><b>${cnt[k] || 0}</b></div>`).join('')}</div>
        <p class="of-foot">${esc(pay.provider?.message || ov.paymentProvider?.message || '')}</p></article>
      ${(() => { const an = ov.analytics; if (!an) return ''; const top = Object.entries(an.byPath || {}).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([k, v]) => `<li><span>${esc(k === '/' ? t('Accueil', 'Home') : k === '/autre' ? t('Autres pages', 'Other pages') : k)}</span><b>${v}</b></li>`).join('') || `<li class="of-empty">${esc(t('Aucune visite comptée pour l’instant', 'No visits counted yet'))}</li>`;
        return `<article class="of-panel of-hud of-w12 of-audience"><header><span>06 · ${esc(t('AUDIENCE ANONYME', 'ANONYMOUS AUDIENCE'))}</span><b class="of-count">${an.total}</b></header><div class="of-dwrap"><div class="of-sp" style="height:70px">${spark(an.days.map(x => x.hits), 220, 70)}</div><ul class="of-legend">${top}</ul></div><p class="of-foot">${esc(t('Pages vues sur 14 jours. Sans cookie ni adresse IP conservée ; « Ne pas suivre » respecté.', 'Page views over 14 days. No cookie, no IP address stored; "Do Not Track" respected.'))}</p></article>`; })()}
    </section>`;
  };

  /* ---------- montage ---------- */
  let busy = false, host = null, tick = null;
  const clock = () => { const c = d.getElementById('ofClock'); if (c) c.textContent = new Date().toISOString().slice(11, 19) + ' UTC'; };
  const load = async () => {
    if (busy || !host || !host.isConnected) return; busy = true;
    try {
      const [ov, hl, ac, pay, ses] = await Promise.all([get('/api/owner/overview'), get('/api/owner/health'), get('/api/owner/activity'), get('/api/owner/payments'), get('/api/owner/sessions')]);
      host.innerHTML = render({ ov, hl, ac, pay, ses }); view.classList.add('of-on'); host.classList.add('in');
      const r = d.getElementById('ofRefresh'); if (r) r.addEventListener('click', () => { r.classList.add('spin'); load().finally(() => setTimeout(() => r.classList.remove('spin'), 600)); });
      clock();
    } catch (e) { view.classList.remove('of-on'); }
    finally { busy = false; }
  };
  const mount = () => {
    if (view.querySelector('#of-mission')) return;
    host = d.createElement('section'); host.id = 'of-mission'; host.setAttribute('aria-live', 'polite'); view.prepend(host); load();
  };
  new MutationObserver(() => { if (!view.querySelector('#of-mission')) mount(); }).observe(view, { childList: true });
  if (view.children.length) mount();
  clearInterval(tick); tick = setInterval(() => { clock(); }, 1000);
  setInterval(() => { if (!d.hidden && view.classList.contains('active')) load(); }, 30000);
  d.getElementById('ownerLang')?.addEventListener('click', () => setTimeout(load, 120));

  /* ---------- palette de navigation (Ctrl/⌘ + K) ---------- */
  const actions = d.querySelector('.top-actions'); if (!actions) return;
  const cmd = d.createElement('button'); cmd.type = 'button'; cmd.className = 'of-cmd'; cmd.setAttribute('aria-label', 'Command palette');
  cmd.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="6"/><path d="m20 20-4-4"/></svg><span></span><kbd>Ctrl K</kbd>';
  const paint = () => { cmd.querySelector('span').textContent = t('Aller à…', 'Jump to…'); }; paint(); actions.prepend(cmd);
  const pal = d.createElement('div'); pal.className = 'of-pal'; pal.setAttribute('role', 'dialog'); pal.setAttribute('aria-modal', 'true');
  pal.innerHTML = '<div class="of-pal-box"><input type="text" autocomplete="off" spellcheck="false" aria-label="Search"><div class="of-pal-list" role="listbox"></div><div class="of-pal-foot"><span>↑↓</span><span>⏎</span><span>Esc</span></div></div>'; d.body.appendChild(pal);
  const input = pal.querySelector('input'), list = pal.querySelector('.of-pal-list'); let items = [], sel = 0;
  const source = () => [...d.querySelectorAll('.owner-sidebar .nav-item')].map(b => ({ label: (b.querySelector('span') || b).textContent.trim(), icon: (b.querySelector('svg') || {}).outerHTML || '', el: b }));
  const draw = () => { const q = input.value.trim().toLowerCase(); items = source().filter(i => !q || i.label.toLowerCase().includes(q)); sel = Math.min(sel, Math.max(0, items.length - 1)); list.innerHTML = '';
    items.forEach((it, k) => { const b = d.createElement('button'); b.type = 'button'; b.className = k === sel ? 'sel' : ''; b.innerHTML = it.icon + '<span></span>'; b.lastChild.textContent = it.label; b.addEventListener('click', () => go(it)); list.appendChild(b); }); };
  const open = () => { input.placeholder = t('Aller à une section…', 'Jump to a section…'); input.value = ''; sel = 0; draw(); pal.classList.add('open'); setTimeout(() => input.focus(), 30); };
  const close = () => pal.classList.remove('open'); const go = it => { close(); it.el.click(); };
  cmd.addEventListener('click', open); pal.addEventListener('mousedown', e => { if (e.target === pal) close(); });
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', e => { if (e.key === 'Escape') close(); else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); draw(); } else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); } else if (e.key === 'Enter' && items[sel]) go(items[sel]); });
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.classList.contains('open') ? close() : open(); } });
})();
