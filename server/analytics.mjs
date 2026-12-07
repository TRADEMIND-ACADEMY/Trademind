// Mesure d'audience anonyme : compteur de pages vues par jour. Aucun cookie, aucune adresse IP, aucun identifiant conservé.
// Désactivée si le navigateur envoie « Ne pas suivre » (DNT) ou « Global Privacy Control », et pour les robots.
const KNOWN = new Set(["/", "/legal.html", "/app"]);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|curl|wget|python|node-fetch|axios|undici/i;
export function createAnalytics(h) {
  const { readConfig, writeConfig, limitHit, clientIp, body } = h;
  let pending = {}, timer = null;
  const day = (d = new Date()) => d.toISOString().slice(0, 10);
  const flush = () => {
    timer = null; const p = pending; pending = {}; if (!Object.keys(p).length) return;
    const cfg = readConfig(); const a = cfg.analytics || { days: {} };
    for (const [d, paths] of Object.entries(p)) { const rec = a.days[d] || { hits: 0, paths: {} }; for (const [k, n] of Object.entries(paths)) { rec.hits += n; rec.paths[k] = (rec.paths[k] || 0) + n; } a.days[d] = rec; }
    const keys = Object.keys(a.days).sort(); while (keys.length > 60) delete a.days[keys.shift()];
    writeConfig({ ...cfg, analytics: a });
  };
  const summary = () => {
    flush(); const days = (readConfig().analytics || { days: {} }).days; const out = [];
    for (let i = 13; i >= 0; i--) { const d = day(new Date(Date.now() - i * 86400000)); out.push({ date: d, hits: days[d]?.hits || 0 }); }
    const byPath = {}; for (const o of out) for (const [k, n] of Object.entries(days[o.date]?.paths || {})) byPath[k] = (byPath[k] || 0) + n;
    return { anonymous: true, days: out, total: out.reduce((s, x) => s + x.hits, 0), byPath };
  };
  async function handle(route, req, res) {
    if (route !== "/api/analytics/hit" || req.method !== "POST") return false;
    const quiet = () => { res.writeHead(204, { "cache-control": "no-store" }); res.end(); return true; };
    if (req.headers.dnt === "1" || req.headers["sec-gpc"] === "1" || BOT.test(String(req.headers["user-agent"] || ""))) return quiet();
    if (!limitHit("analytics:ip", clientIp(req), 120, 600000).ok) return quiet();
    let input = {}; try { input = await body(req); } catch { return quiet(); }
    let p = String(input.path || "/").split("?")[0].split("#")[0]; if (!/^\/[A-Za-z0-9._\-\/]{0,80}$/.test(p)) return quiet();
    if (p === "/index.html") p = "/"; if (p.length > 1) p = p.replace(/\/+$/, ""); if (!KNOWN.has(p)) p = "/autre";
    const d = day(); pending[d] = pending[d] || {}; pending[d][p] = (pending[d][p] || 0) + 1;
    if (!timer) { timer = setTimeout(flush, 15000); timer.unref && timer.unref(); }
    return quiet();
  }
  return { handle, summary, flush };
}
