# E2E réel : inscription, connexion, redirection, trade, synchro multi-appareils, isolation entre comptes, démo, session, déconnexion.
import json, sys, time, uuid
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8810"
PW = "Tr4de-Mind-Test-2026"; res = []
def check(n, ok, extra=""): res.append(ok); print(("  PASS  " if ok else "  FAIL  ") + n + (f"   [{extra}]" if (extra and not ok) else ""))
def ip(): ip.n += 1; return f"10.7.{ip.n // 250}.{ip.n % 250 + 1}"
ip.n = 0
def new_ctx(b, vp=None, state=None):
    c = b.new_context(viewport=vp or {"width": 1366, "height": 800}, storage_state=state, extra_http_headers={"x-forwarded-for": ip()}); return c
def boot(c, path="/app", wait=2500):
    pg = c.new_page(); pg.errs = []; pg.on("pageerror", lambda e: pg.errs.append(str(e)[:160]))
    pg.goto(BASE + path, wait_until="domcontentloaded"); pg.wait_for_timeout(wait); return pg
def register(pg, email, first="Test"):
    if pg.evaluate("!document.querySelector('[name=firstName]')"): pg.evaluate("document.querySelector('#tm-toggle').click()"); pg.wait_for_timeout(300)
    pg.fill("[name=firstName]", first); pg.click("#tm-next"); pg.wait_for_timeout(400)
    pg.fill("#tm-email", email); pg.fill("#tm-password", PW); pg.fill("#tm-confirm", PW)
    with pg.expect_response(lambda r: r.url.endswith("/api/auth/register")) as ri: pg.click("#tm-next")
    return ri.value
def login(pg, email, pw=PW):
    pg.fill("#tm-email", email); pg.fill("#tm-password", pw)
    with pg.expect_response(lambda r: r.url.endswith("/api/auth/login")) as ri: pg.click("#tm-auth-form button[type=submit]")
    return ri.value
def ready(pg):
    for _ in range(60):
        try:
            if pg.evaluate("document.documentElement.classList.contains('tm-session-pending')===false && !document.getElementById('tm-auth-backdrop')?.isConnected && typeof ST!=='undefined'"): break
        except Exception: pass
        pg.wait_for_timeout(250)
    pg.wait_for_timeout(1500)
def trades(pg): return pg.evaluate("ST.trades.map(t=>t.id+':'+t.pnl+':'+(t.isDemo?'D':'R'))")
with sync_playwright() as p:
    b = p.chromium.launch()
    ea, eb = f"a-{uuid.uuid4().hex[:6]}@example.com", f"b-{uuid.uuid4().hex[:6]}@example.com"
    print("\n[1-2] Création de compte")
    A = new_ctx(b); pa = boot(A)
    check("visiteur : /app ouvre la page de connexion (/login)", pa.url.endswith("/login") and pa.evaluate("!!document.getElementById('tm-auth-card')"))
    r = register(pa, ea); check("inscription : le serveur répond 200 avec un utilisateur", r.status == 200 and "user" in r.json(), r.text()[:100])
    pa.wait_for_url("**/app", timeout=10000); ready(pa)
    check("inscription réussie : redirection vers /app", pa.url.endswith("/app"))
    me = A.request.get(BASE + "/api/auth/me"); check("compte réellement créé (/api/auth/me = 200, bon e-mail)", me.status == 200 and me.json()["user"]["email"] == ea)
    uidA = me.json()["user"]["id"]
    print("\n[5] Trade de test sur l'appareil A")
    tid = "tm-e2e-" + uuid.uuid4().hex[:8]
    pushes = []; pa.on("response", lambda r: pushes.append((r.status, r.request.post_data or "")) if r.url.endswith("/api/sync/push") else None)
    pa.evaluate("""(id)=>{ST.trades.push({id,date:'2026-12-01',time:'09:30',symbol:'EURUSD',direction:'buy',entry:1.1,sl:1.09,tp:1.12,lot:1,risk:1,result:'win',pnl:123.45,psyAfter:[],flags:[]});save();}""", tid)
    pa.wait_for_timeout(5000)
    check("trade poussé vers le serveur (POST /api/sync/push 200 contenant le trade)", any(s == 200 and tid in d for s, d in pushes), str(pushes)[:160])
    srv = A.request.get(BASE + "/api/sync/state?since=0"); sj = srv.json()
    check("le serveur détient le trade pour ce compte", srv.status == 200 and tid in json.dumps(sj), json.dumps(sj)[:150])
    print("\n[6] Déconnexion")
    pa.click("#tm-acc-btn"); pa.click(".tm-out"); pa.wait_for_url("**/login", timeout=8000); pa.wait_for_timeout(1500)
    check("déconnexion : retour à /login", pa.url.endswith("/login") and pa.evaluate("!!document.getElementById('tm-auth-card')"))
    check("déconnexion réelle : /api/auth/me = 401", A.request.get(BASE + "/api/auth/me").status == 401)
    pa.goto(BASE + "/app", wait_until="domcontentloaded"); pa.wait_for_timeout(2000)
    check("après déconnexion /app ne donne pas accès au journal", pa.url.endswith("/login") and pa.evaluate("!!document.getElementById('tm-auth-backdrop')"))
    print("\n[3-4, 7-9] Autre appareil : connexion et récupération")
    C = new_ctx(b, {"width": 390, "height": 800}); pc = boot(C, "/login")
    r = login(pc, ea); check("connexion : 200", r.status == 200)
    pc.wait_for_url("**/app", timeout=10000); ready(pc)
    check("connexion réussie : ouverture directe de /app", pc.url.endswith("/app"))
    pc.wait_for_timeout(2500)
    check("autre appareil : le trade est retrouvé depuis le serveur, sans doublon", trades(pc).count(f"{tid}:123.45:R") == 1 and len(trades(pc)) == 1, str(trades(pc)))
    check("le stockage local est rattaché à ce compte (clé préfixée par son identifiant)", uidA in " ".join(i["name"] for o in C.storage_state()["origins"] for i in o["localStorage"]))
    print("\n[12] Session : actualisation et réouverture")
    pc.reload(wait_until="domcontentloaded"); ready(pc); check("actualisation : session conservée, trade toujours là", pc.url.endswith("/app") and trades(pc) == [f"{tid}:123.45:R"])
    ck = [c for c in C.cookies() if c["name"] and c["httpOnly"]]; check("cookie de session persistant (expiration définie, HttpOnly)", bool(ck) and all(c["expires"] > time.time() + 3600 for c in ck), str(ck)[:120])
    R = new_ctx(b, state=C.storage_state()); pr = boot(R, "/app"); ready(pr); check("réouverture du navigateur (état restauré) : session et trade présents", pr.url.endswith("/app") and trades(pr) == [f"{tid}:123.45:R"])
    pr2 = R.new_page(); pr2.goto(BASE + "/login", wait_until="domcontentloaded"); pr2.wait_for_url("**/app", timeout=8000); check("utilisateur déjà connecté : /login redirige vers /app", True)
    print("\n[11] Mode démo et synchronisation")
    posts = []; pc.on("request", lambda r: posts.append(r.url) if r.method in ("POST", "PUT", "DELETE") and "/api/sync" in r.url else None)
    pc.evaluate("enterDemoMode()"); pc.wait_for_load_state("domcontentloaded"); pc.wait_for_timeout(3000)
    check("démo : environnement fictif actif avec trades isDemo", pc.evaluate("window.__tmDemoActive===true && ST.trades.length>=40 && ST.trades.every(t=>t.isDemo)"))
    pc.evaluate("ST.trades.push({id:'demo-extra-1',date:'2026-12-02',time:'10:00',symbol:'US30',direction:'buy',entry:1,sl:.9,tp:1.2,lot:1,risk:1,result:'win',pnl:9,psyAfter:[],flags:[]});save()"); pc.wait_for_timeout(4000)
    check("démo : aucune écriture de synchronisation envoyée", not posts, str(posts))
    sj = C.request.get(BASE + "/api/sync/state?since=0").text(); check("démo : le serveur ne contient aucun trade fictif", "demo" not in sj.lower() or "demo-extra" not in sj and sj.count('"kind":"trade"') == 1, sj[:150])
    pc.evaluate("exitDemoMode()"); pc.wait_for_load_state("domcontentloaded"); ready(pc)
    check("sortie de démo : données réelles intactes", trades(pc) == [f"{tid}:123.45:R"])
    D = new_ctx(b); pdv = boot(D, "/login")
    login(pdv, ea); pdv.wait_for_url("**/app", timeout=10000); ready(pdv); pdv.wait_for_timeout(2000)
    check("changement d'appareil : retour dans l'environnement réel (pas de démo)", pdv.evaluate("window.__tmDemoActive===false") and trades(pdv) == [f"{tid}:123.45:R"])
    print("\n[10] Isolation entre comptes")
    Bc = new_ctx(b); pb = boot(Bc); rb = register(pb, eb, "Bob"); pb.wait_for_url("**/app", timeout=10000); ready(pb); pb.wait_for_timeout(2500)
    check("compte B : aucun trade du compte A dans son journal", trades(pb) == [], str(trades(pb)))
    sb = Bc.request.get(BASE + "/api/sync/state?since=0").text(); check("compte B : l'API de synchro ne renvoie pas le trade de A", tid not in sb, sb[:120])
    hdr = {"origin": BASE, "content-type": "application/json"}
    att = Bc.request.post(BASE + "/api/sync/push", data=json.dumps({"records": [{"kind": "trade", "id": tid, "baseVersion": 0, "data": {"id": tid, "date": "2026-12-01", "symbol": "HACK", "direction": "buy", "pnl": -999}}]}), headers=hdr)
    after = A.request.get(BASE + "/api/auth/me")  # A est déconnecté : on relit via l'appareil C
    ca = C.request.get(BASE + "/api/sync/state?since=0").text()
    check("compte B ne peut pas écraser/modifier le trade de A", '"pnl":123.45' in ca.replace(" ", "") and "HACK" not in ca, ca[:200])
    pb.evaluate("document.getElementById('tm-acc-btn').click();document.querySelector('.tm-out').click()"); pb.wait_for_url("**/login", timeout=8000)
    login(pb, ea); pb.wait_for_url("**/app", timeout=10000); ready(pb); pb.wait_for_timeout(2000)
    check("même navigateur, autre compte : B déconnecté puis A connecté ne voit que les données de A", trades(pb) == [f"{tid}:123.45:R"], str(trades(pb)))
    print("\n[12b] Expiration de session en cours d'usage")
    def recs(j):
        out=[]
        def w(x):
            if isinstance(x,dict):
                if "kind" in x and "id" in x: out.append((x["kind"],x["id"]))
                for v in x.values(): w(v)
            elif isinstance(x,list):
                for v in x: w(v)
        w(j); return out
    em = f"x-{uuid.uuid4().hex[:6]}@example.com"; X = new_ctx(b); px = boot(X); register(px, em); px.wait_for_url("**/app", timeout=10000); ready(px)
    t1, t2 = "tm-exp-" + uuid.uuid4().hex[:6], "tm-exp-" + uuid.uuid4().hex[:6]
    add = lambda i, v: px.evaluate("""([id,v])=>{ST.trades.push({id,date:'2026-12-03',time:'09:30',symbol:'EURUSD',direction:'buy',entry:1.1,sl:1.09,tp:1.12,lot:1,risk:1,result:'win',pnl:v,psyAfter:[],flags:[]});save();}""", [i, v])
    add(t1, 11); px.wait_for_timeout(4000)
    X.request.post(BASE + "/api/auth/logout", headers={"origin": BASE}); add(t2, 22); px.wait_for_timeout(2500)
    check("session expirée : message explicite affiché", px.evaluate("!!document.getElementById('tm-session-expired')"))
    px.wait_for_url("**/login", timeout=8000); check("session expirée : retour propre à /login (pas de boucle)", px.url.endswith("/login"))
    check("session expirée : le trade saisi est conservé localement (cache du compte)", any(t2 in i["value"] for o in X.storage_state()["origins"] for i in o["localStorage"]))
    login(px, em); px.wait_for_url("**/app", timeout=10000); ready(px); px.wait_for_timeout(5000)
    check("après reconnexion : les 2 trades sont présents localement", sorted(t.split(":")[0] for t in trades(px)) == sorted([t1, t2]), str(trades(px)))
    ids = [i for k, i in recs(X.request.get(BASE + "/api/sync/state?since=0").json()) if k == "trade"]
    check("après reconnexion : le trade saisi hors session est synchronisé, sans doublon", sorted(ids) == sorted([t1, t2]), str(ids))
    print("\n[2] Erreurs d'inscription visibles")
    E = new_ctx(b); pe = boot(E, "/login#register")
    check("CTA « Créer un compte » : /login#register ouvre l'inscription", pe.evaluate("document.getElementById('tm-auth-title')?.textContent") in ("Create your account", "Créer votre compte"))
    pe.fill("[name=firstName]", "X"); pe.click("#tm-next"); pe.wait_for_timeout(400); pe.fill("#tm-email", ea); pe.fill("#tm-password", PW); pe.fill("#tm-confirm", PW)
    with pe.expect_response(lambda r: r.url.endswith("/api/auth/register")) as ri: pe.click("#tm-next")
    pe.wait_for_timeout(600); msg = pe.evaluate("document.querySelector('#tm-auth-card .tm-auth-error').textContent")
    check("e-mail déjà utilisé : message d'erreur visible (jamais de fausse réussite)", ri.value.status >= 400 and len(msg) > 5 and pe.url.endswith("/login") or pe.url.endswith("#register"), f"{ri.value.status} {msg}")
    pe.fill("#tm-email", f"c-{uuid.uuid4().hex[:6]}@example.com"); pe.fill("#tm-password", "Password1"); pe.fill("#tm-confirm", "Password1"); pe.click("#tm-next"); pe.wait_for_timeout(1500)
    msg = pe.evaluate("document.querySelector('#tm-auth-card .tm-auth-error').textContent"); check("mot de passe trop courant : message serveur visible, bouton réactivé", len(msg) > 5 and not pe.evaluate("document.querySelector('#tm-next').disabled"), msg)
    pe.fill("#tm-password", PW); pe.fill("#tm-confirm", PW + "x"); pe.click("#tm-next"); pe.wait_for_timeout(400); check("confirmation différente : message visible", len(pe.evaluate("document.querySelector('#tm-auth-card .tm-auth-error').textContent")) > 5)
    L = new_ctx(b); pl = boot(L, "/login"); rr = login(pl, ea, "Mauvais-mdp-123"); pl.wait_for_timeout(800)
    check("connexion avec mauvais identifiants : 401 et message visible, pas de redirection", rr.status == 401 and len(pl.evaluate("document.querySelector('#tm-auth-card .tm-auth-error').textContent")) > 5 and pl.url.endswith("/login"))
    bad = [pg.errs for pg in (pa, pc, pdv, pb, pe, pl, px) if pg.errs]; check("aucune erreur JavaScript", not bad, str(bad)[:200])
    b.close()
print(f"\nRÉSULTAT: {sum(res)} réussis, {len(res) - sum(res)} échoués"); sys.exit(0 if all(res) else 1)
