"""Audit responsive : débordements horizontaux sur site, application (mode démo) et Owner, à 9 largeurs d'écran."""
import json, os, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = str(Path(__file__).resolve().parents[2]); PORT = 6900 + int(time.time()) % 90; BASE = f"http://127.0.0.1:{PORT}"
env = dict(os.environ, PORT=str(PORT), TM_DATA_DIR=tempfile.mkdtemp(prefix="tm-rs-"), TM_ROOT=ROOT, TM_TRUST_XFF="1", OWNER_SETUP_TOKEN="setup-token-test-12345678")
srv = subprocess.Popen(["node", "server.mjs"], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
WIDTHS = [(320, 640), (360, 740), (375, 812), (390, 844), (411, 900), (430, 932), (768, 1024), (1024, 768), (1280, 800)]
JS_OVER = """(()=>{const W=innerWidth;const bad=[];const sc=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const o=getComputedStyle(p).overflowX;if(o==='auto'||o==='scroll'||o==='hidden'||o==='clip')return true}return false};
for(const e of document.querySelectorAll('body *')){const r=e.getBoundingClientRect();if(r.width===0||r.height===0)continue;const cs=getComputedStyle(e);if(cs.position==='fixed'||cs.visibility==='hidden'||cs.display==='none')continue;if(r.right>W+2&&!sc(e)){bad.push((e.id?'#'+e.id:e.tagName.toLowerCase()+'.'+String(e.className).split(' ')[0])+' '+Math.round(r.right)+'/'+W)}}
return {sw:document.documentElement.scrollWidth,W,bad:[...new Set(bad)].slice(0,5)}})()"""
results = []; problems = 0
try:
    for _ in range(80):
        try: urllib.request.urlopen(BASE + "/api/billing/catalog"); break
        except Exception: time.sleep(.15)
    with sync_playwright() as p:
        b = p.chromium.launch()
        # session propriétaire
        octx = b.new_context(); oreq = octx.request
        h = {"content-type": "application/json", "x-forwarded-for": "10.50.0.1"}
        oreq.post(BASE + "/api/owner/setup", data=json.dumps({"token": "setup-token-test-12345678", "email": "owner@example.com", "password": "Owner-Password-2026!x", "confirmPassword": "Owner-Password-2026!x"}), headers=h)
        oreq.post(BASE + "/api/auth/login", data=json.dumps({"email": "owner@example.com", "password": "Owner-Password-2026!x"}), headers=h)
        cookies = octx.cookies(); octx.close()
        def check(label, page, w):
            global problems
            r = page.evaluate(JS_OVER); ok = r["sw"] <= r["W"] + 1 and not r["bad"]
            if not ok: problems += 1
            results.append((label, w, ok, r)); print(("  PASS " if ok else "  FAIL ") + f"{label} @ {w}px", "" if ok else json.dumps(r))
        for (w, h_) in WIDTHS:
            ctx = b.new_context(viewport={"width": w, "height": h_}); pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE + "/"); pg.wait_for_timeout(1200); check("Site : accueil", pg, w)
            pg.evaluate("document.querySelector('#plans').scrollIntoView({behavior:'instant'})"); pg.wait_for_timeout(500); check("Site : abonnements", pg, w)
            pg.evaluate("document.querySelector('#demo').scrollIntoView({behavior:'instant'})"); pg.wait_for_timeout(500); check("Site : démo", pg, w)
            pg.goto(BASE + "/legal.html"); pg.wait_for_timeout(500); check("Site : mentions légales", pg, w)
            a = ctx.new_page(); a.on("pageerror", lambda e: errs.append(str(e)))
            a.goto(BASE + "/app"); a.wait_for_timeout(1200); a.evaluate("loadDemo()"); a.wait_for_timeout(3500)
            a.add_style_tag(content="[id*=auth]:not(html):not(body),.tm-auth,.tm-session-gate{display:none!important}")
            for v in ["dashboard", "journal", "add", "analytics", "evolution", "settings", "membership"]:
                try:
                    a.evaluate(f"typeof go==='function'&&go('{v}')"); a.wait_for_timeout(500); check(f"Application : {v}", a, w)
                except Exception as e: print("  (vue ignorée)", v, str(e)[:60])
            o = b.new_context(viewport={"width": w, "height": h_}); o.add_cookies(cookies); op = o.new_page(); op.on("pageerror", lambda e: errs.append(str(e)))
            op.goto(BASE + "/owner"); op.wait_for_timeout(2500); check("Owner : centre de mission", op, w)
            for v in ["users", "payments", "membership"]:
                op.evaluate(f"document.querySelector('[data-view={v}]')&&document.querySelector('[data-view={v}]').click()"); op.wait_for_timeout(600); check(f"Owner : {v}", op, w)
            if errs: print("  ERREURS JS @", w, errs[:2]); problems += 1
            ctx.close(); o.close()
        b.close()
finally:
    srv.terminate()
tot = len(results); okn = sum(1 for r in results if r[2])
print(f"RÉSULTAT: {okn} réussis, {tot - okn} échoués sur {tot} contrôles"); sys.exit(1 if problems else 0)
