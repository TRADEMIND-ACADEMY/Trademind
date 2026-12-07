// Abonnements : quotas de chaque plan, activation, renouvellement, changement de plan, expiration. Serveur local isolé.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 6100 + Math.floor(Math.random() * 300), BASE = `http://127.0.0.1:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tm-sub-"));
const uid = () => crypto.randomBytes(4).toString("hex");
let pass = 0, fail = 0; const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(ok ? "  PASS " : "  FAIL ", n, ok ? "" : d); };
const server = spawn("node", ["server.mjs"], { cwd: root, env: { ...process.env, PORT: String(PORT), TM_DATA_DIR: dataDir, TM_ROOT: root, TM_TRUST_XFF: "1", OWNER_SETUP_TOKEN: "setup-token-test-12345678" }, stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`${BASE}/api/billing/catalog`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 150)); }
let n = 0, OC = ""; const ip = () => `10.6.${Math.floor(++n / 250)}.${n % 250 + 1}`;
const call = async (method, p, body, token, extra = {}) => { const owner = token === "owner-cookie"; const r = await fetch(BASE + p, { method, headers: owner ? { "content-type": "application/json", "x-forwarded-for": ip(), cookie: OC, ...extra } : { "content-type": "application/json", origin: "https://localhost", "x-tm-client": "mobile", "x-forwarded-for": ip(), ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra }, body: body === undefined ? undefined : JSON.stringify(body) }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, json: j }; };
const pw = "Tr4de-Mind-Test-2026", DAY = 86400000;
const usersFile = path.join(dataDir, "users.json");
const mkUser = async () => { const r = await call("POST", "/api/auth/register", { email: `u-${uid()}@example.com`, password: pw, confirmPassword: pw }); return { token: r.json.token, id: r.json.user.id }; };
const me = async u => (await call("GET", "/api/auth/me", undefined, u.token)).json.user;
const usage = async u => (await call("GET", "/api/trades/usage", undefined, u.token)).json;
// Achat par déclaration manuelle : le propriétaire vérifie les fonds puis confirme (aucune simulation de paiement réel).
const buy = async (u, plan) => { const o = await call("POST", "/api/billing/orders", { plan, method: "airtel-rdc" }, u.token); const id = o.json.order.id; const c = await call("POST", `/api/owner/payments/${id}/confirm`, { transactionId: `TXREF-${uid()}-${uid()}` }, "owner-cookie"); return { id, status: c.status, json: c.json }; };

try {
  const setup = await call("POST", "/api/owner/setup", { token: "setup-token-test-12345678", email: `owner-${uid()}@example.com`, password: pw, confirmPassword: pw });
  const ownerMail = Object.values(JSON.parse(fs.readFileSync(usersFile, "utf8")))[0].email;
  const lr = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip() }, body: JSON.stringify({ email: ownerMail, password: pw }) });
  OC = (lr.headers.getSetCookie ? lr.headers.getSetCookie() : [lr.headers.get("set-cookie") || ""]).map(c => c.split(";")[0]).join("; ");
  check("Mise en place : propriétaire connecté", setup.status === 200 && lr.status === 200 && OC.length > 10);

  console.log("\n[Quotas : chaque plan limite le nombre de trades du mois, côté serveur]");
  const plans = [["FREE", null, 10], ["ASCEND", "PRO", 30], ["APEX", "PRO MAX", 50], ["SOVEREIGN", "ELITE", null]];
  for (const [label, code, limit] of plans) {
    const u = await mkUser(); if (code) { const b = await buy(u, label); check(`${label} : activation après validation du propriétaire`, b.status === 200 && (await me(u)).plan === code, JSON.stringify(b.json).slice(0, 160)); }
    const us = await usage(u); check(`${label} : limite annoncée = ${limit ?? "illimitée"}`, us.limit === limit, JSON.stringify(us));
    const N = limit ?? 60; let refusedAt = null, okCount = 0;
    for (let k = 1; k <= N + 1; k++) { const r = await call("POST", "/api/trades/record", { tradeId: `trade${uid()}${k}` }, u.token); if (r.status === 200) okCount++; else { refusedAt = k; break; } }
    if (limit === null) check(`${label} : 61 trades acceptés, aucune limite`, okCount === N + 1 && refusedAt === null, `${okCount}/${N + 1}`);
    else { check(`${label} : ${limit} trades acceptés puis le suivant refusé`, okCount === limit && refusedAt === limit + 1, `ok=${okCount} refus=${refusedAt}`); const again = await call("POST", "/api/trades/record", { tradeId: "trade-dup-check" }, u.token); check(`${label} : le dépassement reste refusé (pas de contournement par un nouvel identifiant)`, again.status !== 200, String(again.status)); }
  }

  console.log("\n[Activation, renouvellement, changement de plan]");
  const u = await mkUser(); const t0 = Date.now(); await buy(u, "ASCEND"); let m1 = await me(u);
  const end1 = Date.parse(m1.subscription_end);
  check("Activation : échéance ≈ aujourd'hui + 30 jours", Math.abs(end1 - (t0 + 30 * DAY)) < 2 * DAY && m1.daysRemaining >= 29, `${m1.subscription_end} / ${m1.daysRemaining} j`);
  await buy(u, "ASCEND"); const m2 = await me(u);
  check("Renouvellement du même plan : +30 jours à partir de l'échéance (aucun jour perdu)", Math.abs(Date.parse(m2.subscription_end) - (end1 + 30 * DAY)) < 1000, `${m2.subscription_end}`);
  await buy(u, "APEX"); const m3 = await me(u);
  check("Changement vers un autre plan : APEX actif", m3.plan === "PRO MAX");
  check("Changement de plan : la nouvelle échéance repart d'aujourd'hui + 30 jours (les jours restants de l'ancien plan ne sont PAS reportés : voir rapport)", Math.abs(Date.parse(m3.subscription_end) - (Date.now() + 30 * DAY)) < 2 * DAY, `${m3.subscription_end}`);

  console.log("\n[Expiration]");
  const ex = await mkUser(); await buy(ex, "APEX"); check("Avant expiration : APEX actif, limite 50", (await me(ex)).plan === "PRO MAX" && (await usage(ex)).limit === 50);
  for (let k = 0; k < 3; k++) await call("POST", "/api/trades/record", { tradeId: `exp${uid()}${k}` }, ex.token);
  const users = JSON.parse(fs.readFileSync(usersFile, "utf8")); users[ex.id].subscription_end = new Date(Date.now() - 2 * DAY).toISOString(); fs.writeFileSync(usersFile, JSON.stringify(users));
  const mx = await me(ex);
  check("Après l'échéance : retour automatique à FOUNDATION (FREE), marqué expiré", mx.plan === "FREE" && mx.membershipExpired === true && mx.storedPlan === "PRO MAX", JSON.stringify({ p: mx.plan, e: mx.membershipExpired, s: mx.storedPlan }));
  const ux = await usage(ex); check("Après l'échéance : limite repassée à 10 et les trades déjà enregistrés sont conservés", ux.limit === 10 && ux.used === 3, JSON.stringify(ux));
  const notes = (await call("GET", "/api/owner/notifications", undefined, "owner-cookie")).json; const list = notes.notifications || notes.items || [];
  check("Le propriétaire est informé de l'expiration", list.some(x => /expir/i.test(`${x.type} ${x.title}`)), JSON.stringify(list.map(x => x.type)));
  const notes2 = (await call("GET", "/api/owner/notifications", undefined, "owner-cookie")).json; const count = (notes2.notifications || notes2.items || []).filter(x => /expir/i.test(`${x.type} ${x.title}`)).length;
  check("Une seule alerte d'expiration (pas de doublon à chaque consultation)", count === 1, String(count));
  await buy(ex, "APEX"); const mr = await me(ex);
  check("Réabonnement après expiration : plan actif, échéance repart d'aujourd'hui + 30 jours", mr.plan === "PRO MAX" && Math.abs(Date.parse(mr.subscription_end) - (Date.now() + 30 * DAY)) < 2 * DAY, JSON.stringify({ p: mr.plan, e: mr.subscription_end }));

  console.log("\n[Restrictions d'accès liées au plan]");
  const dn = await mkUser(); const dt = await call("GET", "/api/dan/status", undefined, dn.token); const dc = await call("POST", "/api/dan/chat", { message: "bonjour" }, dn.token);
  check("DAN : refusé aux plans FOUNDATION (403, code DAN_LOCKED)", dc.status === 403 && dc.json.code === "DAN_LOCKED", JSON.stringify(dc.json));
  await buy(dn, "ASCEND"); const dc2 = await call("POST", "/api/dan/chat", { message: "bonjour" }, dn.token); check("DAN : toujours refusé en ASCEND (accès à partir d'APEX)", dc2.status === 403 && dc2.json.code === "DAN_LOCKED");
  await buy(dn, "APEX"); const dc3 = await call("POST", "/api/dan/chat", { message: "bonjour" }, dn.token); check("DAN : autorisé à partir d'APEX (503 DAN_NOT_CONFIGURED tant qu'aucune clé d'IA n'est ajoutée : jamais de fausse réponse)", [200, 503].includes(dc3.status) && dc3.json.code !== "DAN_LOCKED", JSON.stringify(dc3.json));
} catch (e) { fail++; console.log("  FAIL  exception", e && e.stack || e); }
finally { server.kill(); }
console.log(`RÉSULTAT: ${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
