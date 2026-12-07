// DAN de bout en bout : vraie route /api/dan/chat, vrais plans, vraie chaîne de fournisseurs.
// Le fournisseur d'IA est un FAUX serveur compatible OpenAI (aucune clé réelle n'est utilisée).
import { spawn } from "node:child_process"; import http from "node:http"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import crypto from "node:crypto"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."); const PORT = 6700 + Math.floor(Math.random() * 200), BASE = `http://127.0.0.1:${PORT}`;
let pass = 0, fail = 0; const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(ok ? "  PASS " : "  FAIL ", n, ok ? "" : d); };
let mode = "ok", lastSystem = "", lastAuth = "", calls = 0;
const mock = http.createServer((req, res) => { let b = ""; req.on("data", d => b += d); req.on("end", () => { const send = (c, o) => { res.writeHead(c, { "content-type": "application/json" }); res.end(JSON.stringify(o)); };
  if (req.url === "/v1/models") return send(200, { data: [{ id: "text-embedding-x" }, { id: "mock-chat-1" }] });
  if (req.url === "/v1/chat/completions") { calls++; lastAuth = req.headers.authorization || ""; if (mode === "401") return send(401, { error: { message: "invalid api key" } }); const j = JSON.parse(b || "{}"); const msgs = j.messages || []; lastSystem = (msgs.find(m => m.role === "system") || {}).content || ""; const user = msgs.filter(m => m.role === "user").at(-1)?.content || ""; return send(200, { choices: [{ message: { content: `Réponse de test sur : ${String(user).slice(0, 40)} [modèle ${j.model}]` } }] }); }
  send(404, {}); }); });
await new Promise(r => mock.listen(0, "127.0.0.1", r)); const MOCK = `http://127.0.0.1:${mock.address().port}/v1`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tm-dan-"));
const server = spawn("node", ["server.mjs"], { cwd: root, env: { ...process.env, PORT: String(PORT), TM_DATA_DIR: dataDir, TM_ROOT: root, TM_TRUST_XFF: "1", OWNER_SETUP_TOKEN: "setup-token-test-12345678", DAN_ALLOW_PRIVATE_URL: "1", CUSTOM_AI_URL: MOCK, CUSTOM_AI_KEY: "test-key-12345678" }, stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`${BASE}/api/billing/catalog`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 150)); }
let n = 0, OC = ""; const ip = () => `10.3.${Math.floor(++n / 250)}.${n % 250 + 1}`; const pw = "Tr4de-Mind-Test-2026", uid = () => crypto.randomBytes(3).toString("hex");
const call = async (method, p, body, token) => { const owner = token === "owner"; const r = await fetch(BASE + p, { method, headers: owner ? { "content-type": "application/json", "x-forwarded-for": ip(), cookie: OC } : { "content-type": "application/json", origin: "https://localhost", "x-tm-client": "mobile", "x-forwarded-for": ip(), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); let j = {}; try { j = await r.json(); } catch {} return { status: r.status, json: j }; };
const mk = async () => (await call("POST", "/api/auth/register", { email: `u-${uid()}@example.com`, password: pw, confirmPassword: pw })).json.token;
const buy = async (t, plan) => { const o = await call("POST", "/api/billing/orders", { plan, method: "airtel-rdc" }, t); return call("POST", `/api/owner/payments/${o.json.order.id}/confirm`, { transactionId: `TXREF-${uid()}-${uid()}` }, "owner"); };
try {
  await call("POST", "/api/owner/setup", { token: "setup-token-test-12345678", email: "owner-dan@example.com", password: pw, confirmPassword: pw });
  const lr = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip() }, body: JSON.stringify({ email: "owner-dan@example.com", password: pw }) }); OC = (lr.headers.getSetCookie ? lr.headers.getSetCookie() : []).map(c => c.split(";")[0]).join("; ");
  const free = await mk(), apex = await mk(), elite = await mk(); await buy(apex, "APEX"); await buy(elite, "SOVEREIGN");
  const st = await call("GET", "/api/dan/status", undefined, apex); check("Statut de Dan : un fournisseur d'IA est configuré (adresse personnalisée détectée)", st.status === 200 && st.json.configured === true, JSON.stringify(st.json).slice(0, 200));
  const c0 = await call("POST", "/api/dan/chat", { message: "Bonjour DAN" }, free); check("FOUNDATION : Dan refusé (403 DAN_LOCKED), le fournisseur n'est jamais appelé", c0.status === 403 && c0.json.code === "DAN_LOCKED" && calls === 0, JSON.stringify(c0.json));
  const c1 = await call("POST", "/api/dan/chat", { message: "Explique le drawdown maximal" }, apex); check("APEX : Dan répond via l'API d'IA (modèle choisi automatiquement hors embeddings)", c1.status === 200 && /Réponse de test sur : Explique le drawdown/.test(c1.json.reply || "") && /mock-chat-1/.test(c1.json.reply || ""), JSON.stringify(c1.json).slice(0, 220));
  check("La clé du fournisseur est transmise au fournisseur mais jamais renvoyée au navigateur", lastAuth === "Bearer test-key-12345678" && !JSON.stringify(c1.json).includes("test-key-12345678"));
  check("Dan reçoit ses consignes (périmètre, pas de signaux ni de prévisions)", /PÉRIMÈTRE/.test(lastSystem) && /signal|prédi|prévis/i.test(lastSystem), lastSystem.slice(0, 120));
  const c2 = await call("POST", "/api/dan/chat", { message: "Mes résultats ?" }, elite); check("SOVEREIGN : Dan répond (niveau Sovereign)", c2.status === 200 && !!c2.json.reply && /SOVEREIGN/i.test(JSON.stringify(c2.json)), JSON.stringify(c2.json).slice(0, 160));
  const empty = await call("POST", "/api/dan/chat", { message: "   " }, apex); check("Message vide refusé (400)", empty.status === 400);
  const longMsg = await call("POST", "/api/dan/chat", { message: "x".repeat(5000) }, apex); check("Message trop long refusé ou tronqué sans erreur serveur", [200, 400, 413].includes(longMsg.status), String(longMsg.status));
  mode = "401"; const bad = await call("POST", "/api/dan/chat", { message: "Test erreur" }, apex);
  check("Clé refusée par le fournisseur : l'utilisateur voit un message générique, jamais de détail technique", bad.status >= 500 && bad.json.code && !/401|invalid api key|custom/i.test(JSON.stringify(bad.json)), JSON.stringify(bad.json));
  mode = "ok"; const again = await call("POST", "/api/dan/chat", { message: "Retour à la normale" }, apex); check("Après correction du fournisseur : Dan répond de nouveau", again.status === 200 && !!again.json.reply);
  const anon = await call("POST", "/api/dan/chat", { message: "Bonjour" }); check("Sans connexion : refusé (401)", anon.status === 401);
} catch (e) { fail++; console.log("  FAIL  exception", e && e.stack || e); } finally { server.kill(); mock.close(); }
console.log(`RÉSULTAT: ${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
