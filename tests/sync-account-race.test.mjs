// Non-régression CRITIQUE : changement de compte PENDANT une synchronisation.
// Les trades du premier compte ne doivent JAMAIS être envoyés avec le jeton du second.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await import(pathToFileURL(path.join(root, "products/application/public/tmsync-core.js")).href);
const Core = globalThis.TMSyncCore;
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(ok ? "  PASS " : "  FAIL ", n, ok ? "" : d); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function scenario(label, slowMs) {
  const store = new Map(); let token = "tokA", userId = "userA"; let trades = [{ id: "tradeA1", symbol: "EURUSD", pnl: 100 }]; const backups = []; const sent = [];
  const core = Core.create({
    api: async (method, p, body) => { const rec = { token, method, p, body: body ? JSON.stringify(body) : "" }; sent.push(rec); await sleep(slowMs);
      if (p.startsWith("/api/sync/state")) return { records: [], cursor: 1, more: false, ok: true };
      return { ok: true, results: [], applied: [], cursor: 1 }; },
    storage: { get: k => store.get(k) ?? null, set: (k, v) => store.set(k, v), remove: k => store.delete(k) },
    userId: () => (token ? userId : null), isDemo: () => false,
    adapter: { readLocal: () => ({ trades: trades.map(t => ({ kind: "trade", id: t.id, data: t })), plans: [], settings: null }), accepts: () => true, applyRemote: () => {}, backupAndClear: reason => { backups.push(reason); trades = []; } }
  });
  await core.sync();                      // le compte A se synchronise normalement
  trades.push({ id: "tradeA2", symbol: "GBPUSD", pnl: -50 });
  const inflight = core.sync();           // une nouvelle synchro du compte A démarre…
  await sleep(slowMs / 2);
  token = "tokB"; userId = "userB";       // …et l'utilisateur change de compte pendant qu'elle tourne
  await core.sync();                      // le compte B demande sa synchronisation
  await inflight.catch(() => {});
  const leaked = sent.filter(r => r.token === "tokB" && /tradeA[12]/.test(r.body));
  check(`${label} : aucun trade du compte A envoyé avec le jeton du compte B`, leaked.length === 0, JSON.stringify(leaked.map(r => r.p)));
  check(`${label} : les données locales du compte A sont sauvegardées puis retirées`, backups.length === 1 && trades.length === 0, JSON.stringify({ backups, n: trades.length }));
  check(`${label} : le compte B est bien synchronisé`, sent.some(r => r.token === "tokB"), "aucune requête pour B");
}

await scenario("synchro lente (80 ms)", 80);
await scenario("synchro très lente (250 ms)", 250);
console.log(`RÉSULTAT: ${pass} réussis, ${fail} échoués`); process.exit(fail ? 1 : 0);
