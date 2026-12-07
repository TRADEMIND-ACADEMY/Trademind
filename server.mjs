// Serveur local de développement. La logique API/statique vit dans server/app.mjs
// (réutilisée telle quelle par la Function Netlify, sans listen ni import.meta).
import http from "node:http";
import "./server/local-env.mjs";
import { api, serveStatic } from "./server/app.mjs";

// Une requête défaillante ne doit jamais arrêter le serveur : erreur journalisée (sans données), réponse 500 générique.
const server = http.createServer(async (req, res) => {
  try { const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim(), host = String(req.headers.host || ""); if (proto === "http" && host && !/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(host) && process.env.FORCE_HTTPS !== "0") { res.writeHead(308, { location: `https://${host}${req.url}` }); return res.end(); } if (String(req.url || "").startsWith("/api/")) await api(req, res); else await serveStatic(req, res); }
  catch (error) { const bad = error instanceof URIError; if (!bad) console.error("request failed:", error && error.message); try { if (!res.headersSent) res.writeHead(bad ? 400 : 500, { "content-type": "application/json; charset=utf-8" }); res.end(JSON.stringify({ error: bad ? "Bad request." : "Internal error." })); } catch { /* connexion déjà fermée */ } }
});
process.on("unhandledRejection", reason => console.error("unhandled rejection:", reason && reason.message || reason));
const port = Number(process.env.PORT || 3000);
server.listen(port, "0.0.0.0", () => console.log(`TradeMind final delivery listening on http://0.0.0.0:${port}`));
