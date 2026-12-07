// Authentification, autorisations, en-têtes de sécurité et entrées hostiles. Serveur local isolé (données jetables).
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { tokenKey } from "../server/security.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 5800 + Math.floor(Math.random() * 300), BASE = `http://127.0.0.1:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tm-auth-"));
const uid = () => crypto.randomBytes(4).toString("hex");
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(ok ? "  PASS " : "  FAIL ", n, ok ? "" : d); };
const server = spawn("node", ["server.mjs"], { cwd: root, env: { ...process.env, PORT: String(PORT), TM_DATA_DIR: dataDir, TM_ROOT: root, TM_TRUST_XFF: "1", OWNER_SETUP_TOKEN: "setup-token-test-12345678" }, stdio: "ignore" });
for (let i = 0; i < 80; i++) { try { if ((await fetch(`${BASE}/api/billing/catalog`)).ok) break; } catch {} await new Promise(r => setTimeout(r, 150)); }
let n = 0; const ip = () => `10.8.${Math.floor(++n / 250)}.${n % 250 + 1}`;
const pw = "Tr4de-Mind-Test-2026";
const call = async (method, p, body, token, opts = {}) => { const r = await fetch(BASE + p, { method, headers: { "content-type": "application/json", origin: "https://localhost", "x-tm-client": "mobile", "x-forwarded-for": opts.ip || ip(), ...(token ? { authorization: `Bearer ${token}` } : {}), ...(opts.headers || {}) }, body: body === undefined ? undefined : (typeof body === "string" ? body : JSON.stringify(body)) }); let j = {}; const text = await r.text(); try { j = JSON.parse(text); } catch {} return { status: r.status, json: j, headers: r.headers, text }; };
const reg = (email, extra = {}) => call("POST", "/api/auth/register", { email, password: pw, confirmPassword: pw, firstName: "T", lastName: "U", country: "FR", ...extra });

try {
  console.log("\n[Inscription : validation des champs]");
  const e1 = `u-${uid()}@example.com`;
  const a = await call("POST", "/api/auth/register", { email: e1, password: pw, confirmPassword: pw + "x" }); check("Confirmation différente : refusée (PASSWORD_MISMATCH)", a.status === 400 && a.json.code === "PASSWORD_MISMATCH", JSON.stringify(a.json));
  const a2 = await call("POST", "/api/auth/register", { email: e1, password: pw }); check("Confirmation absente : refusée", a2.status === 400 && a2.json.code === "PASSWORD_MISMATCH", JSON.stringify(a2.json));
  const a3 = await call("POST", "/api/auth/register", { email: e1, password: "abc1", confirmPassword: "abc1" }); check("Mot de passe trop court : refusé", a3.status === 400 && /SHORT/.test(a3.json.code || ""), JSON.stringify(a3.json));
  const a4 = await call("POST", "/api/auth/register", { email: "pas-un-email", password: pw, confirmPassword: pw }); check("E-mail invalide : refusé (INVALID_EMAIL)", a4.status === 400 && a4.json.code === "INVALID_EMAIL");
  const ok = await reg(e1); check("Inscription valide : compte créé, jeton émis, plan FREE", ok.status === 200 && !!ok.json.token && ok.json.user?.plan === "FREE", JSON.stringify(ok.json).slice(0, 200));
  const dup = await reg(e1.toUpperCase()); check("E-mail déjà inscrit (casse différente) : refusé (409)", dup.status === 409);
  const evil = await reg(`u-${uid()}@example.com`, { firstName: "<script>alert(1)</script>Zoé" });
  const meEvil = await call("GET", "/api/auth/me", undefined, evil.json.token); check("Prénom hostile : balises neutralisées dans le profil", !/[<>]/.test(JSON.stringify(meEvil.json.user?.firstName || "")), JSON.stringify(meEvil.json.user?.firstName));
  const proto = await call("POST", "/api/auth/register", `{"email":"p-${uid()}@example.com","password":"${pw}","confirmPassword":"${pw}","role":"OWNER","plan":"ELITE","__proto__":{"role":"OWNER"},"constructor":{"prototype":{"role":"OWNER"}}}`);
  const meProto = await call("GET", "/api/auth/me", undefined, proto.json.token); check("Champs « role / plan / __proto__ » injectés à l'inscription : ignorés (USER, FREE)", proto.status === 200 && meProto.json.user?.role !== "OWNER" && meProto.json.user?.plan === "FREE", JSON.stringify(meProto.json.user));

  console.log("\n[Connexion, session, déconnexion]");
  const bad = await call("POST", "/api/auth/login", { email: e1, password: "Mauvais-mot-de-passe-1" }, undefined, { ip: "10.77.0.1" });
  const unk = await call("POST", "/api/auth/login", { email: `inconnu-${uid()}@example.com`, password: "Mauvais-mot-de-passe-1" }, undefined, { ip: "10.77.0.2" });
  check("Mauvais mot de passe : 401", bad.status === 401);
  check("Compte inconnu : même réponse (pas d'énumération des comptes)", unk.status === 401 && unk.json.error === bad.json.error, `${unk.json.error} / ${bad.json.error}`);
  let locked = 0; for (let i = 0; i < 8; i++) { const r = await call("POST", "/api/auth/login", { email: e1, password: "Encore-faux-123" }, undefined, { ip: "10.77.0.3" }); if (r.status === 429) locked++; }
  check("Essais répétés : blocage temporaire (429)", locked >= 1, `429 x${locked}`);
  const good = await call("POST", "/api/auth/login", { email: e1, password: pw }, undefined, { ip: "10.77.0.4" }); check("Connexion valide depuis une autre adresse : OK", good.status === 200 && !!good.json.token);
  const T = good.json.token;
  check("Route privée avec jeton : 200", (await call("GET", "/api/auth/me", undefined, T)).status === 200);
  check("Route privée SANS jeton : 401", (await call("GET", "/api/auth/me")).status === 401);
  check("Jeton falsifié : 401", (await call("GET", "/api/auth/me", undefined, "f".repeat(64))).status === 401);
  const lo = await call("POST", "/api/auth/logout", {}, T); check("Déconnexion : 200", lo.status === 200);
  check("Après déconnexion : le jeton est révoqué côté serveur (401)", (await call("GET", "/api/auth/me", undefined, T)).status === 401);

  console.log("\n[Mot de passe oublié et réinitialisation]");
  const f1 = await call("POST", "/api/auth/forgot", { email: e1 }), f2 = await call("POST", "/api/auth/forgot", { email: `nope-${uid()}@example.com` });
  check("« Mot de passe oublié » : même réponse pour un compte existant ou non", f1.status === 200 && f2.status === 200 && f1.json.message === f2.json.message && !JSON.stringify(f1.json).match(/token|reset=/i));
  const r0 = await call("POST", "/api/auth/reset", { token: "x".repeat(43), newPassword: pw + "2", confirmPassword: pw + "2" }); check("Jeton de réinitialisation inventé : refusé (400)", r0.status === 400 && r0.json.code === "RESET_TOKEN_INVALID");
  const users = JSON.parse(fs.readFileSync(path.join(dataDir, "users.json"), "utf8")); const uRec = Object.values(users).find(u => u.email === e1);
  const tok = crypto.randomBytes(32).toString("base64url"); const resetsFile = path.join(dataDir, "resets.json"); let resets = {}; try { resets = JSON.parse(fs.readFileSync(resetsFile, "utf8")); } catch {}
  resets[tokenKey(tok)] = { userId: uRec.id, createdAt: Date.now(), expiresAt: Date.now() + 600000, via: "email" }; fs.writeFileSync(resetsFile, JSON.stringify(resets));
  const rm = await call("POST", "/api/auth/reset", { token: tok, newPassword: pw + "2", confirmPassword: pw + "3" }); check("Réinitialisation : confirmation différente refusée", rm.status === 400 && rm.json.code === "PASSWORD_MISMATCH");
  const rr = await call("POST", "/api/auth/reset", { token: tok, newPassword: pw + "2", confirmPassword: pw + "2" }); check("Réinitialisation avec jeton valable : réussie", rr.status === 200, JSON.stringify(rr.json));
  check("Ancien mot de passe : n'ouvre plus le compte", (await call("POST", "/api/auth/login", { email: e1, password: pw })).status === 401);
  const nl = await call("POST", "/api/auth/login", { email: e1, password: pw + "2" }); check("Nouveau mot de passe : fonctionne", nl.status === 200);
  const reuse = await call("POST", "/api/auth/reset", { token: tok, newPassword: pw + "4", confirmPassword: pw + "4" }); check("Jeton à usage unique : un 2e usage est refusé", reuse.status === 400);
  const expTok = crypto.randomBytes(32).toString("base64url"); resets = JSON.parse(fs.readFileSync(resetsFile, "utf8")); resets[tokenKey(expTok)] = { userId: uRec.id, createdAt: Date.now() - 7200000, expiresAt: Date.now() - 3600000, via: "email" }; fs.writeFileSync(resetsFile, JSON.stringify(resets));
  check("Jeton expiré : refusé", (await call("POST", "/api/auth/reset", { token: expTok, newPassword: pw + "5", confirmPassword: pw + "5" })).status === 400);

  console.log("\n[Changement de mot de passe et suppression de compte]");
  const T2 = nl.json.token;
  const pc1 = await call("POST", "/api/account/password", { currentPassword: "faux", newPassword: pw + "6", confirmPassword: pw + "6" }, T2); check("Changement : mot de passe actuel faux refusé", pc1.status === 400);
  const pc2 = await call("POST", "/api/account/password", { currentPassword: pw + "2", newPassword: pw + "6", confirmPassword: pw + "7" }, T2); check("Changement : confirmation différente refusée", pc2.status === 400 && pc2.json.code === "PASSWORD_MISMATCH", JSON.stringify(pc2.json));
  const del0 = await call("POST", "/api/account/delete", { password: "faux" }, T2); check("Suppression de compte : refusée sans le bon mot de passe", del0.status === 400);
  const del = await call("POST", "/api/account/delete", { password: pw + "2" }, T2); check("Suppression de compte avec mot de passe : réussie", del.status === 200, JSON.stringify(del.json));
  check("Compte supprimé : connexion impossible", (await call("POST", "/api/auth/login", { email: e1, password: pw + "2" })).status === 401);

  console.log("\n[Autorisations : routes privées et routes Owner]");
  const U = await reg(`u-${uid()}@example.com`); const UT = U.json.token;
  const priv = [["GET", "/api/auth/me"], ["GET", "/api/account/membership"], ["GET", "/api/account/security"], ["GET", "/api/account/profile"], ["GET", "/api/sync/state?since=0"], ["POST", "/api/sync/push"], ["GET", "/api/trades/usage"], ["POST", "/api/trades/record"], ["GET", "/api/billing/orders"], ["POST", "/api/billing/orders"], ["GET", "/api/dan/status"], ["POST", "/api/dan/chat"], ["POST", "/api/account/password"], ["POST", "/api/account/delete"], ["POST", "/api/account/plan"]];
  const open = []; for (const [m, p] of priv) { const r = await call(m, p, m === "POST" ? {} : undefined); if (r.status !== 401) open.push(`${m} ${p} -> ${r.status}`); }
  check(`Routes privées sans connexion : toutes en 401 (${priv.length} testées)`, open.length === 0, open.join(" | "));
  const ownerRoutes = [["GET", "/api/owner/overview"], ["GET", "/api/owner/users"], ["GET", "/api/owner/sessions"], ["GET", "/api/owner/activity"], ["GET", "/api/owner/health"], ["GET", "/api/owner/payments"], ["GET", "/api/owner/notifications"], ["POST", "/api/owner/notifications/read"], ["GET", "/api/owner/security"], ["GET", "/api/owner/membership"], ["GET", "/api/admin/status"], ["POST", "/api/owner/dan-keys"], ["POST", "/api/owner/dan-diagnostic"], ["POST", "/api/owner/payments/TM-0000/confirm"], ["POST", "/api/owner/recover"]];
  const leakAnon = [], leakUser = [];
  for (const [m, p] of ownerRoutes) { const a1 = await call(m, p, m === "POST" ? {} : undefined); if (![401, 403].includes(a1.status)) leakAnon.push(`${m} ${p} -> ${a1.status}`); const u1 = await call(m, p, m === "POST" ? {} : undefined, UT); if (![401, 403].includes(u1.status)) leakUser.push(`${m} ${p} -> ${u1.status}`); }
  check(`Routes Owner sans connexion : refusées (${ownerRoutes.length} testées)`, leakAnon.length === 0, leakAnon.join(" | "));
  check("Routes Owner avec un compte utilisateur normal : refusées", leakUser.length === 0, leakUser.join(" | "));
  const plan = await call("POST", "/api/account/plan", { plan: "ELITE" }, UT); const meU = await call("GET", "/api/auth/me", undefined, UT);
  check("Un utilisateur ne peut pas se donner un plan (403, reste FREE)", plan.status === 403 && meU.json.user.plan === "FREE");
  const prof = await call("PATCH", "/api/account/profile", { firstName: "Zoé", plan: "ELITE", role: "OWNER" }, UT); const meU2 = await call("GET", "/api/auth/me", undefined, UT);
  check("Profil : champs plan / role ignorés (mass assignment impossible)", prof.status === 200 && meU2.json.user.plan === "FREE" && meU2.json.user.role !== "OWNER");

  console.log("\n[En-têtes de sécurité, cookies, entrées hostiles]");
  const home = await fetch(`${BASE}/`); const h = n => home.headers.get(n) || "";
  check("Page d'accueil : CSP, nosniff, anti-clickjacking", /default-src/.test(h("content-security-policy")) && h("x-content-type-options") === "nosniff" && /DENY|SAMEORIGIN/.test(h("x-frame-options")), JSON.stringify([...home.headers.keys()]));
  const api = await call("GET", "/api/billing/catalog"); check("API : cache désactivé (no-store / private)", /no-store|private/.test(api.headers.get("cache-control") || ""), api.headers.get("cache-control"));
  const web = await fetch(BASE + "/api/auth/register", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip(), "x-forwarded-proto": "https" }, body: JSON.stringify({ email: `w-${uid()}@example.com`, password: pw, confirmPassword: pw }) });
  const sc = (web.headers.getSetCookie ? web.headers.getSetCookie() : [web.headers.get("set-cookie") || ""]).join(" | ");
  check("Session web : cookie HttpOnly + SameSite + Secure", /HttpOnly/i.test(sc) && /SameSite=(Lax|Strict)/i.test(sc) && /Secure/i.test(sc), sc.slice(0, 160));
  let big = { status: 0 }; try { big = await call("POST", "/api/auth/login", JSON.stringify({ email: "a@b.co", password: "x".repeat(3_000_000) })); } catch { big = { status: 0 }; } /* connexion coupée par le serveur = refus */ check("Corps de 3 Mo : refusé (413/400 ou connexion coupée), serveur toujours vivant", [0, 400, 413].includes(big.status) && (await call("GET", "/api/billing/catalog")).status === 200, String(big.status));
  const junk = await call("POST", "/api/auth/login", "{pas du json"); check("JSON invalide : 400 sans plantage", [400, 401, 422].includes(junk.status));
  const trav = await fetch(`${BASE}/site-assets/..%2f..%2f..%2fpackage.json`); const trav2 = await fetch(`${BASE}/downloads/..%2f..%2f..%2fserver%2fapp.mjs`);
  check("Traversée de chemin (../) : fichiers du serveur non accessibles", !(await trav.text()).includes("trademind-academy") && !(await trav2.text()).includes("createServer"));
  const hostile = ["/site-assets/..%2f..%2f..%2fpackage.json", "/downloads/..%2f..%2fserver%2fapp.mjs", "/site-assets/%2e%2e/%2e%2e/package.json", "/site-assets/..%5c..%5cpackage.json", "/%00", "/site-assets/%E0%A4%A", "/downloads/%ff%fe"];
  const hs = []; for (const u of hostile) { try { const r = await fetch(BASE + u); hs.push(r.status); } catch (e) { hs.push("CRASH"); } }
  check("URL hostiles (../, %00, UTF-8 invalide) : refus propres 400/404, jamais de plantage", hs.every(x => [400, 404].includes(x)) && (await fetch(`${BASE}/api/billing/catalog`)).status === 200, hs.join(","));
  const own = await fetch(`${BASE}/owner`); const ownTxt = await own.text();
  check("Page /owner : formulaire seulement, aucune donnée privée dans le HTML", own.status === 200 && !/@example\.com|setup-token/.test(ownTxt));
  const rest = await fetch(`${BASE}/users.json`); const rest2 = await fetch(`${BASE}/data/users.json`);
  check("Fichiers de données (users.json) non servis", rest.status !== 200 && rest2.status !== 200, `${rest.status}/${rest2.status}`);
} catch (e) { fail++; console.log("  FAIL  exception", e && e.stack || e, e && e.cause || ""); }
finally { server.kill(); }
console.log(`RÉSULTAT: ${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
