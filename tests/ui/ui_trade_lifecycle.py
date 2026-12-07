# E2E réel (Chromium) : cycle de vie complet d'un trade (OPEN -> clôture TP/SL/personnalisé/B.E), statistiques, tableau de bord,
# annulation, double clic, prix manquant, frais, persistance, synchronisation entre 2 appareils, isolation entre comptes.
import json, sys, time, uuid
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8810"
PW = "Tr4de-Mind-Test-2026"; res = []
def check(n, ok, extra=""): res.append(bool(ok)); print(("  PASS  " if ok else "  FAIL  ") + n + (f"   [{extra}]" if (extra and not ok) else ""))
def ip(): ip.n += 1; return f"10.8.{ip.n // 250}.{ip.n % 250 + 1}"
ip.n = 0
def ctx(b, vp=None): return b.new_context(viewport=vp or {"width": 1366, "height": 900}, extra_http_headers={"x-forwarded-for": ip()})
def boot(c, path="/app"):
    pg = c.new_page(); pg.errs = []
    pg.on("pageerror", lambda e: pg.errs.append(str(e)[:200]))
    pg.goto(BASE + path, wait_until="domcontentloaded"); pg.wait_for_timeout(2000); return pg
def register(pg, email):
    if pg.evaluate("!document.querySelector('[name=firstName]')"): pg.evaluate("document.querySelector('#tm-toggle').click()"); pg.wait_for_timeout(300)
    pg.fill("[name=firstName]", "Test"); pg.click("#tm-next"); pg.wait_for_timeout(400)
    pg.fill("#tm-email", email); pg.fill("#tm-password", PW); pg.fill("#tm-confirm", PW)
    with pg.expect_response(lambda r: r.url.endswith("/api/auth/register")) as ri: pg.click("#tm-next")
    return ri.value
def login(pg, email):
    pg.fill("#tm-email", email); pg.fill("#tm-password", PW)
    with pg.expect_response(lambda r: r.url.endswith("/api/auth/login")) as ri: pg.click("#tm-auth-form button[type=submit]")
    return ri.value
def ready(pg):
    for _ in range(60):
        try:
            if pg.evaluate("document.documentElement.classList.contains('tm-session-pending')===false && !document.getElementById('tm-auth-backdrop')?.isConnected && typeof ST!=='undefined'"): break
        except Exception: pass
        pg.wait_for_timeout(250)
    pg.wait_for_timeout(1500)
def add_trade(pg, sym="EURUSD", d="buy", entry="1.1000", sl="1.0900", tp="1.1200", risk="1"):
    pg.evaluate("go('newtrade')"); pg.wait_for_timeout(300)
    if d == "sell": pg.evaluate("setDir('sell')")
    pg.fill("#f_symbol", sym); pg.fill("#f_entry", entry); pg.fill("#f_sl", sl); pg.fill("#f_tp", tp); pg.fill("#f_lot", "1"); pg.fill("#f_risk", risk)
    pg.evaluate("document.getElementById('tradeForm').requestSubmit()"); pg.wait_for_timeout(1300)
def st(pg): return pg.evaluate("(()=>{const c=computed();return {total:c.total,wins:c.wins,losses:c.losses,be:c.be,net:Math.round(c.netPnl*100)/100,bal:Math.round(c.bal*100)/100,open:(c.open||[]).length,all:ST.trades.length}})()")
def open_modal(pg, tid):
    pg.evaluate("(id)=>tmCloseTrade(id)", tid); pg.wait_for_timeout(250)
def last_open(pg): return pg.evaluate("computed().open[0].id")
def errtxt(pg): return pg.evaluate("document.getElementById('clErr')?.textContent||''")
def close_flow(pg, tid, result, reason, exit=None, fees=None, gross=None, confirm=True):
    open_modal(pg, tid)
    pg.evaluate(f"tmCloseStep('{result}')"); pg.wait_for_timeout(150)
    if result != "be": pg.evaluate(f"tmCloseReason('{reason}')"); pg.wait_for_timeout(150)
    if exit is not None: pg.fill("#clExit", exit)
    if fees is not None: pg.fill("#clFees", fees)
    if gross is not None: pg.fill("#clGross", gross)
    pg.evaluate("tmCloseReview()"); pg.wait_for_timeout(200)
    if confirm: pg.evaluate("tmCloseConfirm()"); pg.wait_for_timeout(500)
with sync_playwright() as p:
    b = p.chromium.launch()
    ea = f"lc-{uuid.uuid4().hex[:6]}@example.com"
    A = ctx(b); pa = boot(A); r = register(pa, ea); pa.wait_for_url("**/app", timeout=10000); ready(pa)
    print("\n[1] Enregistrement d'un trade : il entre en TRADES EN COURS")
    check("le formulaire propose le statut OPEN par défaut, sans champ résultat/P&L", pa.evaluate("(()=>{go('newtrade');return f_status.value==='open'&&getComputedStyle(fldResult).display==='none'&&getComputedStyle(fldPnl).display==='none'})()"))
    start = pa.evaluate("ST.settings.startingBalance")
    add_trade(pa); s = st(pa)
    t0 = pa.evaluate("ST.trades[0]")
    check("trade enregistré avec status=open, result vide", t0["status"] == "open" and t0["result"] == "" and s["all"] == 1, str(t0)[:160])
    check("un trade ouvert n'entre dans aucune statistique (total=0, P&L=0, solde=capital initial)", s["total"] == 0 and s["net"] == 0 and s["bal"] == start and s["open"] == 1, str(s))
    pa.evaluate("go('dashboard')"); pa.wait_for_timeout(600)
    check("tableau de bord : le trade apparaît dans TRADES EN COURS avec un bouton de clôture", pa.evaluate("document.querySelectorAll('#ccOpen .cc-row').length===1 && !!document.querySelector('#ccOpen .tm-closebtn')"))
    check("tableau de bord : situation du compte, performances, activité, discipline, revues, abonnement rendus", pa.evaluate("['ccFinance','ccPerf','ccOpen','dashRecent','ccDisc','ccReviews','ccPlan'].every(i=>document.getElementById(i).innerHTML.length>40)"))
    pa.evaluate("go('journal')"); pa.wait_for_timeout(500)
    pa.click("#jTabs button[data-jt=open]"); pa.wait_for_timeout(400)
    check("journal, onglet En cours : une ligne avec statut EN COURS et bouton Clôturer", pa.evaluate("document.querySelectorAll('#journalList .tm-closebtn').length>=1 && /OPEN|EN COURS/.test(document.getElementById('journalList').textContent)"))
    pa.click("#jTabs button[data-jt=closed]"); pa.wait_for_timeout(300)
    check("journal, onglet Clôturés : vide (le trade ouvert n'y figure pas)", pa.evaluate("document.querySelectorAll('#journalList .tm-closebtn').length===0 && document.querySelectorAll('#journalList tbody tr, #journalList .jcard').length===0"))
    pa.click("#jTabs button[data-jt=history]"); pa.wait_for_timeout(300)
    check("journal, onglet Historique : le trade ouvert est listé", pa.evaluate("document.querySelectorAll('#journalList tbody tr, #journalList .jcard').length===1"))
    tid1 = last_open(pa)
    print("\n[2] Annulation, prix manquant, incohérences")
    open_modal(pa, tid1); pa.evaluate("tmCloseStep('win')"); pa.evaluate("tmCloseReason('tp')"); pa.wait_for_timeout(200)
    check("TP : prix de sortie pré-rempli avec le Take Profit, P&L estimé = 2R x risque", pa.evaluate("document.getElementById('clExit').value")=="1.12" and abs(float(pa.evaluate("document.getElementById('clGross').value"))-start*0.01*2)<0.01, pa.evaluate("document.getElementById('clGross').value"))
    pa.evaluate("tmCloseCancel()"); pa.wait_for_timeout(200)
    check("annulation : le trade reste ouvert, rien n'est enregistré", st(pa)["open"] == 1 and pa.evaluate("ST.trades[0].status")=="open")
    open_modal(pa, tid1); pa.evaluate("tmCloseStep('win')"); pa.evaluate("tmCloseReason('custom')"); pa.wait_for_timeout(150)
    pa.evaluate("tmCloseReview()"); pa.wait_for_timeout(150)
    check("clôture personnalisée sans prix de sortie : refusée avec message", "xit" in errtxt(pa) or "sortie" in errtxt(pa), errtxt(pa))
    pa.fill("#clExit", "1.0900"); pa.evaluate("tmCloseInput()"); pa.evaluate("tmCloseReview()"); pa.wait_for_timeout(150)
    check("GAIN avec P&L net négatif : refusé (incohérent)", pa.evaluate("document.getElementById('clErr')?.textContent.length>0"), errtxt(pa))
    pa.evaluate("tmCloseCancel()"); pa.wait_for_timeout(150)
    print("\n[3] Clôture par TP + double clic")
    open_modal(pa, tid1); pa.evaluate("tmCloseStep('win')"); pa.evaluate("tmCloseReason('tp')"); pa.evaluate("tmCloseReview()"); pa.wait_for_timeout(250)
    rec = pa.evaluate("document.querySelector('.tm-cl-recap').textContent")
    check("récapitulatif : instrument, direction, entrée, sortie, résultat, motif, P&L net, date", all(k in rec for k in ["EURUSD", "BUY", "1.1", "1.12"]) and ("200" in rec), rec[:200])
    pa.evaluate("tmCloseConfirm();tmCloseConfirm();tmCloseConfirm()"); pa.wait_for_timeout(600); s = st(pa); t = pa.evaluate("ST.trades.find(x=>x.id==='%s')" % tid1)
    check("clôture TP : statut closed, résultat win, motif tp, date de clôture enregistrée", t["status"] == "closed" and t["result"] == "win" and t["closeReason"] == "tp" and bool(t.get("closedAt")), str(t)[:200])
    check("triple clic : une seule clôture, P&L = +2R exactement une fois", abs(t["pnl"] - start * 0.02) < 0.01 and s["total"] == 1 and s["wins"] == 1 and s["open"] == 0, str(s))
    pa.evaluate("tmCloseTrade('%s')" % tid1); pa.wait_for_timeout(200)
    check("tentative de re-clôture d'un trade déjà clôturé : refusée, aucune modification", st(pa)["total"] == 1 and pa.evaluate("document.getElementById('modalOverlay').classList.contains('hidden')"))
    print("\n[4] SL, gain/perte personnalisés, Break Even, frais (risque calculé sur le solde courant, comme l'application)")
    def bal(pg): return pg.evaluate("computed().bal")
    add_trade(pa); tid2 = last_open(pa); b2 = bal(pa); close_flow(pa, tid2, "loss", "sl")
    t = pa.evaluate("ST.trades.find(x=>x.id==='%s')" % tid2); check("clôture SL : perte = -1R, motif sl", t["result"] == "loss" and t["closeReason"] == "sl" and abs(t["pnl"] + b2 * 0.01) < 0.011, str(t)[:160])
    add_trade(pa); tid3 = last_open(pa); b3 = bal(pa); close_flow(pa, tid3, "win", "custom", exit="1.1050", fees="5")
    t = pa.evaluate("ST.trades.find(x=>x.id==='%s')" % tid3); exp = b3 * 0.01 * 0.5 - 5
    check("gain personnalisé + frais : P&L net = P&L brut - frais", t["result"] == "win" and abs(t["pnl"] - exp) < 0.011 and t["fees"] == 5 and t["exitPrice"] == 1.105, str(t)[:200])
    add_trade(pa); tid4 = last_open(pa); b4 = bal(pa); close_flow(pa, tid4, "loss", "custom", exit="1.0950", fees="2")
    t = pa.evaluate("ST.trades.find(x=>x.id==='%s')" % tid4); exp = -b4 * 0.01 * 0.5 - 2
    check("perte personnalisée + frais : P&L net = brut - frais", t["result"] == "loss" and abs(t["pnl"] - exp) < 0.011, str(t)[:200])
    add_trade(pa); tid5 = last_open(pa); close_flow(pa, tid5, "be", None, fees="3")
    t = pa.evaluate("ST.trades.find(x=>x.id==='%s')" % tid5)
    check("Break Even avec frais : résultat 'be' distinct, P&L net = -frais (pas forcé à 0)", t["result"] == "be" and t["closeReason"] == "be" and abs(t["pnl"] + 3) < 0.01, str(t)[:200])
    pnls = pa.evaluate("ST.trades.map(t=>t.pnl)"); net = sum(pnls); s = st(pa)
    check("statistiques : 5 clôturés, 2 gagnants, 2 perdants, 1 B.E, P&L global = somme des P&L, solde = capital + P&L", s["total"] == 5 and s["wins"] == 2 and s["losses"] == 2 and s["be"] == 1 and abs(s["net"] - round(net, 2)) < 0.02 and abs(s["bal"] - round(start + net, 2)) < 0.02, str(s) + " attendu net=" + str(net))
    pa.evaluate("go('dashboard')"); pa.wait_for_timeout(700)
    txt = pa.evaluate("document.getElementById('ccPerf').textContent")
    check("tableau de bord actualisé après clôture (indicateurs, graphique sans erreur JS)", "5" in txt and not pa.errs, str(pa.errs))
    pa.evaluate("document.querySelector('#periodTabs button[data-p=today]').click()"); pa.wait_for_timeout(500)
    check("graphique : filtre de période 'Aujourd'hui' fonctionne et résume les trades du jour", pa.evaluate("document.getElementById('ccPeriodSum').textContent.includes('5')") and not pa.errs, str(pa.errs))
    pa.reload(wait_until="domcontentloaded"); ready(pa); s2 = st(pa)
    check("après rechargement : trades clôturés et statistiques conservés", s2["total"] == 5 and s2["wins"] == 2 and s2["be"] == 1 and abs(s2["net"] - s["net"]) < 0.01, str(s2))
    print("\n[5] Compte S : persistance d'un trade ouvert + synchronisation entre deux appareils")
    es = f"sy-{uuid.uuid4().hex[:6]}@example.com"
    S_ = ctx(b); ps = boot(S_); register(ps, es); ps.wait_for_url("**/app", timeout=10000); ready(ps)
    add_trade(ps, sym="GBPUSD"); tidX = last_open(ps); ps.wait_for_timeout(5000)
    ps.reload(wait_until="domcontentloaded"); ready(ps)
    check("après rechargement : le trade ouvert reste ouvert (non déplacé dans l'historique)", st(ps)["open"] == 1 and ps.evaluate("computed().open[0].id") == tidX and st(ps)["total"] == 0)
    srv = S_.request.get(BASE + "/api/sync/state?since=0").json(); blob = json.dumps(srv)
    check("le serveur détient le trade, encore ouvert (status=open transporté par la synchronisation)", tidX in blob and '"status":"open"' in blob.replace(" ", ""), blob[:200])
    B = ctx(b, {"width": 390, "height": 800}); pb = boot(B, "/login"); login(pb, es); pb.wait_for_url("**/app", timeout=10000); ready(pb); pb.wait_for_timeout(4000)
    sb = st(pb); check("appareil B : le trade apparaît comme OUVERT, une seule fois", sb["all"] == 1 and sb["open"] == 1 and sb["total"] == 0, str(sb))
    close_flow(ps, tidX, "win", "tp"); ps.wait_for_timeout(6000)
    pb.reload(wait_until="domcontentloaded"); ready(pb); pb.wait_for_timeout(3500); sb = st(pb)
    tb = pb.evaluate("ST.trades.find(x=>x.id==='%s')" % tidX)
    check("clôture faite sur A répercutée sur B : trade clôturé, gagnant, aucun doublon, statistiques à jour", tb and tb["status"] == "closed" and tb["result"] == "win" and tb["closeReason"] == "tp" and sb["all"] == 1 and sb["total"] == 1 and sb["open"] == 0, str(sb) + str(tb)[:120])
    print("\n[6] Double clôture concurrente sur deux appareils")
    add_trade(ps, sym="USDJPY", entry="150.00", sl="149.00", tp="152.00"); tidY = last_open(ps); ps.wait_for_timeout(5500)
    pb.reload(wait_until="domcontentloaded"); ready(pb); pb.wait_for_timeout(3500)
    check("B voit le nouveau trade ouvert", pb.evaluate("computed().open.some(t=>t.id==='%s')" % tidY))
    close_flow(ps, tidY, "win", "tp"); ps.wait_for_timeout(5500)
    close_flow(pb, tidY, "loss", "sl"); pb.wait_for_timeout(6000)
    srv = S_.request.get(BASE + "/api/sync/state?since=0").json(); seven = json.dumps(srv).replace(" ", "")
    ty = pb.evaluate("ST.trades.find(x=>x.id==='%s')" % tidY); chip = pb.evaluate("document.getElementById('tm-sync-chip')?.textContent||''")
    srv_win = '"result":"win"' in seven and tidY in seven
    check("la clôture concurrente de B n'écrase pas celle de A : le serveur garde la clôture de A et B reçoit cette version (gain TP)", srv_win and ty and ty["result"] == "win" and ty["closeReason"] == "tp", str(ty)[:200])
    check("le conflit est signalé à l'utilisateur (pastille de synchronisation), pas résolu en silence", bool(__import__('re').search("onflic", chip)), chip)
    check("une seule version du trade côté serveur (pas de doublon)", sum(1 for k in (srv.get("records") or []) if tidY in json.dumps(k)) == 1 if isinstance(srv, dict) and srv.get("records") is not None else seven.count('"id":"%s"' % tidY) <= 2)
    print("\n[7] Isolation entre comptes")
    C = ctx(b); pc = boot(C); register(pc, f"lc3-{uuid.uuid4().hex[:6]}@example.com"); pc.wait_for_url("**/app", timeout=10000); ready(pc); pc.wait_for_timeout(3000)
    check("un autre compte ne voit aucun de ces trades", st(pc)["all"] == 0)
    print("\n[8] Erreurs JavaScript")
    check("aucune erreur JavaScript pendant tout le parcours (A, S, B, C)", not (pa.errs + ps.errs + pb.errs + pc.errs), str(pa.errs + ps.errs + pb.errs + pc.errs)[:300])
    b.close()
ok = sum(res); print(f"\nRÉSULTAT: {ok} réussis, {len(res)-ok} échoués"); sys.exit(0 if ok == len(res) else 1)
