# Test navigateur : isolation démo/réel, bascule, suppression, protection des données réelles.
import json, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8793"
res = []
def check(n, ok): res.append(ok); print(("  PASS  " if ok else "  FAIL  ") + n)
REAL = [{"id": f"r{i}", "date": "2026-11-0%d" % (i+1), "time": "10:00", "symbol": "EURUSD", "direction": "buy", "entry": 1.1, "sl": 1.09, "tp": 1.12, "lot": 1, "risk": 1, "result": "win", "pnl": 50 + i, "psyAfter": [], "flags": []} for i in range(3)]
SET = {"startingBalance": 5000, "currency": "$", "theme": "night"}
def boot(pg, seed=False):
    pg.goto(BASE + "/app", wait_until="domcontentloaded"); pg.wait_for_timeout(1500)
    if seed:
        pg.evaluate("([t,s])=>{localStorage.setItem('dtj_trades',JSON.stringify(t));localStorage.setItem('dtj_settings',JSON.stringify(s));}", [REAL, SET])
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_timeout(1500)
    pg.evaluate("document.getElementById('tm-auth-backdrop')?.remove();document.getElementById('splash')?.remove()")
def real_keys(pg): return pg.evaluate("[localStorage.getItem('dtj_trades'),JSON.parse(localStorage.getItem('dtj_settings')||'{}').startingBalance]")
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": 1366, "height": 800}); pg = ctx.new_page()
    reqs = []; pg.on("request", lambda r: reqs.append((r.method, r.url))); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:150]))
    boot(pg, seed=True)
    pg.evaluate("save()"); pg.wait_for_timeout(500)  # sauvegarde réelle -> miroir IndexedDB
    before = real_keys(pg)
    check("réel : 3 trades chargés, solde 5000", pg.evaluate("ST.trades.length")==3 and before[1]==5000)
    idb0 = pg.evaluate("window.danJournalPersistence.idbGet().then(d=>d&&JSON.stringify(d.trades.map(t=>t.id)))")
    # activation
    pg.evaluate("enterDemoMode()"); pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(1800)
    pg.evaluate("document.getElementById('tm-auth-backdrop')?.remove();document.getElementById('splash')?.remove()")
    st = pg.evaluate("({n:ST.trades.length,all:ST.trades.every(t=>t.isDemo===true),ids:ST.trades.some(t=>/^r\\d$/.test(t.id)),bal:ST.settings.startingBalance,bar:getComputedStyle(document.getElementById('tm-demo-bar')).display,act:window.__tmDemoActive})")
    check("démo : activée avec ≥40 trades fictifs tous marqués isDemo", st["act"] and st["n"]>=40 and st["all"])
    check("démo : aucun trade réel dans le journal démo", not st["ids"])
    check("démo : capital fictif 10000 distinct du solde réel", st["bal"]==10000)
    check("démo : bandeau visible", st["bar"]=="flex")
    check("réel intact après activation", real_keys(pg)==before)
    # écritures en mode démo
    pg.evaluate("ST.trades.push({id:'new1',date:'2026-12-01',time:'09:00',symbol:'US30',direction:'buy',entry:1,sl:.9,tp:1.2,lot:1,risk:1,result:'win',pnl:999,psyAfter:[],flags:[]});ST.settings.startingBalance=777;save()")
    pg.wait_for_timeout(800)
    check("démo : nouveau trade démo marqué isDemo", pg.evaluate("JSON.parse(localStorage.getItem('dtj_demo_trades')).find(t=>t.id==='new1').isDemo===true"))
    check("réel intact après écriture démo (trades et solde)", real_keys(pg)==before)
    idb1 = pg.evaluate("window.danJournalPersistence.idbGet().then(d=>d&&JSON.stringify(d.trades.map(t=>t.id)))")
    check("sauvegarde IndexedDB réelle non écrasée par la démo", idb1==idb0 and 'new1' not in (idb1 or ''))
    pg.evaluate("document.querySelectorAll('.tm-journal-table tbody tr, .tm-journal-card').length")
    check("aucune requête de synchro POST/PUT pendant la démo", not [r for r in reqs if r[0] in ("POST","PUT","DELETE") and "/api/sync" in r[1]])
    # « Tout supprimer » en démo ne touche que la démo
    pg.evaluate("deleteAll()"); pg.wait_for_timeout(500)
    pg.evaluate("[...document.querySelectorAll('button')].filter(b=>/Effacer la démo|Erase demo/.test(b.textContent)).forEach(b=>b.click())"); pg.wait_for_timeout(700)
    check("suppression démo : stockage démo vidé", pg.evaluate("localStorage.getItem('dtj_demo_trades')===null && ST.trades.length===0"))
    check("suppression démo : réel intact + IndexedDB intact", real_keys(pg)==before and pg.evaluate("window.danJournalPersistence.idbGet().then(d=>JSON.stringify(d.trades.map(t=>t.id)))")==idb0)
    pg.evaluate("go('dashboard')"); pg.wait_for_timeout(500)
    check("état vide démo affiché", pg.evaluate("!!document.getElementById('tm-demo-empty')"))
    # sortie
    pg.evaluate("exitDemoMode()"); pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(1800)
    ex = pg.evaluate("({act:window.__tmDemoActive,n:ST.trades.length,bal:ST.settings.startingBalance,ids:ST.trades.map(t=>t.id).join(),demo:ST.trades.some(t=>t.isDemo)})")
    check("sortie : retour au réel (3 trades, 5000, aucun démo)", not ex["act"] and ex["n"]==3 and ex["bal"]==5000 and not ex["demo"] and ex["ids"]=="r0,r1,r2")
    # réactivation puis effacement depuis le mode réel
    pg.evaluate("enterDemoMode()"); pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(1500)
    pg.evaluate("exitDemoMode()"); pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(1500)
    pg.evaluate("document.getElementById('tm-auth-backdrop')?.remove()")
    pg.evaluate("clearDemoData()"); pg.wait_for_timeout(500)
    pg.evaluate("[...document.querySelectorAll('button')].filter(b=>/Effacer la démo|Erase demo/.test(b.textContent)).forEach(b=>b.click())"); pg.wait_for_timeout(600)
    check("effacement depuis le mode réel : démo supprimée, réel intact", pg.evaluate("localStorage.getItem('dtj_demo_trades')===null") and real_keys(pg)==before and pg.evaluate("ST.trades.length")==3)
    # drapeau d'un autre compte ignoré
    pg.evaluate("sessionStorage.setItem('tm_demo_mode','autre');localStorage.setItem('tm_current_user','u2')"); pg.reload(wait_until="domcontentloaded"); pg.wait_for_timeout(1200)
    check("drapeau démo d'un autre compte ignoré", pg.evaluate("window.__tmDemoActive===false"))
    check("aucune erreur JS", not errs)
    b.close()
print(f"\nRÉSULTAT: {sum(res)} réussis, {len(res)-sum(res)} échoués"); sys.exit(0 if all(res) else 1)
