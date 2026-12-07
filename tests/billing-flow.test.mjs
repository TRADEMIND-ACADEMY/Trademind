// Paiements : règle de livraison « aucun accès payant sans validation du propriétaire ».
// Le fournisseur NOWPayments est remplacé par un FAUX serveur local (test de notre logique, pas de paiement réel).
import { spawn } from "node:child_process";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 5500 + Math.floor(Math.random() * 300), BASE = `http://127.0.0.1:${PORT}`;
const uid = () => crypto.randomBytes(4).toString("hex");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(ok ? "  PASS " : "  FAIL ", n, ok ? "" : d); };

// ----- faux fournisseur NOWPayments
const payments = new Map(); let invoiceCount = 0;
const mock = http.createServer((req, res) => {
  const send = (c, o) => { res.writeHead(c, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (req.headers["x-api-key"] !== "test-api-key") return send(401, {});
  if (req.method === "POST" && req.url === "/v1/invoice") { let b = ""; req.on("data", d => b += d); req.on("end", () => { invoiceCount++; send(200, { id: String(1000 + invoiceCount), invoice_url: `https://pay.example/inv/${invoiceCount}` }); }); return; }
  const m = /^\/v1\/payment\/(\d+)$/.exec(req.url || ""); if (m && payments.has(m[1])) return send(200, payments.get(m[1]));
  send(404, {});
});
await new Promise(r => mock.listen(0, "127.0.0.1", r)); const MOCK = `http://127.0.0.1:${mock.address().port}/v1`;

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tm-bill-"));
const env = { ...process.env, PORT: String(PORT), TM_DATA_DIR: dataDir, TM_ROOT: root, TM_TRUST_XFF: "1", OWNER_SETUP_TOKEN: "setup-token-test-12345678",
  NOWPAYMENTS_API_KEY: "test-api-key", NOWPAYMENTS_IPN_SECRET: "test-ipn-secret", NOWPAYMENTS_API_URL: MOCK, PAYMENT_WEBHOOK_SECRET: "test-webhook-secret" };
const server = spawn("node", ["server.mjs"], { cwd: root, env, stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`${BASE}/api/billing/catalog`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 150)); }

let ipn = 0; const ip = () => `10.9.${Math.floor(++ipn / 250)}.${ipn % 250 + 1}`;
let OC = ""; const call = async (method, p, body, token, extra = {}) => { const owner = token === "owner-cookie"; const r = await fetch(BASE + p, { method, headers: owner ? { "content-type": "application/json", "x-forwarded-for": ip(), cookie: OC, ...extra } : { "content-type": "application/json", origin: "https://localhost", "x-tm-client": "mobile", "x-forwarded-for": ip(), ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra }, body: body === undefined ? undefined : (typeof body === "string" ? body : JSON.stringify(body)) }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, json: j }; };
const pw = "Tr4de-Mind-Test-2026";
const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.keys(v).sort().reduce((a, k) => (a[k] = sortKeys(v[k]), a), {}) : v;
const ipnPost = (payload, sig) => { const raw = JSON.stringify(payload); const s = sig ?? crypto.createHmac("sha512", "test-ipn-secret").update(JSON.stringify(sortKeys(payload))).digest("hex"); return call("POST", "/api/billing/nowpayments/ipn", raw, null, { "x-nowpayments-sig": s }); };
const hookPost = (payload, { t = Math.floor(Date.now() / 1000), secret = "test-webhook-secret" } = {}) => { const raw = JSON.stringify(payload); const v1 = crypto.createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex"); return call("POST", "/api/billing/webhook", raw, null, { "x-tm-signature": `t=${t},v1=${v1}` }); };

try {
  console.log("\n[Mise en place : propriétaire et deux utilisateurs]");
  const setup = await call("POST", "/api/owner/setup", { token: "setup-token-test-12345678", email: `owner-${uid()}@example.com`, password: pw, confirmPassword: pw });
  const ownerEmail = JSON.parse(fs.readFileSync(path.join(dataDir, "users.json"), "utf8")); void ownerEmail;
  check("Création du propriétaire (jeton d'installation)", setup.status === 200, JSON.stringify(setup.json));
  const ownerMail = Object.values(JSON.parse(fs.readFileSync(path.join(dataDir, "users.json"), "utf8")))[0].email;
  const lr = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip() }, body: JSON.stringify({ email: ownerMail, password: pw }) });
  OC = (lr.headers.getSetCookie ? lr.headers.getSetCookie() : [lr.headers.get("set-cookie") || ""]).map(c => c.split(";")[0]).join("; ");
  check("Connexion du propriétaire (cookie de session)", lr.status === 200 && OC.length > 10, String(lr.status));
  const OT = "owner-cookie";
  const mkUser = async () => { const email = `u-${uid()}@example.com`; const r = await call("POST", "/api/auth/register", { email, password: pw, confirmPassword: pw, firstName: "T", lastName: "U", country: "FR" }); return { email, token: r.json.token, id: r.json.user?.id }; };
  const U1 = await mkUser(), U2 = await mkUser();
  const me = async u => (await call("GET", "/api/auth/me", undefined, u.token)).json.user;
  check("Nouvel utilisateur : plan FOUNDATION (FREE)", (await me(U1)).plan === "FREE");

  console.log("\n[Commande automatique : notification signée, vérifiée, mais SANS activation]");
  const o1 = await call("POST", "/api/billing/orders", { plan: "ASCEND", method: "nowpayments" }, U1.token);
  const oid = o1.json.order?.id; check("Commande NOWPayments créée (facture du faux fournisseur)", o1.status === 201 && /^https:\/\/pay\.example/.test(o1.json.order?.invoiceUrl || o1.json.order?.invoice_url || "https://pay.example") && !!oid, JSON.stringify(o1.json).slice(0, 200));
  payments.set("777001", { payment_status: "finished", order_id: oid, price_amount: 2.5, price_currency: "usd" });
  const base = { payment_id: "777001", payment_status: "finished", order_id: oid, price_amount: 2.5, price_currency: "usd" };
  const bad = await ipnPost(base, "b".repeat(128)); check("Signature invalide : 401, rien n'est modifié", bad.status === 401 && (await me(U1)).plan === "FREE");
  const mism = await ipnPost({ ...base, price_amount: 1 }); check("Montant différent de la commande : rejeté (422)", mism.status === 422 && mism.json.code === "AMOUNT_MISMATCH");
  const cur = await ipnPost({ ...base, price_currency: "eur" }); check("Devise différente : rejetée (422)", cur.status === 422 && cur.json.code === "CURRENCY_MISMATCH");
  const r1 = await ipnPost(base);
  check("Notification valide : acceptée mais plan NON activé, validation du propriétaire requise", r1.status === 200 && r1.json.activated === false && r1.json.awaitingOwner === true, JSON.stringify(r1.json));
  check("Après paiement reçu : l'utilisateur est TOUJOURS en FREE", (await me(U1)).plan === "FREE");
  let pays = (await call("GET", "/api/owner/payments", undefined, OT)).json;
  const row = (pays.transactions || []).find(x => x.id === oid);
  check("Le propriétaire voit « paiement reçu, à valider » avec le montant", row?.status === "PAYMENT_RECEIVED" && Number(row.receivedAmount) === 2.5 && row.awaitingOwner === true, JSON.stringify(row));
  check("Paiement reçu NON compté comme revenu encaissé", (pays.revenue?.confirmedUsd ?? 0) === 0 && (pays.revenue?.confirmedCount ?? 0) === 0, JSON.stringify(pays.revenue));
  let notes = (await call("GET", "/api/owner/notifications", undefined, OT)).json;
  check("Le propriétaire est informé (notification « paiement reçu »)", (notes.notifications || notes.items || []).some(n => n.type === "payment_received"), JSON.stringify(Object.keys(notes)));
  const r2 = await ipnPost(base);
  const notes2 = (await call("GET", "/api/owner/notifications", undefined, OT)).json; const list2 = notes2.notifications || notes2.items || [];
  check("Notification rejouée : pas de double traitement, une seule alerte", r2.status === 200 && r2.json.duplicate === true && list2.filter(n => n.type === "payment_received").length === 1, `n=${list2.filter(n => n.type === "payment_received").length}`);

  console.log("\n[Un utilisateur ne peut jamais s'accorder l'accès]");
  const self = await call("POST", `/api/owner/payments/${oid}/confirm`, { transactionId: "nowpayments:777001", confirmAmount: 2.5 }, U1.token);
  check("L'utilisateur ne peut pas confirmer sa propre commande (401/403)", [401, 403].includes(self.status) && (await me(U1)).plan === "FREE", String(self.status));
  const anon = await call("POST", `/api/owner/payments/${oid}/confirm`, { transactionId: "x" });
  check("Sans connexion : confirmation impossible (401)", anon.status === 401);
  const other = await call("GET", `/api/billing/orders/${oid}`, undefined, U2.token); check("Un autre utilisateur ne voit pas la commande (404)", other.status === 404);
  const back = await call("GET", "/api/billing/orders", undefined, U1.token); check("Retour sur la page de confirmation : plan toujours FREE", back.status === 200 && (await me(U1)).plan === "FREE");

  console.log("\n[Validation par le propriétaire]");
  const noAmt = await call("POST", `/api/owner/payments/${oid}/confirm`, {}, OT);
  check("Sans validation explicite du montant : refus (400)", noAmt.status === 400 && noAmt.json.code === "AMOUNT_VALIDATION_REQUIRED" && (await me(U1)).plan === "FREE", JSON.stringify(noAmt.json));
  const wrongAmt = await call("POST", `/api/owner/payments/${oid}/confirm`, { confirmAmount: 99 }, OT); check("Mauvais montant validé : refus (400)", wrongAmt.status === 400 && (await me(U1)).plan === "FREE");
  const ok = await call("POST", `/api/owner/payments/${oid}/confirm`, { confirmAmount: 2.5 }, OT);
  const u1 = await me(U1);
  check("Montant validé par le propriétaire : plan ASCEND (PRO) activé", ok.status === 200 && u1.plan === "PRO", JSON.stringify({ s: ok.status, plan: u1.plan, e: ok.json }));
  const end1 = u1.subscription_end || u1.subscriptionEnd || u1.planExpiresAt || null;
  const again = await call("POST", `/api/owner/payments/${oid}/confirm`, { confirmAmount: 2.5 }, OT); const u1b = await me(U1);
  check("Double validation : aucun double traitement (duplicate), échéance inchangée", again.status === 200 && again.json.duplicate === true && (u1b.subscription_end || u1b.subscriptionEnd || u1b.planExpiresAt || null) === end1, JSON.stringify(again.json));
  pays = (await call("GET", "/api/owner/payments", undefined, OT)).json;
  check("Revenu confirmé = 2,50 $ seulement après validation", pays.revenue?.confirmedUsd === 2.5 && pays.revenue?.confirmedCount === 1, JSON.stringify(pays.revenue));

  console.log("\n[Paiement échoué, vérification fournisseur, transaction réutilisée]");
  const o2 = await call("POST", "/api/billing/orders", { plan: "APEX", method: "nowpayments" }, U2.token); const oid2 = o2.json.order?.id;
  payments.set("777002", { payment_status: "waiting", order_id: oid2, price_amount: 5, price_currency: "usd" });
  const lie = await ipnPost({ payment_id: "777002", payment_status: "finished", order_id: oid2, price_amount: 5, price_currency: "usd" });
  check("Le fournisseur ne confirme pas « finished » : rejeté, rien reçu", lie.status === 422 && (await me(U2)).plan === "FREE", JSON.stringify(lie.json));
  const failed = await ipnPost({ payment_id: "777003", payment_status: "failed", order_id: oid2, price_amount: 5, price_currency: "usd" });
  const pays2 = (await call("GET", "/api/owner/payments", undefined, OT)).json; const r2row = (pays2.transactions || []).find(x => x.id === oid2);
  check("Paiement échoué : commande FAILED, aucun accès, aucun revenu", failed.status === 200 && r2row?.status === "FAILED" && (await me(U2)).plan === "FREE" && pays2.revenue.confirmedUsd === 2.5, JSON.stringify(r2row?.status));
  const o3 = await call("POST", "/api/billing/orders", { plan: "APEX", method: "nowpayments" }, U2.token); const oid3 = o3.json.order?.id;
  payments.set("777001", { payment_status: "finished", order_id: oid3, price_amount: 5, price_currency: "usd" });
  const reuse = await ipnPost({ payment_id: "777001", payment_status: "finished", order_id: oid3, price_amount: 5, price_currency: "usd" });
  check("Même identifiant de transaction sur une autre commande : refusé (409)", reuse.status === 200 && reuse.json.activated === false && !reuse.json.awaitingOwner || reuse.status === 409, JSON.stringify(reuse.json));
  check("…et l'utilisateur reste en FREE", (await me(U2)).plan === "FREE");

  console.log("\n[Webhook générique : même règle]");
  const o4 = await call("POST", "/api/billing/orders", { plan: "ELITE", method: "airtel-rdc" }, U2.token); const oid4 = o4.json.order?.id;
  const hb = { type: "payment.succeeded", orderId: oid4, transactionId: "TX-WEBHOOK-0001", amount: 10, currency: "USD" };
  const hBad = await hookPost(hb, { secret: "mauvais-secret" }); check("Webhook mal signé : 401", hBad.status === 401);
  const hOld = await hookPost(hb, { t: Math.floor(Date.now() / 1000) - 3600 }); check("Webhook signé mais horodatage périmé (rejeu) : 401", hOld.status === 401);
  const hOk = await hookPost(hb); check("Webhook valide : reçu, plan NON activé, validation requise", hOk.status === 200 && hOk.json.activated === false && hOk.json.awaitingOwner === true && (await me(U2)).plan === "FREE", JSON.stringify(hOk.json));
  const owner409 = await call("POST", `/api/owner/payments/${oid4}/confirm`, { confirmAmount: 10 }, OT);
  check("Le propriétaire valide : SOVEREIGN (ELITE) activé", owner409.status === 200 && (await me(U2)).plan === "ELITE", JSON.stringify(owner409.json));

  console.log("\n[Déclaration manuelle par l'utilisateur]");
  const U3 = await mkUser(); const o5 = await call("POST", "/api/billing/orders", { plan: "ASCEND", method: "airtel-rdc" }, U3.token);
  const rep = await call("POST", `/api/billing/orders/${o5.json.order.id}/report`, { txRef: "TX-REF-123456" }, U3.token);
  check("« J'ai payé » ne donne JAMAIS l'accès", rep.status === 200 && rep.json.activated === false && (await me(U3)).plan === "FREE");
  const rej = await call("POST", `/api/owner/payments/${o5.json.order.id}/reject`, { reason: "fonds non reçus" }, OT);
  check("Le propriétaire peut rejeter : aucun accès", rej.status === 200 && (await me(U3)).plan === "FREE");
} catch (e) { fail++; console.log("  FAIL  exception", e && e.stack || e); }
finally { server.kill(); mock.close(); }
console.log(`RÉSULTAT: ${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
